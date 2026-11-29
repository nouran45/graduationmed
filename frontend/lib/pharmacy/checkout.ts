import { apiJson } from "@/lib/auth-client"

export interface CheckoutLine {
    product_id: string
    product_name: string
    quantity: number
    cart_unit_price_piastres: number
    current_unit_price_piastres: number | null
}

export interface CheckoutGroup {
    pharmacy_id: string
    pharmacy_name: string
    branch_id: string | null
    fulfilment_method: "pickup"
    lines: CheckoutLine[]
    subtotal_piastres: number | null
    pickup_fee_piastres: number | null
    total_piastres: number | null
    issues: {
        code: string
        message: string
        product_id: string | null
    }[]
}

export interface CheckoutReview {
    cart_revision: number
    currency: "EGP"
    status: "ready" | "blocked"
    groups: CheckoutGroup[]
    total_piastres: number | null
    quote_id: string | null
    expires_at: string | null
}

export function requestCheckoutReview(
    expectedRevision: number,
    signal?: AbortSignal,
): Promise<CheckoutReview> {
    return apiJson<CheckoutReview>("/api/checkout/quote", {
        method: "POST",
        cache: "no-store",
        signal,
        body: JSON.stringify({ expected_revision: expectedRevision }),
    })
}