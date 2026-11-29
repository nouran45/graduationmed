import { apiJson } from "@/lib/auth-client"

export interface CheckoutHistoryItem {
    checkout_reference: string
    created_at: string
    currency: "EGP"
    original_total_piastres: number
}

export interface CheckoutTracking extends CheckoutHistoryItem {
    orders: {
        order_reference: string
        pharmacy_id: string
        pharmacy_name: string
        status: string
        original_total_piastres: number
        cod?: {
            status: "uncollected" | "collected" | "not_due" | "unknown"
            amount_due_piastres: number | null
            amount_collected_piastres: number | null
            receipt_reference: string | null
            collected_at: string | null
        }
    }[]
}

export function getCheckoutHistory(signal: AbortSignal) {
    return apiJson<CheckoutHistoryItem[]>("/api/checkout/history", {
        cache: "no-store",
        signal,
    })
}

export function getCheckoutTracking(reference: string, signal: AbortSignal) {
    return apiJson<CheckoutTracking>(
        `/api/checkout/${encodeURIComponent(reference)}/tracking`,
        { cache: "no-store", signal },
    )
}

const money = new Intl.NumberFormat("en-EG", {
    style: "currency",
    currency: "EGP",
})

export function formatOrderTotal(piastres: number) {
    return money.format(piastres / 100)
}