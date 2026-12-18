"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import {
    X,
    ShoppingBag,
    ArrowRight,
    Minus,
    Plus,
    Trash2,
    ShieldCheck,
    RefreshCw,
} from "lucide-react"

import type { Cart, CartLine } from "@/lib/pharmacy/cart"
import { setCartQuantity } from "@/lib/pharmacy/cart"
import { ProductImage } from "@/components/pharmacy/product-card"
import { fetchProducts } from "@/lib/pharmacy/api"
import { groupProducts } from "@/lib/pharmacy/marketplace"
import { useLanguage } from "@/lib/i18n"

const money = new Intl.NumberFormat("en-EG", {
    style: "currency",
    currency: "EGP",
})

const IMAGE_CACHE_KEY = "pharmacy-cart-product-images-v1"

export interface CartImage {
    src?: string | null
    category?: string | null
    isMedicine?: boolean
    isFridge?: boolean
}

type ImageCache = Record<string, CartImage>

interface CartDrawerProps {
    cart: Cart
    onClose: () => void
    onCartChange: (cart: Cart) => void
    images?: Record<string, CartImage>
}

const lineKey = (line: CartLine) =>
    `${line.pharmacy_id}:${line.product_id}`

function readImageCache(): ImageCache {
    try {
        const stored = localStorage.getItem(IMAGE_CACHE_KEY)

        if (!stored) return {}

        const parsed = JSON.parse(stored)

        if (
            !parsed ||
            typeof parsed !== "object" ||
            Array.isArray(parsed)
        ) {
            return {}
        }

        return parsed as ImageCache
    } catch {
        return {}
    }
}

function saveImageCache(cache: ImageCache) {
    try {
        localStorage.setItem(
            IMAGE_CACHE_KEY,
            JSON.stringify(cache),
        )
    } catch {
        // The drawer remains usable if browser storage is unavailable.
    }
}

export function CartDrawer({
    cart,
    onClose,
    onCartChange,
    images = {},
}: CartDrawerProps) {
    const { t } = useLanguage()

    const [savedImages, setSavedImages] = useState<ImageCache>({})
    const [imageLoading, setImageLoading] = useState(false)
    const [busyKey, setBusyKey] = useState("")

    const changing = useRef(false)
    const externalImages = useRef(images)

    // Keep the latest parent-provided images without restarting requests.
    externalImages.current = images

    const quantity = cart.lines.reduce(
        (sum, line) => sum + line.quantity,
        0,
    )

    const subtotal = cart.lines.reduce(
        (sum, line) =>
            sum + line.unit_price_piastres * line.quantity,
        0,
    )

    // Restore cached images and fetch any images that are missing.
    useEffect(() => {
        let active = true
        const controller = new AbortController()

        async function loadImages() {
            const cache = readImageCache()

            // Parent images are also saved, so they survive drawer reopening.
            const merged: ImageCache = {
                ...cache,
                ...externalImages.current,
            }

            for (const [key, image] of Object.entries(merged)) {
                if (!image?.src) {
                    delete merged[key]
                }
            }

            if (active) {
                setSavedImages(merged)
            }

            saveImageCache(merged)

            const missingLines = cart.lines.filter((line) => {
                const image = merged[lineKey(line)]
                return !image?.src
            })

            if (missingLines.length === 0) {
                if (active) setImageLoading(false)
                return
            }

            if (active) setImageLoading(true)

            await Promise.all(
                missingLines.map(async (line) => {
                    try {
                        const response = await fetchProducts(
                            {
                                q: line.product_name,
                                pharmacy_id: line.pharmacy_id,
                                limit: 10,
                            },
                            controller.signal,
                        )

                        const grouped = groupProducts(response.items)

                        const match = grouped.find((product) =>
                            product.offers.some(
                                (offer) =>
                                    offer.pharmacyId === line.pharmacy_id &&
                                    offer.productId === line.product_id,
                            ),
                        )

                        if (!match?.imageUrl) return

                        merged[lineKey(line)] = {
                            src: match.imageUrl,
                            category: match.category,
                            isMedicine: match.isMedicine,
                            isFridge: match.isFridge,
                        }
                    } catch {
                        // Preserve the saved image if the request fails.
                    }
                }),
            )

            if (active) {
                saveImageCache(merged)
                setSavedImages({ ...merged })
                setImageLoading(false)
            }
        }

        void loadImages()

        return () => {
            active = false
            controller.abort()
        }
    }, [cart.lines])

    async function update(
        line: CartLine,
        nextQuantity: number,
    ) {
        if (changing.current) return

        changing.current = true
        setBusyKey(lineKey(line))

        try {
            const updated = await setCartQuantity(
                cart,
                line.pharmacy_id,
                line.product_id,
                nextQuantity,
            )

            onCartChange(updated)

            window.dispatchEvent(
                new CustomEvent("pharmacy-cart-updated", {
                    detail: updated,
                }),
            )
        } catch (error) {
            console.error("Cart update failed:", error)
        } finally {
            changing.current = false
            setBusyKey("")
        }
    }

    return (
        <div className="fixed inset-0 z-[100]">
            <button
                type="button"
                aria-label={t("Close cart")}
                onClick={onClose}
                className="absolute inset-0 bg-slate-950/45 backdrop-blur-[2px]"
            />

            <aside
                role="dialog"
                aria-modal="true"
                aria-labelledby="cart-drawer-title"
                className="absolute inset-y-0 right-0 flex w-full max-w-[440px] flex-col bg-white shadow-2xl animate-in slide-in-from-right duration-300"
            >
                {/* Header */}
                <div className="flex items-center justify-between border-b border-gray-100 px-5 py-5 sm:px-6">
                    <div>
                        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
                            {t("Your shopping bag")}
                        </p>

                        <h2
                            id="cart-drawer-title"
                            className="mt-1 text-xl font-bold text-secondary"
                        >
                            {t("Your cart")}

                            <span className="ml-2 text-sm font-semibold text-gray-400">
                                ({t("{n} items", {
                                    n: quantity.toLocaleString("en-EG"),
                                })})
                            </span>
                        </h2>
                    </div>

                    <button
                        type="button"
                        onClick={onClose}
                        aria-label={t("Close cart")}
                        className="rounded-full border border-gray-200 p-2 text-gray-500 transition hover:bg-gray-50 hover:text-secondary"
                    >
                        <X className="h-5 w-5" />
                    </button>
                </div>

                {cart.lines.length === 0 ? (
                    <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
                        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-primary/10 text-primary">
                            <ShoppingBag className="h-9 w-9" />
                        </div>

                        <h3 className="mt-5 text-lg font-bold text-secondary">
                            {t("Your cart is empty")}
                        </h3>

                        <p className="mt-2 max-w-xs text-sm leading-6 text-gray-500">
                            {t("Explore trusted pharmacies and add your healthcare essentials.")}
                        </p>

                        <button
                            type="button"
                            onClick={onClose}
                            className="mt-6 rounded-xl bg-secondary px-6 py-3 text-sm font-bold text-white transition hover:bg-primary"
                        >
                            {t("Continue shopping")}
                        </button>
                    </div>
                ) : (
                    <>
                        {/* Cart products */}
                        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
                            {imageLoading && (
                                <div className="flex items-center gap-2 text-xs text-gray-400">
                                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                                    {t("Loading product images...")}
                                </div>
                            )}

                            {cart.lines.map((line) => {
                                const key = lineKey(line)
                                const image = savedImages[key]
                                const busy = busyKey === key

                                return (
                                    <article
                                        key={key}
                                        className="flex gap-3 border-b border-gray-100 pb-5"
                                    >
                                        <div className="h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-gray-100 bg-gray-50">
                                            <ProductImage
                                                src={image?.src}
                                                name={line.product_name}
                                                category={image?.category}
                                                isMedicine={image?.isMedicine}
                                                isFridge={image?.isFridge}
                                                className="h-full w-full"
                                            />
                                        </div>

                                        <div className="min-w-0 flex-1">
                                            <h3 className="line-clamp-2 text-sm font-bold leading-5 text-secondary">
                                                {line.product_name}
                                            </h3>

                                            <p className="mt-1 flex items-center gap-1 text-xs text-gray-500">
                                                <ShoppingBag className="h-3 w-3" />
                                                {line.pharmacy_name}
                                            </p>

                                            <p className="mt-2 text-sm font-bold text-secondary">
                                                {money.format(
                                                    line.unit_price_piastres / 100,
                                                )}
                                            </p>

                                            <div className="mt-3 flex items-center justify-between gap-2">
                                                <div className="inline-flex items-center rounded-lg border border-gray-200">
                                                    <button
                                                        type="button"
                                                        aria-label={t("Decrease {name}", {
                                                            name: line.product_name,
                                                        })}
                                                        disabled={busy || line.quantity <= 1}
                                                        onClick={() =>
                                                            void update(
                                                                line,
                                                                line.quantity - 1,
                                                            )
                                                        }
                                                        className="p-2 text-gray-600 hover:text-primary disabled:opacity-30"
                                                    >
                                                        <Minus className="h-3.5 w-3.5" />
                                                    </button>

                                                    <span
                                                        className="min-w-7 text-center text-xs font-bold"
                                                        aria-live="polite"
                                                    >
                                                        {line.quantity}
                                                    </span>

                                                    <button
                                                        type="button"
                                                        aria-label={t("Increase {name}", {
                                                            name: line.product_name,
                                                        })}
                                                        disabled={busy || line.quantity >= 99}
                                                        onClick={() =>
                                                            void update(
                                                                line,
                                                                line.quantity + 1,
                                                            )
                                                        }
                                                        className="p-2 text-gray-600 hover:text-primary disabled:opacity-30"
                                                    >
                                                        <Plus className="h-3.5 w-3.5" />
                                                    </button>
                                                </div>

                                                <button
                                                    type="button"
                                                    disabled={busy}
                                                    onClick={() =>
                                                        void update(line, 0)
                                                    }
                                                    className="inline-flex items-center gap-1 text-xs font-semibold text-red-500 hover:text-red-700 disabled:opacity-40"
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                    {t("Remove")}
                                                </button>
                                            </div>
                                        </div>
                                    </article>
                                )
                            })}
                        </div>

                        {/* Footer */}
                        <div className="border-t border-gray-100 bg-white px-5 pb-6 pt-5 sm:px-6">
                            <div className="mb-4 flex items-center justify-between text-sm">
                                <span className="text-gray-500">
                                    {t("Subtotal")}
                                </span>

                                <span className="text-xl font-extrabold text-secondary">
                                    {money.format(subtotal / 100)}
                                </span>
                            </div>

                            <p className="mb-4 text-[11px] leading-5 text-gray-400">
                                {t("Delivery charges, if applicable, are calculated during checkout.")}
                            </p>

                            <Link
                                href="/pharmacy/cart"
                                onClick={onClose}
                                className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-primary/15 transition hover:bg-secondary"
                            >
                                {t("View full cart")}
                                <ArrowRight className="h-4 w-4" />
                            </Link>

                            <button
                                type="button"
                                onClick={onClose}
                                className="mt-3 w-full rounded-xl border border-gray-200 px-5 py-3 text-sm font-semibold text-secondary transition hover:bg-gray-50"
                            >
                                {t("Continue shopping")}
                            </button>

                            <p className="mt-4 flex items-center justify-center gap-1.5 text-[10px] text-gray-400">
                                <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                                {t("Secure checkout through ShifAI")}
                            </p>
                        </div>
                    </>
                )}
            </aside>
        </div>
    )
}