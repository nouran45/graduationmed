"""Run with python -m scripts.verify_checkout_transaction --development-db NAME."""

import argparse
import os
from datetime import datetime, timedelta, timezone

from bson import ObjectId
from dotenv import load_dotenv
from fastapi import HTTPException
from fastapi import HTTPException, Response


def require(condition: bool, message: str) -> None:
    if not condition:
        raise AssertionError(message)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--development-db", required=True)
    args = parser.parse_args()
    load_dotenv(dotenv_path=".env")
    if not os.getenv("MONGO_URI") or os.getenv("MONGO_DB_NAME") != args.development_db:
        raise SystemExit("Set the approved development MONGO_URI and matching MONGO_DB_NAME.")

    from database import client, db
    from schemas.checkout_order import CheckoutSubmitRequest, ReadyQuoteSnapshot
    from services import order_service
    from routers import orders as orders_router
    from security.authorization import BranchContext
    from services import cod_service
    
    prefix = f"checkout_verify_{ObjectId()}"
    collections = {
        name: db[f"{prefix}_{name.removesuffix('_collection')}"]
        for name in (
            "carts_collection", "checkout_quotes_collection",
            "checkouts_collection", "orders_collection",
        )
    }
    carts, quotes, checkouts, orders = collections.values()
    originals = {name: getattr(order_service, name) for name in collections}
    created = []

    def prepare():
        customer_id = ObjectId()
        payload = CheckoutSubmitRequest(
            quote_id=str(ObjectId()), expected_revision=4,
            idempotency_key=str(ObjectId()),
            contact_phone="+201000000000",
        )
        groups = []
        cart_lines = []
        for pharmacy_id in ("test-branch-a", "test-branch-b"):
            line = {
                "product_id": "123", "product_name": "Transaction test item",
                "quantity": 1, "unit_price_piastres": 4200,
            }
            cart_lines.append({**line, "pharmacy_id": pharmacy_id})
            groups.append({
                "pharmacy_id": pharmacy_id, "pharmacy_name": pharmacy_id,
                "pharmacy_local_id": pharmacy_id,
                "branch_id": pharmacy_id, "fulfilment_method": "pickup",
                "lines": [line], "subtotal_piastres": 4200,
                "pickup_fee_piastres": 0, "total_piastres": 4200,
            })
        snapshot = ReadyQuoteSnapshot.model_validate({
            "status": "ready", "currency": "EGP", "cart_revision": 4,
            "expires_at": datetime.now(timezone.utc) + timedelta(minutes=10),
            "groups": groups, "total_piastres": 8400,
        })
        carts.insert_one({"_id": customer_id, "revision": 4, "lines": cart_lines})
        quotes.insert_one({
            **snapshot.model_dump(), "_id": payload.quote_id, "customer_id": customer_id,
        })
        # Read back the BSON representation to use the same datetime precision and timezone.
        snapshot = ReadyQuoteSnapshot.model_validate(quotes.find_one({"_id": payload.quote_id}))
        return customer_id, payload, snapshot

    try:
        for name, collection in collections.items():
            db.create_collection(collection.name)
            created.append(collection)
            setattr(order_service, name, collection)
        checkouts.create_index([("customer_id", 1), ("idempotency_key", 1)], unique=True)
        checkouts.create_index([("customer_id", 1), ("cart_revision", 1)], unique=True)
        orders.create_index([("checkout_id", 1), ("pharmacy_id", 1)], unique=True)

        customer, request, quote = prepare()
        result = order_service.submit_ready_checkout(customer, request, quote)
        require(len(result.orders) == 2, "Expected two pharmacy orders")
        require(result.total_piastres == 8400, "Wrong checkout total")
        cart = carts.find_one({"_id": customer})
        require(cart["revision"] == 5 and not cart["lines"], "Cart was not consumed")
        require(checkouts.count_documents({"customer_id": customer}) == 1, "Wrong checkout count")
        require(orders.count_documents({"customer_id": customer}) == 2, "Wrong order count")
        print("PASS: one checkout, two pending orders, and cart consumption committed")

        saved_orders = list(orders.find({"customer_id": customer}))
        require(
            len(saved_orders) == 2 and all(
                order.get("cod") == {
                    "status": "uncollected",
                    "amount_collected_piastres": 0,
                }
                for order in saved_orders
            ),
            "Each new COD order should start uncollected with zero cash recorded",
        )
        print("PASS: both pharmacy orders start with independent uncollected COD records")

        original_checkouts = orders_router.checkouts_collection
        original_orders = orders_router.orders_collection
        try:
            orders_router.checkouts_collection = checkouts
            orders_router.orders_collection = orders

            history = orders_router.list_customer_checkouts(
                Response(), customer_id=customer, limit=20,
            )
            require(len(history) == 1, "Owner should see one checkout in history")
            require(
                history[0].checkout_reference == result.checkout_reference,
                "History returned the wrong checkout",
            )

            tracked = orders_router.track_customer_checkout(
                result.checkout_reference, Response(), customer_id=customer,
            )
            require(
                len(tracked.orders) == 2 and all(
                    order.cod.status == "uncollected"
                    and order.cod.amount_due_piastres == 4200
                    and order.cod.amount_collected_piastres == 0
                    for order in tracked.orders
                ),
                "Tracking should show EGP 42 due separately for each pharmacy",
            )
            print("PASS: customer tracking shows independent COD amounts")

            require(
                {order.order_reference for order in tracked.orders}
                == {order.order_reference for order in result.orders},
                "Tracking did not return both saved pharmacy orders",
            )

            order_reference = tracked.orders[0].order_reference
            orders.update_one(
                {"customer_id": customer, "order_reference": order_reference},
                {"$set": {"status": "accepted"}},
            )
            refreshed = orders_router.track_customer_checkout(
                result.checkout_reference, Response(), customer_id=customer,
            )
            statuses = {order.order_reference: order.status for order in refreshed.orders}
            require(statuses[order_reference] == "accepted", "Tracking showed an outdated status")
            require(
                list(statuses.values()).count("pending_pharmacy") == 1,
                "Updating one order changed the other pharmacy's status",
            )
            print("PASS: owner sees both pharmacy orders and the latest status")

            other_customer = ObjectId()
            require(
                orders_router.list_customer_checkouts(
                    Response(), customer_id=other_customer, limit=20,
                ) == [],
                "Another customer can see the owner's checkout in history",
            )
            try:
                orders_router.track_customer_checkout(
                    result.checkout_reference, Response(), customer_id=other_customer,
                )
            except HTTPException as exc:
                require(exc.status_code == 404, "Expected HTTP 404 for another customer")
            else:
                raise AssertionError("Another customer read the owner's checkout")

            print("PASS: cross-customer history and tracking are isolated")
        finally:
            orders_router.checkouts_collection = original_checkouts
            orders_router.orders_collection = original_orders

        quotes.delete_one({"_id": request.quote_id})
        replay = order_service.submit_ready_checkout(customer, request, quote)
        require(replay == result, "Retry did not return the same references")
        require(checkouts.count_documents({"customer_id": customer}) == 1, "Retry duplicated checkout")
        require(orders.count_documents({"customer_id": customer}) == 2, "Retry duplicated orders")
        print("PASS: retry after quote deletion returned the original references")


        original_cod_orders = cod_service.orders_collection
        try:
            cod_service.orders_collection = orders

            order_a = orders.find_one({
                "customer_id": customer,
                "branch_id": "test-branch-a",
            })
            order_b = orders.find_one({
                "customer_id": customer,
                "branch_id": "test-branch-b",
            })
            require(order_a is not None and order_b is not None, "Expected two saved branch orders")
            reference_a = order_a["order_reference"]

            staff_a = BranchContext(
                user_id=str(ObjectId()),
                branch_id="test-branch-a",
                pharmacy_id="test-branch-a",
                staff_role="pharmacist",
            )
            staff_b = BranchContext(
                user_id=str(ObjectId()),
                branch_id="test-branch-b",
                pharmacy_id="test-branch-b",
                staff_role="pharmacist",
            )

            try:
                cod_service.record_cod_collection(staff_a, reference_a)
            except HTTPException as exc:
                require(exc.status_code == 409, "Expected 409 before pickup completion")
            else:
                raise AssertionError("Collected COD before pickup completion")
            print("PASS: COD collection blocked before pickup completion")

            orders.update_one(
                {"_id": order_a["_id"]},
                {"$set": {"status": "completed"}},
            )

            try:
                cod_service.record_cod_collection(staff_b, reference_a)
            except HTTPException as exc:
                require(exc.status_code == 404, "Expected 404 for another branch")
            else:
                raise AssertionError("Another branch recorded COD")
            print("PASS: COD collection is scoped to the owning branch")

            collected = cod_service.record_cod_collection(staff_a, reference_a)["cod"]
            require(collected["status"] == "collected", "COD status was not saved")
            require(collected["amount_collected_piastres"] == 4200, "Wrong collection amount")
            require(collected["collected_by"] == staff_a.user_id, "Wrong collection actor")
            require(bool(collected["receipt_reference"]), "Receipt reference is missing")
            print("PASS: completed pickup recorded EGP 42 and a receipt reference")

            retried = cod_service.record_cod_collection(staff_a, reference_a)["cod"]
            require(retried == collected, "Retry changed the collection record")
            other_order = orders.find_one({"_id": order_b["_id"]})
            require(other_order["cod"] == order_b["cod"], "Other branch's COD changed")
            print("PASS: retry preserved the receipt and the other branch's COD")

            receipt_order = orders.find_one({"_id": order_a["_id"]})
            payment = orders_router.tracked_cod_payment(receipt_order)
            require(payment.status == "collected", "Tracking did not show collected COD")
            require(payment.amount_due_piastres == 0, "Tracking still showed cash due")
            require(payment.amount_collected_piastres == 4200, "Wrong amount on receipt")
            require(
                payment.receipt_reference == collected["receipt_reference"],
                "Tracking showed a different receipt reference",
            )
            require(payment.collected_at is not None, "Receipt was missing collection time")
            require("collected_by" not in payment.model_dump(), "Tracking exposed the staff ID")
            print("PASS: customer payment summary exposes the receipt without the staff ID")
        
        finally:
            cod_service.orders_collection = original_cod_orders

        # Force the second child insert to fail inside the transaction.
        orders.create_index([("customer_id", 1), ("pharmacy_id", 1)], unique=True)
        customer, request, quote = prepare()
        sentinel = orders.insert_one({
            "customer_id": customer, "pharmacy_id": "test-branch-b",
        }).inserted_id
        try:
            order_service.submit_ready_checkout(customer, request, quote)
        except HTTPException as exc:
            require(exc.status_code == 409, "Expected HTTP 409 for duplicate-key rollback")
        else:
            raise AssertionError("Expected the transaction to fail")

        cart = carts.find_one({"_id": customer})
        require(cart["revision"] == 4 and len(cart["lines"]) == 2, "Cart did not roll back")
        require(checkouts.count_documents({"customer_id": customer}) == 0, "Checkout did not roll back")
        require(orders.count_documents({"customer_id": customer}) == 1, "Child order did not roll back")
        require(orders.find_one({"_id": sentinel}) is not None, "Sentinel was lost")
        print("PASS: failed child insert rolled back checkout, orders, and cart update")
    finally:
        for name, original in originals.items():
            setattr(order_service, name, original)
        try:
            for collection in created:
                collection.drop()
        finally:
            client.close()


if __name__ == "__main__":
    main()

