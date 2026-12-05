
"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import {
    ArrowLeft,
    ArrowRight,
    Minus,
    Plus,
    ShoppingBag,
    ShoppingCart,
    Trash2,
    ShieldCheck,
    Store,
    RefreshCw,
} from "lucide-react"

import { PharmacyShell, Breadcrumbs } from "@/components/pharmacy/shell"
import { ProductImage } from "@/components/pharmacy/product-card"
import {
    getCart,
    setCartQuantity,
    type Cart,
    type CartLine,
} from "@/lib/pharmacy/cart"
import { fetchProducts } from "@/lib/pharmacy/api"
import { groupProducts } from "@/lib/pharmacy/marketplace"

const money = new Intl.NumberFormat("en-EG", {
    style: "currency",
    currency: "EGP",
})

const IMAGE_CACHE_KEY = "pharmacy-cart-product-images-v1"

type CartProductImage = {
    src?: string | null
    category?: string | null
    isMedicine?: boolean
    isFridge?: boolean
}

type ImageCache = Record<string, CartProductImage>

const keyOf = (line: CartLine) =>
    `${line.pharmacy_id}:${line.product_id}`

function readImageCache(): ImageCache {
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

function saveImageCache(images: ImageCache) {
    try {
        localStorage.setItem(IMAGE_CACHE_KEY, JSON.stringify(images))
    } catch {
        // Keep the cart usable if browser storage is unavailable or full.
    }
}

export default function CartPage() {
    const [cart, setCart] = useState<Cart | null>(null)
    const [images, setImages] = useState<ImageCache>({})
    const [loading, setLoading] = useState(true)
    const [imageLoading, setImageLoading] = useState(false)
    const [error, setError] = useState("")
    const [busyKey, setBusyKey] = useState("")

    const changing = useRef(false)

    const loadCart = useCallback(async () => {
        setLoading(true)
        setError("")

        try {
            const result = await getCart()

            setCart(result)

            window.dispatchEvent(
                new CustomEvent("pharmacy-cart-updated", {
                    detail: result,
                }),
            )
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Could not load your cart.",
            )
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        setImages(readImageCache())
        void loadCart()
    }, [loadCart])

    // Load saved images immediately, then refresh missing images from the marketplace.
    useEffect(() => {
        if (!cart?.lines.length) {
            setImageLoading(false)
            return
        }

        let active = true
        const controller = new AbortController()

        async function loadImages() {
            const cached = readImageCache()
            const nextImages: ImageCache = { ...cached }

            // Restore cached images before making any network requests.
            if (active) {
                setImages((previous) => ({
                    ...previous,
                    ...cached,
                }))
            }

            const missingLines = cart!.lines.filter((line) => {
                const cachedImage = cached[keyOf(line)]
                return !cachedImage?.src
            })

            if (missingLines.length === 0) {
                setImageLoading(false)
                return
            }

            setImageLoading(true)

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

                        nextImages[keyOf(line)] = {
                            src: match.imageUrl,
                            category: match.category,
                            isMedicine: match.isMedicine,
                            isFridge: match.isFridge,
                        }
                    } catch {
                        // Keep the existing cached image if the request fails.
                    }
                }),
            )

            if (active) {
                saveImageCache(nextImages)
                setImages((previous) => ({
                    ...previous,
                    ...nextImages,
                }))
                setImageLoading(false)
            }
        }

        void loadImages()

        return () => {
            active = false
            controller.abort()
        }
    }, [cart])

    async function update(line: CartLine, quantity: number) {
        if (!cart || changing.current) return

        changing.current = true
        setBusyKey(keyOf(line))
        setError("")

        try {
            const updated = await setCartQuantity(
                cart,
                line.pharmacy_id,
                line.product_id,
                quantity,
            )

            setCart(updated)

            window.dispatchEvent(
                new CustomEvent("pharmacy-cart-updated", {
                    detail: updated,
                }),
            )
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Could not update your cart.",
            )

            try {
                const latest = await getCart()
                setCart(latest)

                window.dispatchEvent(
                    new CustomEvent("pharmacy-cart-updated", {
                        detail: latest,
                    }),
                )
            } catch {
                setError(
                    "Could not refresh your cart. Please reload and try again.",
                )
            }
        } finally {
            changing.current = false
            setBusyKey("")
        }
    }

    const groups = useMemo(() => {
        const map = new Map<string, CartLine[]>()

        for (const line of cart?.lines ?? []) {
            const group = map.get(line.pharmacy_id) ?? []
            group.push(line)
            map.set(line.pharmacy_id, group)
        }

        return Array.from(map.entries())
    }, [cart])

    const totalItems =
        cart?.lines.reduce((sum, line) => sum + line.quantity, 0) ?? 0

    const subtotal =
        cart?.lines.reduce(
            (sum, line) =>
                sum + line.unit_price_piastres * line.quantity,
            0,
        ) ?? 0

    return (
        <PharmacyShell>
            <main className="container mx-auto max-w-7xl px-4 py-7 sm:py-10">
                <Breadcrumbs
                    items={[
                        { label: "Pharmacy", href: "/pharmacy" },
                        { label: "Your cart" },
                    ]}
                />

                <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
                    <div>
                        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-primary">
                            Your shopping bag
                        </p>

                        <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-secondary sm:text-4xl">
                            Your cart
                        </h1>

                        <p className="mt-2 text-sm text-gray-500">
                            Review your healthcare essentials before checkout.
                        </p>
                    </div>

                    <Link
                        href="/pharmacy"
                        className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-secondary transition hover:border-primary hover:text-primary"
                    >
                        <ArrowLeft className="h-4 w-4" />
                        Continue shopping
                    </Link>
                </div>

                {error && (
                    <div
                        role="alert"
                        className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700"
                    >
                        <span>{error}</span>

                        <button
                            type="button"
                            onClick={() => void loadCart()}
                            className="font-bold underline"
                        >
                            Try again
                        </button>
                    </div>
                )}

                {loading ? (
                    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
                        <div className="h-72 animate-pulse rounded-2xl bg-gray-200" />
                        <div className="h-64 animate-pulse rounded-2xl bg-gray-200" />
                    </div>
                ) : !cart || cart.lines.length === 0 ? (
                    <section className="rounded-3xl border border-gray-100 bg-white px-6 py-16 text-center shadow-sm">
                        <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-primary/10 text-primary">
                            <ShoppingBag className="h-11 w-11" />
                        </div>

                        <h2 className="mt-6 text-2xl font-bold text-secondary">
                            Your cart is waiting
                        </h2>

                        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-gray-500">
                            You haven't added any products yet. Explore trusted
                            pharmacies and find the healthcare products you need.
                        </p>

                        <Link
                            href="/pharmacy"
                            className="mt-7 inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-bold text-white transition hover:bg-secondary"
                        >
                            Explore products
                            <ArrowRight className="h-4 w-4" />
                        </Link>
                    </section>
                ) : (
                    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_350px]">
                        <div className="space-y-5">
                            <div className="flex items-center justify-between rounded-2xl border border-gray-100 bg-white px-5 py-4 shadow-sm">
                                <div className="flex items-center gap-3">
                                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                                        <ShoppingCart className="h-5 w-5" />
                                    </div>

                                    <div>
                                        <p className="text-sm font-bold text-secondary">
                                            {totalItems}{" "}
                                            {totalItems === 1 ? "item" : "items"} in your cart
                                        </p>

                                        <p className="text-xs text-gray-400">
                                            From {groups.length}{" "}
                                            {groups.length === 1
                                                ? "pharmacy"
                                                : "pharmacies"}
                                        </p>
                                    </div>
                                </div>

                                {imageLoading && (
                                    <span className="flex items-center gap-1.5 text-[11px] text-gray-400">
                                        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                                        Loading images
                                    </span>
                                )}
                            </div>

                            {groups.map(([pharmacyId, lines]) => {
                                const pharmacySubtotal = lines.reduce(
                                    (sum, line) =>
                                        sum +
                                        line.unit_price_piastres * line.quantity,
                                    0,
                                )

                                return (
                                    <section
                                        key={pharmacyId}
                                        className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm"
                                    >
                                        <div className="flex items-center justify-between gap-3 border-b border-gray-100 bg-gray-50/80 px-5 py-4">
                                            <div className="flex min-w-0 items-center gap-2.5">
                                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-primary shadow-sm">
                                                    <Store className="h-4 w-4" />
                                                </div>

                                                <div className="min-w-0">
                                                    <h2 className="truncate text-sm font-bold text-secondary">
                                                        {lines[0].pharmacy_name}
                                                    </h2>

                                                    <p className="text-[11px] text-gray-400">
                                                        {lines.length}{" "}
                                                        {lines.length === 1
                                                            ? "product"
                                                            : "products"}
                                                    </p>
                                                </div>
                                            </div>

                                            <span className="shrink-0 text-xs font-bold text-secondary">
                                                {money.format(pharmacySubtotal / 100)}
                                            </span>
                                        </div>

                                        <div className="divide-y divide-gray-100">
                                            {lines.map((line) => {
                                                const lineKey = keyOf(line)
                                                const busy = busyKey === lineKey
                                                const productImage = images[lineKey]
                                                const lineTotal =
                                                    line.unit_price_piastres *
                                                    line.quantity

                                                return (
                                                    <article
                                                        key={lineKey}
                                                        className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-5"
                                                    >
                                                        <div className="h-28 w-full shrink-0 overflow-hidden rounded-xl border border-gray-100 bg-gray-50 sm:w-28">
                                                            <ProductImage
                                                                src={productImage?.src}
                                                                name={line.product_name}
                                                                category={productImage?.category}
                                                                isMedicine={productImage?.isMedicine}
                                                                isFridge={productImage?.isFridge}
                                                                className="h-full w-full"
                                                            />
                                                        </div>

                                                        <div className="min-w-0 flex-1">
                                                            <h3 className="text-sm font-bold leading-5 text-secondary sm:text-base">
                                                                {line.product_name}
                                                            </h3>

                                                            <p className="mt-1 text-xs text-gray-500">
                                                                Sold by {line.pharmacy_name}
                                                            </p>

                                                            <p className="mt-2 text-xs text-gray-400">
                                                                {money.format(
                                                                    line.unit_price_piastres / 100,
                                                                )}{" "}
                                                                per pack
                                                            </p>

                                                            <div className="mt-3 flex flex-wrap items-center gap-3">
                                                                <div className="inline-flex items-center rounded-lg border border-gray-200">
                                                                    <button
                                                                        type="button"
                                                                        disabled={
                                                                            busy ||
                                                                            line.quantity <= 1
                                                                        }
                                                                        aria-label={`Decrease quantity for ${line.product_name}`}
                                                                        onClick={() =>
                                                                            void update(
                                                                                line,
                                                                                line.quantity - 1,
                                                                            )
                                                                        }
                                                                        className="p-2.5 text-gray-600 transition hover:text-primary disabled:opacity-30"
                                                                    >
                                                                        <Minus className="h-3.5 w-3.5" />
                                                                    </button>

                                                                    <span
                                                                        className="min-w-8 text-center text-sm font-bold"
                                                                        aria-live="polite"
                                                                    >
                                                                        {line.quantity}
                                                                    </span>

                                                                    <button
                                                                        type="button"
                                                                        disabled={
                                                                            busy ||
                                                                            line.quantity >= 99
                                                                        }
                                                                        aria-label={`Increase quantity for ${line.product_name}`}
                                                                        onClick={() =>
                                                                            void update(
                                                                                line,
                                                                                line.quantity + 1,
                                                                            )
                                                                        }
                                                                        className="p-2.5 text-gray-600 transition hover:text-primary disabled:opacity-30"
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
                                                                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-500 transition hover:text-red-700 disabled:opacity-40"
                                                                >
                                                                    <Trash2 className="h-3.5 w-3.5" />
                                                                    Remove
                                                                </button>
                                                            </div>
                                                        </div>

                                                        <div className="flex items-center justify-between border-t border-dashed border-gray-100 pt-3 sm:block sm:border-0 sm:pt-0 sm:text-right">
                                                            <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                                                                Item total
                                                            </p>

                                                            <p className="mt-1 text-base font-extrabold text-secondary">
                                                                {money.format(lineTotal / 100)}
                                                            </p>
                                                        </div>
                                                    </article>
                                                )
                                            })}
                                        </div>
                                    </section>
                                )
                            })}
                        </div>

                        <aside className="lg:sticky lg:top-28">
                            <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm sm:p-6">
                                <h2 className="text-lg font-extrabold text-secondary">
                                    Order summary
                                </h2>

                                <p className="mt-1 text-xs text-gray-400">
                                    Your current cart totals
                                </p>

                                <div className="mt-6 space-y-4 border-b border-gray-100 pb-5 text-sm">
                                    <div className="flex justify-between gap-3">
                                        <span className="text-gray-500">
                                            Products
                                        </span>
                                        <span className="font-semibold text-secondary">
                                            {cart.lines.length}
                                        </span>
                                    </div>

                                    <div className="flex justify-between gap-3">
                                        <span className="text-gray-500">
                                            Total quantity
                                        </span>
                                        <span className="font-semibold text-secondary">
                                            {totalItems}
                                        </span>
                                    </div>

                                    <div className="flex justify-between gap-3">
                                        <span className="text-gray-500">
                                            Pharmacies
                                        </span>
                                        <span className="font-semibold text-secondary">
                                            {groups.length}
                                        </span>
                                    </div>
                                </div>

                                <div className="flex items-center justify-between gap-3 py-5">
                                    <span className="text-sm font-semibold text-secondary">
                                        Subtotal
                                    </span>

                                    <span className="text-2xl font-extrabold tracking-tight text-secondary">
                                        {money.format(subtotal / 100)}
                                    </span>
                                </div>

                                <p className="mb-5 text-[11px] leading-5 text-gray-400">
                                    Delivery fees and any additional charges will
                                    be shown during checkout when available.
                                </p>

                                <Link
                                    href="/pharmacy/checkout"
                                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-primary/15 transition hover:bg-secondary"
                                >
                                    Continue to checkout
                                    <ArrowRight className="h-4 w-4" />
                                </Link>

                                <Link
                                    href="/pharmacy"
                                    className="mt-3 flex w-full items-center justify-center rounded-xl border border-gray-200 px-5 py-3 text-sm font-semibold text-secondary transition hover:bg-gray-50"
                                >
                                    Continue shopping
                                </Link>

                                <div className="mt-5 flex items-start gap-2 rounded-xl bg-primary/5 p-3">
                                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />

                                    <p className="text-[10px] leading-5 text-gray-500">
                                        Pharmacy prices and stock are subject to
                                        the latest reported inventory. Please
                                        review your order before confirming.
                                    </p>
                                </div>
                            </section>
                        </aside>
                    </div>
                )}
            </main>
        </PharmacyShell>
    )
}
