
"use client"

import type { MarketProduct } from "@/lib/pharmacy/types"

const STORAGE_KEY = "medicheck_recently_viewed_v1"
const MAX_ITEMS = 12

function getProductIdentity(product: MarketProduct): string {
    return String(product.key)
}

export function getRecentlyViewed(): MarketProduct[] {
    if (typeof window === "undefined") return []

    try {
        const saved = localStorage.getItem(STORAGE_KEY)
        if (!saved) return []

        const parsed: unknown = JSON.parse(saved)
        if (!Array.isArray(parsed)) return []

        return parsed.slice(0, MAX_ITEMS) as MarketProduct[]
    } catch {
        return []
    }
}

export function addRecentlyViewed(product: MarketProduct): void {
    if (typeof window === "undefined") return

    try {
        const current = getRecentlyViewed()
        const identity = getProductIdentity(product)

        const updated = [
            product,
            ...current.filter(
                (item) => getProductIdentity(item) !== identity
            ),
        ].slice(0, MAX_ITEMS)

        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated))

        window.dispatchEvent(
            new CustomEvent("pharmacy-recently-viewed-updated", {
                detail: updated,
            })
        )
    } catch {
        // Browsing history is optional; don't interrupt the product page.
    }
}
