"""Products a signed-in customer has saved."""

from datetime import datetime, timezone
from typing import Annotated

from bson import ObjectId
from fastapi import APIRouter, Depends, Path, Response
from pydantic import BaseModel, Field
from pymongo import DESCENDING

from database import db
from routers.cart import cart_customer_id

router = APIRouter(prefix="/api/saved-products", tags=["saved products"])
saved = db["saved_products"]

ProductId = Annotated[str, Path(pattern=r"^[0-9]{1,32}$")]


class SavedProductIn(BaseModel):
    name: str = Field(min_length=1, max_length=300)
    category: str | None = Field(default=None, max_length=200)
    image_url: str | None = Field(default=None, max_length=2000)
    is_medicine: bool = False
    is_fridge: bool = False
    href: str = Field(max_length=500, pattern=r"^/pharmacy/")


@router.get("")
def list_saved(
    response: Response,
    customer_id: ObjectId = Depends(cart_customer_id),
):
    response.headers["Cache-Control"] = "private, no-store"
    rows = saved.find(
        {"customer_id": customer_id},
        {"_id": 0, "customer_id": 0},
    )
    return list(rows.sort("saved_at", DESCENDING).limit(200))


@router.put("/{product_id}")
def save(
    product_id: ProductId,
    data: SavedProductIn,
    response: Response,
    customer_id: ObjectId = Depends(cart_customer_id),
):
    response.headers["Cache-Control"] = "private, no-store"
    saved.update_one(
        {"_id": f"{customer_id}:{product_id}"},
        {
            "$set": {
                **data.model_dump(),
                "customer_id": customer_id,
                "product_id": product_id,
            },
            "$setOnInsert": {"saved_at": datetime.now(timezone.utc)},
        },
        upsert=True,
    )
    return {"saved": True}


@router.delete("/{product_id}")
def remove(
    product_id: ProductId,
    response: Response,
    customer_id: ObjectId = Depends(cart_customer_id),
):
    response.headers["Cache-Control"] = "private, no-store"
    saved.delete_one({"_id": f"{customer_id}:{product_id}"})
    return {"saved": False}
