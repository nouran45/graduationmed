"""
Phase 5 step 8: how sensitive each operation is, for the fusion engine only.

The starting point is the backend's hand-written route registry (backend/security/event_schema.py, classify_route:
low | medium | high per route template). Those values are also XGBoost features, so they are NOT edited for Phase 5:
changing them there would change what the deployed XGBoost model sees. Changes decided in the Phase 5 review go
into OVERRIDES below and affect the fusion engine only.

Only the boundary "high / not high" matters to the engine: a medium-level session is raised to high when its most
suspicious request is a high-sensitivity operation.
"""
from __future__ import annotations

# route template -> "low" | "medium" | "high". fusion_v1 used the backend's values unchanged; the Phase 5 review
# (fusion_v2) changed these:
OVERRIDES: dict[str, str] = {
    "/api/saved-products": "medium",                       # a list of saved products: low value (backend: high)
    "/api/saved-products/{product_id}": "medium",
    "/api/checkout/history": "high",                       # lists the medicines a person bought (backend: medium)
    "/api/pharmacy/orders/{order_reference}": "high",      # an order's contents: medicines of a named customer
}
