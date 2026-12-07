from bson import ObjectId
from fastapi import APIRouter, Depends, Response

from routers.cart import cart_customer_id
from schemas.checkout import CheckoutQuoteRequest, CheckoutQuoteResponse
from services.checkout_service import review_checkout


router = APIRouter(prefix="/api/checkout", tags=["checkout"])


@router.post("/quote", response_model=CheckoutQuoteResponse)
def create_checkout_quote(
    payload: CheckoutQuoteRequest,
    response: Response,
    customer_id: ObjectId = Depends(cart_customer_id),
) -> CheckoutQuoteResponse:
    response.headers["Cache-Control"] = "private, no-store"
    return review_checkout(customer_id, payload.expected_revision)