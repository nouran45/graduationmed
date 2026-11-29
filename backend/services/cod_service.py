from datetime import datetime, timezone

from bson import ObjectId
from fastapi import HTTPException
from pymongo import ReturnDocument

from database import orders_collection
from security.authorization import BranchContext


def record_cod_collection(branch: BranchContext, order_reference: str) -> dict:
    """Record cash for one completed order using an authorized branch context."""
    scope = {
        "schema_version": 2,
        "branch_id": branch.branch_id,
        "order_reference": order_reference,
        "payment_method": "cod",
    }
    projection = {"_id": 0, "order_reference": 1, "total_piastres": 1, "cod": 1}

    order = orders_collection.find_one(scope, projection)
    if order is None:
        raise HTTPException(404, "Order not found.")

    cod = order.get("cod") or {}
    if cod.get("status") == "collected" and cod.get("receipt_reference"):
        return order

    total = order["total_piastres"]
    if type(total) is not int or total <= 0:
        raise HTTPException(409, "This order does not have a collectible COD amount.")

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
                "cod.collected_by": branch.user_id,
                "cod.receipt_reference": f"MC-R-{ObjectId()}",
                "updated_at": now,
            }
        },
        projection=projection,
        return_document=ReturnDocument.AFTER,
    )
    if updated is not None:
        return updated

    # A concurrent request may have recorded the cash while this one waited.
    existing = orders_collection.find_one(scope, projection)
    cod = (existing or {}).get("cod") or {}
    if cod.get("status") == "collected" and cod.get("receipt_reference"):
        return existing

    raise HTTPException(409, "This order is not ready for COD collection.")