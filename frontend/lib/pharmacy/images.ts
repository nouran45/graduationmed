// lib/pharmacy/images.ts
// One shared place for "does this product have a picture?"

const IMAGE_KEYS = [
    "image_url", "imageUrl", "image", "thumbnail", "thumbnail_url", "thumbnailUrl",
    "product_image", "product_image_url", "main_image", "photo", "picture", "images",
]

const URL_KEYS = ["url", "src", "image_url", "original_url", "path"]

const NESTED_KEYS = [
    "product", "representative", "representativeProduct", "representative_product",
    "bestOffer", "best_offer", "primary", "primaryProduct",
    "products", "offers", "listings", "items", "variants",
]

const BAD = ["placeholder", "no-image", "no_image", "default-product"]

function readUrl(value: unknown): string | null {
    if (typeof value === "string") {
        const url = value.trim()
        const low = url.toLowerCase()
        if (!url || BAD.some((b) => low.includes(b))) return null
        return /^(https?:\/\/|\/)/i.test(url) ? url : null
    }
    if (Array.isArray(value)) {
        for (const item of value) {
            const found = readUrl(item)
            if (found) return found
        }
        return null
    }
    if (value && typeof value === "object") {
        const raw = value as Record<string, unknown>
        for (const k of URL_KEYS) {
            const found = readUrl(raw[k])
            if (found) return found
        }
    }
    return null
}

export function getImageUrl(entry: unknown, depth = 0): string | null {
    if (!entry || typeof entry !== "object" || depth > 3) return null

    if (Array.isArray(entry)) {
        for (const item of entry) {
            const found = getImageUrl(item, depth + 1)
            if (found) return found
        }
        return null
    }

    const raw = entry as Record<string, unknown>
    for (const k of IMAGE_KEYS) {
        const found = readUrl(raw[k])
        if (found) return found
    }
    for (const k of NESTED_KEYS) {
        const found = getImageUrl(raw[k], depth + 1)
        if (found) return found
    }
    return null
}

export const hasImage = (entry: unknown) => getImageUrl(entry) !== null

/** Products with pictures come first; the original order is kept inside each half. */
export function imagesFirst<T>(list: readonly T[]): T[] {
    const withImg: T[] = []
    const without: T[] = []
    for (const item of list) (hasImage(item) ? withImg : without).push(item)
    return [...withImg, ...without]
}