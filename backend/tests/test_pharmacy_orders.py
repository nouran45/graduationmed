from datetime import datetime, timezone

from bson import ObjectId

from database import (
    orders_collection,
    pharmacies_collection,
    pharmacy_applications_collection,
    pharmacy_staff_collection,
    users,
)
from tests.conftest import auth
from tests.test_authorization import setup_pharmacy


def map_approved_pharmacy(pharmacy_id, owner_id, name):
    external_id = f"sync-{pharmacy_id}"
    pharmacies_collection.update_one(
        {"id": pharmacy_id},
        {"$set": {
            "pharmasync_id": external_id,
            "verification_status": "approved",
        }},
    )
    pharmacy_applications_collection.insert_one({
        "application_id": f"test-{ObjectId()}",
        "user_id": owner_id,
        "pharmacy_id": pharmacy_id,
        "pharmasync_id": external_id,
        "pharmacy_name": name,
        "status": "approved",
    })
    return external_id


def test_approved_owner_without_membership_can_access_only_linked_inbox(client):
    owner_headers, owner_id = auth(client, "legacy-inbox-owner@example.com")
    pharmacy_id, _branch_id = setup_pharmacy(
        client, owner_headers, name="Legacy Owner Pharmacy"
    )
    external_id = map_approved_pharmacy(
        pharmacy_id, owner_id, "Legacy Owner Pharmacy"
    )
    users.update_one(
        {"_id": ObjectId(owner_id)},
        {"$set": {
            "role": "pharmacy_owner",
            "pharmacy_id": pharmacy_id,
            "pharmasync_id": external_id,
        }},
    )
    pharmacy_staff_collection.delete_many({
        "user_id": ObjectId(owner_id),
        "pharmacy_id": pharmacy_id,
    })

    inbox = client.get("/api/pharmacy/orders", headers=owner_headers)
    assert inbox.status_code == 200, inbox.text
    assert inbox.json()["orders"] == []
    assert inbox.json()["total"] == 0
    assert client.get(
        "/api/pharmacy/orders",
        headers={**owner_headers, "X-Pharmacy-ID": "another-pharmacy"},
    ).status_code == 403

    pharmacy_staff_collection.insert_one({
        "user_id": ObjectId(owner_id),
        "pharmacy_id": pharmacy_id,
        "staff_role": "owner",
        "active": False,
    })
    assert client.get("/api/pharmacy/orders", headers=owner_headers).status_code == 403


def test_pharmacy_inbox_is_scoped_to_authorized_branch(client):
    owner_a, owner_a_id = auth(client, "inbox-owner-a@example.com")
    owner_b, owner_b_id = auth(client, "inbox-owner-b@example.com")
    customer, customer_id = auth(client, "inbox-customer@example.com")

    pharmacy_a, branch_a = setup_pharmacy(client, owner_a, name="Inbox Pharmacy A")
    pharmacy_b, branch_b = setup_pharmacy(client, owner_b, name="Inbox Pharmacy B")
    map_approved_pharmacy(pharmacy_a, owner_a_id, "Inbox Pharmacy A")
    map_approved_pharmacy(pharmacy_b, owner_b_id, "Inbox Pharmacy B")

    reference_a = f"MC-{ObjectId()}"
    reference_b = f"MC-{ObjectId()}"

    for branch_id, reference in (
        (branch_a, reference_a),
        (branch_b, reference_b),
    ):
        orders_collection.insert_one({
            "schema_version": 2,
            "branch_id": branch_id,
            "customer_id": ObjectId(customer_id),
            "order_reference": reference,
            "status": "pending_pharmacy",
            "created_at": datetime.now(timezone.utc),
            "fulfilment_method": "pickup",
            "payment_method": "cod",
            "currency": "EGP",
            "total_piastres": 4200,
            "lines": [{
                "product_id": "123",
                "product_name": "Inbox test item",
                "quantity": 1,
            }],
        })

    inbox = "/api/pharmacy/orders"
    for headers, other_headers, own_reference, other_reference in (
        (owner_a, owner_b, reference_a, reference_b),
        (owner_b, owner_a, reference_b, reference_a),
    ):
        response = client.get(inbox, headers=headers)
        assert response.status_code == 200, response.text
        assert [order["order_reference"] for order in response.json()["orders"]] == [own_reference]

        detail = client.get(f"{inbox}/{own_reference}", headers=headers)
        assert detail.status_code == 200, detail.text
        assert "customer_id" not in detail.json()
        assert client.get(f"{inbox}/{other_reference}", headers=headers).status_code == 404
        assert client.post(
            f"{inbox}/{other_reference}/decision",
            headers=headers,
            json={"decision": "accept"},
        ).status_code == 404
        assert client.post(
            f"{inbox}/{other_reference}/complete", headers=headers
        ).status_code == 404
        assert client.post(
            f"{inbox}/{other_reference}/cash-collection", headers=headers
        ).status_code == 404

    assert client.get(inbox, headers=customer).status_code == 403
    assert client.get(
        inbox, headers={**owner_a, "X-Branch-ID": branch_b}
    ).status_code == 403


def test_inbox_separates_orders_waiting_for_reservation_from_needs_review(client):
    owner, owner_id = auth(client, "inbox-reservation-owner@example.com")
    pharmacy_id, _branch_id = setup_pharmacy(
        client, owner, name="Reservation Inbox Pharmacy"
    )
    external_id = map_approved_pharmacy(
        pharmacy_id, owner_id, "Reservation Inbox Pharmacy"
    )
    references = {
        state: f"MC-{ObjectId()}"
        for state in ("pending_send", "sending", "reserved", "local")
    }
    for state, reference in references.items():
        orders_collection.insert_one({
            "schema_version": 3,
            "pharmacy_local_id": pharmacy_id,
            "pharmacy_id": external_id,
            "order_reference": reference,
            "status": "pending_pharmacy",
            "fulfilment": {"status": state},
            "fulfilment_method": "pickup",
            "payment_method": "cod",
            "payment_status": "unpaid",
            "currency": "EGP",
            "total_piastres": 1000,
            "customer": {"name": "Test Customer"},
            "lines": [{
                "product_id": "123",
                "product_name": "Inbox item",
                "quantity": 1,
                "unit_price_piastres": 1000,
            }],
            "status_history": [],
            "created_at": datetime.now(timezone.utc),
        })

    needs_review = client.get(
        "/api/pharmacy/orders",
        params={"status": "pending_pharmacy"},
        headers=owner,
    )
    assert needs_review.status_code == 200, needs_review.text
    assert [item["order_reference"] for item in needs_review.json()["orders"]] == [
        references["local"]
    ]
    assert client.post(
        f"/api/pharmacy/orders/{references['reserved']}/decision",
        headers=owner,
        json={"decision": "reject", "reason": "unavailable"},
    ).status_code == 409
    assert needs_review.json()["counts"]["pending_pharmacy"] == 1
    assert needs_review.json()["counts"]["pending_send"] == 2

    waiting = client.get(
        "/api/pharmacy/orders",
        params={"status": "pending_send"},
        headers=owner,
    )
    assert waiting.status_code == 200, waiting.text
    assert {item["order_reference"] for item in waiting.json()["orders"]} == {
        references["pending_send"],
        references["sending"],
    }


def test_accept_complete_cod_and_cancel_workflow(client):
    owner_h, owner_id = auth(client, "workflow-owner@example.com")
    pharmacy_id, branch_id = setup_pharmacy(client, owner_h, name="Workflow Pharmacy")
    external_id = map_approved_pharmacy(pharmacy_id, owner_id, "Workflow Pharmacy")

    customer_h, customer_id = auth(client, "workflow-customer@example.com")
    reference = f"MC-{ObjectId()}"
    orders_collection.insert_one({
        "schema_version": 3,
        "pharmacy_local_id": pharmacy_id,
        "pharmacy_id": external_id,
        "customer_id": ObjectId(customer_id),
        "order_reference": reference,
        "status": "pending_pharmacy",
        "created_at": datetime.now(timezone.utc),
        "fulfilment": {"status": "local"},
        "fulfilment_method": "pickup",
        "payment_method": "cod",
        "currency": "EGP",
        "total_piastres": 4200,
        "lines": [{"product_id": "123", "product_name": "Workflow item", "quantity": 1}],
        "cod": {"status": "uncollected", "amount_collected_piastres": 0},
    })
    base = f"/api/pharmacy/orders/{reference}"

    cancelled_reference = f"MC-{ObjectId()}"
    orders_collection.insert_one({
        "schema_version": 3,
        "pharmacy_local_id": pharmacy_id,
        "pharmacy_id": external_id,
        "customer_id": ObjectId(customer_id),
        "order_reference": cancelled_reference,
        "status": "pending_pharmacy",
        "created_at": datetime.now(timezone.utc),
        "fulfilment": {"status": "local"},
        "fulfilment_method": "pickup",
        "payment_method": "cod",
        "currency": "EGP",
        "total_piastres": 1000,
        "lines": [{"product_id": "124", "product_name": "Cancelled item", "quantity": 1}],
        "cod": {"status": "uncollected", "amount_collected_piastres": 0},
    })

    cancel = client.post(
        f"/api/checkout/orders/{cancelled_reference}/cancel",
        headers=customer_h,
    )
    assert cancel.status_code == 200
    assert cancel.json()["status"] == "cancelled"
    stored = orders_collection.find_one({"order_reference": cancelled_reference})
    assert stored["fulfilment"] == {"status": "local"}

    accepted = client.post(
        f"{base}/decision",
        headers=owner_h,
        json={"decision": "accept"},
    )
    assert accepted.status_code == 422
    accepted = client.post(
        f"{base}/decision",
        headers=owner_h,
        json={
            "decision": "accept",
            "expiry_reviewed": True,
            "prescription_reviewed": True,
        },
    )
    assert accepted.status_code == 200
    assert accepted.json()["status"] == "accepted"
    stored = orders_collection.find_one({"order_reference": reference})
    assert stored["fulfilment"] == {"status": "local"}
    assert client.post(f"{base}/complete", headers=owner_h).status_code == 409
    prepared = client.post(f"{base}/prepare", headers=owner_h)
    assert prepared.status_code == 200
    assert prepared.json()["status"] == "preparing"
    assert client.post(f"{base}/complete", headers=owner_h).status_code == 409
    ready = client.post(f"{base}/ready", headers=owner_h)
    assert ready.status_code == 200
    assert ready.json()["status"] == "ready"
    assert client.post(
        f"/api/checkout/orders/{reference}/cancel",
        headers=customer_h,
    ).status_code == 409
    assert client.post(
        f"{base}/cash-collection", headers=owner_h
    ).status_code == 409

    accepted_again = client.post(
        f"{base}/decision",
        headers=owner_h,
        json={
            "decision": "accept",
            "expiry_reviewed": True,
            "prescription_reviewed": True,
        },
    )
    assert accepted_again.status_code == 409

    completed = client.post(f"{base}/complete", headers=owner_h)
    assert completed.status_code == 200
    assert completed.json()["status"] == "completed"
    stored = orders_collection.find_one({"order_reference": reference})
    assert stored["fulfilment"] == {"status": "local"}
    assert stored["pharmacist_review"]["reviewed_by"]
    assert stored["pharmacist_review"]["reviewed_at"]
    assert [entry["status"] for entry in stored["status_history"]] == [
        "accepted",
        "preparing",
        "ready",
        "completed",
    ]

    collected = client.post(f"{base}/cash-collection", headers=owner_h)
    assert collected.status_code == 200
    assert collected.json()["cod"]["status"] == "collected"
    assert collected.json()["cod"]["receipt_reference"]
    assert orders_collection.find_one({"order_reference": reference})["payment_status"] == "paid"

    duplicate = client.post(f"{base}/cash-collection", headers=owner_h)
    assert duplicate.status_code == 200
    assert duplicate.json()["cod"]["receipt_reference"] == collected.json()["cod"]["receipt_reference"]


def test_reject_is_customer_safe_and_inventory_staff_cannot_decide(client):
    owner_h, owner_id = auth(client, "reject-owner@example.com")
    pharmacy_id, branch_id = setup_pharmacy(client, owner_h, name="Reject Pharmacy")
    external_id = map_approved_pharmacy(pharmacy_id, owner_id, "Reject Pharmacy")

    inventory_h, _ = auth(client, "reject-inventory@example.com")
    staff = client.post(
        f"/api/pharmacies/{pharmacy_id}/staff",
        headers=owner_h,
        json={"email": "reject-inventory@example.com", "staff_role": "inventory", "branch_ids": [branch_id]},
    )
    assert staff.status_code == 201

    customer_h, customer_id = auth(client, "reject-customer@example.com")
    reference = f"MC-{ObjectId()}"
    orders_collection.insert_one({
        "schema_version": 3,
        "pharmacy_local_id": pharmacy_id,
        "pharmacy_id": external_id,
        "customer_id": ObjectId(customer_id),
        "order_reference": reference,
        "status": "pending_pharmacy",
        "created_at": datetime.now(timezone.utc),
        "fulfilment": {"status": "local"},
        "fulfilment_method": "pickup",
        "payment_method": "cod",
        "currency": "EGP",
        "total_piastres": 1000,
        "lines": [{"product_id": "125", "product_name": "Rejected item", "quantity": 1}],
        "cod": {"status": "uncollected", "amount_collected_piastres": 0},
    })

    denied = client.post(
        f"/api/pharmacy/orders/{reference}/decision",
        headers=inventory_h,
        json={"decision": "reject", "reason": "cannot_fulfill"},
    )
    assert denied.status_code == 403

    rejected = client.post(
        f"/api/pharmacy/orders/{reference}/decision",
        headers=owner_h,
        json={"decision": "reject", "reason": "cannot_fulfill"},
    )
    assert rejected.status_code == 200
    assert rejected.json()["status"] == "rejected"
    assert rejected.json()["rejection_message"] == "The pharmacy cannot fulfill this order."
    stored = orders_collection.find_one({"order_reference": reference})
    assert stored["fulfilment"] == {"status": "local"}