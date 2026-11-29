from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from schemas.cart import PharmacyId


IssueCode = Literal[
    "branch_unmapped",
    "branch_unavailable",
    "pickup_unavailable",
    "offer_unavailable",
    "price_unavailable",
    "stock_stale",
    "stock_unknown",
    "insufficient_stock",
    "expiry_unverified",
    "prescription_status_unverified",
    "prescription_review_required",
    "pickup_terms_unverified",
    "minimum_not_met",
]


class CheckoutQuoteRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    expected_revision: int = Field(strict=True, ge=0)


class CheckoutIssue(BaseModel):
    code: IssueCode
    message: str
    product_id: str | None = None


class CheckoutLine(BaseModel):
    product_id: str
    product_name: str
    quantity: int
    cart_unit_price_piastres: int
    current_unit_price_piastres: int | None = None


class CheckoutGroup(BaseModel):
    pharmacy_id: PharmacyId
    pharmacy_name: str
    branch_id: str | None = None
    fulfilment_method: Literal["pickup"] = "pickup"
    lines: list[CheckoutLine]
    subtotal_piastres: int | None = None
    pickup_fee_piastres: int | None = None
    total_piastres: int | None = None
    issues: list[CheckoutIssue]


class CheckoutQuoteResponse(BaseModel):
    cart_revision: int
    currency: Literal["EGP"] = "EGP"
    status: Literal["ready", "blocked"]
    groups: list[CheckoutGroup]
    total_piastres: int | None = None
    quote_id: str | None = None
    expires_at: datetime | None = None