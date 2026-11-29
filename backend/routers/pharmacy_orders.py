from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Response
from pydantic import BaseModel
from pymongo import DESCENDING

from database import orders_collection
from security.authorization import BranchContext, branch_permission


router = APIRouter(prefix="/api/pharmacy/orders", tags=["pharmacy orders"])
inbox_access = branch_permission("orders.read")


class InboxLine(BaseModel):
    product_id: str
    product_name: str
    quantity: int


class InboxOrder(BaseModel):
    order_reference: str
    status: str
    created_at: datetime
    fulfilment_method: str
    payment_method: str
    currency: str
    total_piastres: int
    lines: list[InboxLine]


INBOX_FIELDS = {
    "_id": 0,
    "order_reference": 1,
    "status": 1,
    "created_at": 1,
    "fulfilment_method": 1,
    "payment_method": 1,
    "currency": 1,
    "total_piastres": 1,
    "lines.product_id": 1,
    "lines.product_name": 1,
    "lines.quantity": 1,
}


@router.get("", response_model=list[InboxOrder])
def list_pending_orders(
    response: Response,
    branch: BranchContext = Depends(inbox_access),
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
) -> list[InboxOrder]:
    response.headers["Cache-Control"] = "private, no-store"
    records = (
        orders_collection.find(
            {
                "schema_version": 2,
                "branch_id": branch.branch_id,
                "status": "pending_pharmacy",
            },
            INBOX_FIELDS,
        )
        .sort([("created_at", DESCENDING), ("_id", DESCENDING)])
        .limit(limit)
    )
    return [InboxOrder.model_validate(record) for record in records]


@router.get("/{order_reference}", response_model=InboxOrder)
def get_branch_order(
    order_reference: Annotated[str, Path(pattern=r"^MC-[0-9a-f]{24}$")],
    response: Response,
    branch: BranchContext = Depends(inbox_access),
) -> InboxOrder:
    response.headers["Cache-Control"] = "private, no-store"
    record = orders_collection.find_one(
        {
            "schema_version": 2,
            "branch_id": branch.branch_id,
            "order_reference": order_reference,
        },
        INBOX_FIELDS,
    )
    if record is None:
        raise HTTPException(status_code=404, detail="Order not found.")
    return InboxOrder.model_validate(record)