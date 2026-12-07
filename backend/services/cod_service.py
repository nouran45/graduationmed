from datetime import datetime, timezone

from bson import ObjectId
from fastapi import HTTPException
from pymongo import ReturnDocument

from database import orders_collection
from services.pharmacy_order_scope import pharmacy_order_scope


def _scope(context, order_reference: str) -> dict:
    scope = {
        "schema_version": {"$in": [2, 3]},
        "order_reference": order_reference,
        "payment_method": "cod",
        "fulfilment_method": "pickup",
    }
    if hasattr(context, "pharmasync_id"):
        scope.update(pharmacy_order_scope(context.pharmacy_id, context.pharmasync_id, context.branch_ids))
    else:
        scope["branch_id"] = context.branch_id
    return scope


def record_cod_collection(context, order_reference: str) -> dict:
    """Record cash for one completed order using an authorized pharmacy context."""
    scope = _scope(context, order_reference)
    projection = {
        "_id": 0,
        "order_reference": 1,
        "status": 1,
        "total_piastres": 1,
        "cod": 1,
    }

    order = orders_collection.find_one(scope, projection)
    if order is None:
        raise HTTPException(404, "Order not found.")

    cod = order.get("cod") or {}
    if cod.get("status") == "collected" and cod.get("receipt_reference"):
        if order.get("status") != "completed":
            raise HTTPException(409, "This order is not ready for COD collection.")
        return order

    total = order["total_piastres"]
    if type(total) is not int or total <= 0:
        raise HTTPException(409, "This order does not have a collectible COD amount.")

    actor_id = context.user_id
    now = datetime.now(timezone.utc)
    updated = orders_collection.find_one_and_update(
        {
            **scope,
            "status": "completed",
            "total_piastres": total,
            "cod.status": "uncollected",
            "cod.amount_collected_piastres": 0,
        },
        {
            "$set": {
                "cod.status": "collected",
                "cod.amount_collected_piastres": total,
                "cod.collected_at": now,
                "cod.collected_by": actor_id,
                "cod.receipt_reference": f"MC-R-{ObjectId()}",
                "payment_status": "paid",
                "updated_at": now,
            }
        },
        projection=projection,
        return_document=ReturnDocument.AFTER,
    )
    if updated is not None:
        return updated

    existing = orders_collection.find_one(scope, projection)
    cod = (existing or {}).get("cod") or {}
    if cod.get("status") == "collected" and cod.get("receipt_reference"):
        return existing

    raise HTTPException(409, "This order is not ready for COD collection.")
