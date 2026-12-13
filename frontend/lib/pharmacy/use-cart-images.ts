"use client"

import { useEffect, useMemo, useRef, useState } from "react"

import { fetchProducts } from "@/lib/pharmacy/api"
import { groupProducts } from "@/lib/pharmacy/marketplace"

// Same key the cart page uses, so images found in one place show in both.
const IMAGE_CACHE_KEY = "pharmacy-cart-product-images-v1"

export type ProductImageInfo = {
    src?: string | null
    category?: string | null
    isMedicine?: boolean
    isFridge?: boolean
}

export type ImageCache = Record<string, ProductImageInfo>

export type ImageLine = {
    pharmacy_id: string
    product_id: string
    product_name: string
}

export const imageKey = (line: Pick<ImageLine, "pharmacy_id" | "product_id">) =>
    `${line.pharmacy_id}:${line.product_id}`

function readCache(): ImageCache {
    try {
        const stored = localStorage.getItem(IMAGE_CACHE_KEY)
        if (!stored) return {}

        const parsed = JSON.parse(stored)
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
            return {}
        }

        return parsed as ImageCache
    } catch {
        return {}
    }
}

function saveCache(images: ImageCache) {
    try {
        localStorage.setItem(IMAGE_CACHE_KEY, JSON.stringify(images))
    } catch {
        // Browser storage can be unavailable or full. Images are optional.
    }
}

/**
 * Returns product images for a list of pharmacy lines.
 * Cached images appear immediately; missing ones are looked up in the marketplace.
 */
export function useProductImages(lines: ImageLine[]) {
    const [images, setImages] = useState<ImageCache>({})
    const [loading, setLoading] = useState(false)

    const linesRef = useRef(lines)
    linesRef.current = lines

    const signature = useMemo(() => lines.map(imageKey).join("|"), [lines])

    useEffect(() => {
        const current = linesRef.current

        if (current.length === 0) {
            setLoading(false)
            return
        }

        let active = true
        const controller = new AbortController()

        const cached = readCache()
        setImages((previous) => ({ ...previous, ...cached }))

        const missing = current.filter((line) => !cached[imageKey(line)]?.src)

        if (missing.length === 0) {
            setLoading(false)
            return
        }

        setLoading(true)

        void (async () => {
            const found: ImageCache = {}

            await Promise.all(
                missing.map(async (line) => {
                    try {
                        const response = await fetchProducts(
                            {
                                q: line.product_name,
                                pharmacy_id: line.pharmacy_id,
                                limit: 10,
                            },
                            controller.signal,
                        )

                        const match = groupProducts(response.items).find((product) =>
                            product.offers.some(
                                (offer) =>
                                    offer.pharmacyId === line.pharmacy_id &&
                                    offer.productId === line.product_id,
                            ),
                        )

                        if (!match?.imageUrl) return

                        found[imageKey(line)] = {
                            src: match.imageUrl,
                            category: match.category,
                            isMedicine: match.isMedicine,
                            isFridge: match.isFridge,
                        }
                    } catch {
                        // A missing image falls back to the product placeholder.
                    }
                }),
            )

            if (!active) return

            if (Object.keys(found).length > 0) {
                saveCache({ ...readCache(), ...found })
                setImages((previous) => ({ ...previous, ...found }))
            }

            setLoading(false)
        })()

        return () => {
            active = false
            controller.abort()
        }
    }, [signature])

    return { images, loading }
}