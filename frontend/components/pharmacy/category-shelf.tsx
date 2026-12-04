"use client"

import { useMemo } from "react"

import {
    useInView,
    useProductFeed,
} from "@/lib/pharmacy/hooks"

import type { ApiCategory } from "@/lib/pharmacy/types"

import { Shelf } from "./product-card"


/* =====================================================
   CATEGORY HELPERS
===================================================== */

export const categoryKeyOf = (c: ApiCategory) =>
    String(c.category_key ?? c.name ?? c.name_ar ?? "")

export const categoryNameOf = (c: ApiCategory) =>
    c.name || c.name_ar || "Unnamed category"


/* =====================================================
   IMAGE VALIDATION
===================================================== */

function isValidImage(value: unknown): boolean {
    if (typeof value === "string") {
        const url = value.trim().toLowerCase()

        return (
            url.length > 0 &&
            !url.includes("placeholder") &&
            !url.includes("no-image") &&
            !url.includes("no_image") &&
            !url.includes("default-product") &&
            (
                url.startsWith("https://") ||
                url.startsWith("http://") ||
                url.startsWith("/")
            )
        )
    }

    if (value && typeof value === "object") {
        const raw = value as Record<string, unknown>

        return [
            raw.url,
            raw.src,
            raw.image_url,
            raw.original_url,
            raw.path,
        ].some(isValidImage)
    }

    return false
}


/* =====================================================
   CHECK PRODUCT IMAGE
===================================================== */

function hasProductImage(product: unknown): boolean {
    if (!product || typeof product !== "object") {
        return false
    }

    const raw = product as Record<string, unknown>

    const candidates = [
        raw.image_url,
        raw.imageUrl,
        raw.image,
        raw.thumbnail,
        raw.thumbnail_url,
        raw.thumbnailUrl,
        raw.product_image,
        raw.product_image_url,
        raw.main_image,
        raw.photo,
        raw.picture,
    ]

    if (candidates.some(isValidImage)) {
        return true
    }

    if (Array.isArray(raw.images)) {
        return raw.images.some(isValidImage)
    }

    return false
}


/* =====================================================
   CHECK GROUPED PRODUCT IMAGES
===================================================== */

function hasGroupImage(group: unknown): boolean {
    if (!group || typeof group !== "object") {
        return false
    }

    const raw = group as Record<string, unknown>

    // Image stored directly inside the group.

    if (hasProductImage(raw)) {
        return true
    }

    // Image stored inside the representative product.

    const nestedProducts = [
        raw.product,
        raw.representative,
        raw.representativeProduct,
        raw.representative_product,
        raw.bestOffer,
        raw.best_offer,
        raw.primary,
        raw.primaryProduct,
    ]

    if (nestedProducts.some(hasProductImage)) {
        return true
    }

    // Image stored inside grouped pharmacy listings.

    const collections = [
        raw.products,
        raw.offers,
        raw.listings,
        raw.items,
        raw.variants,
    ]

    for (const collection of collections) {
        if (Array.isArray(collection)) {
            if (
                collection.some((item) => {
                    if (hasProductImage(item)) {
                        return true
                    }

                    if (item && typeof item === "object") {
                        const entry =
                            item as Record<string, unknown>

                        return hasProductImage(entry.product)
                    }

                    return false
                })
            ) {
                return true
            }
        }
    }

    return false
}


/* =====================================================
   CATEGORY SHELF
===================================================== */

export function CategoryShelf({
    category,
    pharmacyId,
    limit = 4,
}: {
    category: ApiCategory
    pharmacyId?: string
    limit?: number
}) {
    const [ref, seen] = useInView<HTMLDivElement>()

    const key = categoryKeyOf(category)

    /*
        Fetch more candidates because some products
        may not have images.

        The shelf still displays only the requested limit.
    */

    const feed = useProductFeed(
        {
            category_key: key,
            pharmacy_id: pharmacyId,
        },
        Math.max(limit * 10, 40),
        seen
    )


    /* =================================================
       SELECT ONLY PRODUCTS WITH IMAGES
    ================================================= */

    const productsWithImages = useMemo(() => {
        return (feed.groups ?? [])
            .filter(hasGroupImage)
            .slice(0, limit)
    }, [feed.groups, limit])


    /* =================================================
       CATEGORY NAVIGATION
    ================================================= */

    const href = pharmacyId
        ? `/pharmacy/store/${encodeURIComponent(
            pharmacyId
        )}?category=${encodeURIComponent(key)}`
        : `/pharmacy/category/${encodeURIComponent(key)}`


    /* =================================================
       USER INTERFACE
    ================================================= */

    return (
        <div
            ref={ref}
            className={
                !seen || feed.loading
                    ? "min-h-[120px]"
                    : ""
            }
        >
            {seen &&
                (feed.loading ||
                    productsWithImages.length > 0) && (

                    <Shelf
                        title={categoryNameOf(category)}
                        eyebrow="Explore by category"
                        href={href}
                        hrefLabel="View all"
                        products={productsWithImages}
                        loading={feed.loading}
                        limit={limit}
                        pharmacyId={pharmacyId}
                    />

                )}
        </div>
    )
}