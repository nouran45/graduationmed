
from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator


QuoteId = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)
]
IdempotencyKey = Annotated[
    str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{16,128}$")
]
ContactPhone = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=5, max_length=30)
]


class CheckoutSubmitRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    quote_id: QuoteId
    expected_revision: int = Field(strict=True, ge=0)
    idempotency_key: IdempotencyKey
    contact_phone: ContactPhone | None = None


class SubmittedOrder(BaseModel):
    order_id: str
    order_reference: str
    pharmacy_id: str
    pharmacy_name: str
    status: Literal["pending_pharmacy"]
    fulfilment_status: Literal["local", "pending_send", "reserved"]
    payment_method: Literal["cod"]
    amount_due_piastres: int = Field(ge=0)


class CheckoutSubmitResponse(BaseModel):
    checkout_reference: str
    currency: Literal["EGP"] = "EGP"
    orders: list[SubmittedOrder] = Field(min_length=1)
    total_piastres: int = Field(ge=0)


class ReadyQuoteLine(BaseModel):
    product_id: str = Field(min_length=1)
    product_name: str = Field(min_length=1)
    quantity: int = Field(strict=True, ge=1, le=99)
    unit_price_piastres: int = Field(strict=True, ge=1)


class ReadyQuoteGroup(BaseModel):
    pharmacy_id: str = Field(min_length=1)
    pharmacy_local_id: str = Field(min_length=1)
    pharmacy_name: str = Field(min_length=1)
    branch_id: str | None = Field(default=None, min_length=1)
    fulfilment_method: Literal["pickup"]
    lines: list[ReadyQuoteLine] = Field(min_length=1, max_length=50)
    subtotal_piastres: int = Field(strict=True, ge=0)
    pickup_fee_piastres: int = Field(strict=True, ge=0)
    total_piastres: int = Field(strict=True, ge=0)

    @model_validator(mode="after")
    def check_group_totals(self) -> "ReadyQuoteGroup":
        subtotal = sum(line.quantity * line.unit_price_piastres for line in self.lines)
        if self.subtotal_piastres != subtotal:
            raise ValueError("Pharmacy subtotal does not match its items.")
        if self.total_piastres != subtotal + self.pickup_fee_piastres:
            raise ValueError("Pharmacy total does not match its subtotal and pickup fee.")
        if len({line.product_id for line in self.lines}) != len(self.lines):
            raise ValueError("A pharmacy quote cannot contain duplicate offer lines.")
        return self


class ReadyQuoteSnapshot(BaseModel):
    status: Literal["ready"]
    currency: Literal["EGP"]
    cart_revision: int = Field(strict=True, ge=0)
    expires_at: datetime
    groups: list[ReadyQuoteGroup] = Field(min_length=1, max_length=50)
    total_piastres: int = Field(strict=True, ge=0)

    @model_validator(mode="after")
    def check_checkout_totals(self) -> "ReadyQuoteSnapshot":
        if len({group.pharmacy_id for group in self.groups}) != len(self.groups):
            raise ValueError("A checkout quote must have one group per pharmacy.")
        if self.total_piastres != sum(group.total_piastres for group in self.groups):
            raise ValueError("Checkout total does not match the pharmacy totals.")
        return self


class CheckoutHistoryItem(BaseModel):
    checkout_reference: str
    created_at: datetime
    currency: Literal["EGP"]
    original_total_piastres: int = Field(ge=0)


class TrackedCodPayment(BaseModel):
    status: Literal["uncollected", "collected", "not_due", "unknown"]
    amount_due_piastres: int | None = Field(default=None, ge=0)
    amount_collected_piastres: int | None = Field(default=None, ge=0)
    receipt_reference: str | None = None
    collected_at: datetime | None = None


class TrackedPharmacyOrder(BaseModel):
    order_reference: str
    pharmacy_id: str
    pharmacy_name: str
    status: str
    fulfilment_status: str
    original_total_piastres: int = Field(ge=0)
    rejection_message: str | None = None
    cod: TrackedCodPayment


class CheckoutTrackingResponse(CheckoutHistoryItem):
    orders: list[TrackedPharmacyOrder]
