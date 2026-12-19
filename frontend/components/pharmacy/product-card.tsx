
"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import {
    ArrowRight,
    GripVertical,
    Package,
    Pill,
    Snowflake,
    ShoppingCart,
} from "lucide-react"

import {
    productHref,
    savingsPct,
    STATUS_STYLES,
} from "@/lib/pharmacy/marketplace"

import type {
    AvailabilitySummary,
    MarketProduct,
    Offer,
} from "@/lib/pharmacy/types"

import { EmptyState } from "./states"
import {
    getCart,
    setCartQuantity,
    type Cart,
} from "@/lib/pharmacy/cart"

import { CartDrawer } from "./cart-drawer"
import { useCartDrop } from "./floating-cart"
import { useLanguage } from "@/lib/i18n"

const hue = (s: string) =>
    Array.from(s).reduce(
        (h, c) => (h * 31 + c.charCodeAt(0)) % 360,
        7
    )

const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩"

/* Detect Arabic using the actual translated language state */
const detectArabic = (t: (value: string) => string) =>
    t("Pharmacy") === "الصيدلية"

/* Convert Western digits to Arabic-Indic digits */
const localizeDigits = (value: string, isArabic: boolean) =>
    isArabic
        ? value.replace(/[0-9]/g, (digit) => ARABIC_DIGITS[Number(digit)])
        : value

/* Localized number formatting */
const formatNumber = (
    value: number | string | null | undefined,
    isArabic: boolean
) => {
    if (value == null || value === "") return ""

    const number = Number(value)

    if (!Number.isFinite(number)) return String(value)

    const formatted = new Intl.NumberFormat(
        isArabic ? "ar-EG" : "en-EG",
        {
            maximumFractionDigits: 2,
        }
    ).format(number)

    return localizeDigits(formatted, isArabic)
}

/* Localized price formatting */
const formatPrice = (
    value: number | string | null | undefined,
    isArabic: boolean
) => {
    if (value == null || value === "") return ""

    const number = Number(value)

    if (!Number.isFinite(number)) return ""

    const formatted = new Intl.NumberFormat(
        isArabic ? "ar-EG" : "en-EG",
        {
            minimumFractionDigits: 0,
            maximumFractionDigits: 2,
        }
    ).format(number)

    return `${localizeDigits(formatted, isArabic)} ${isArabic ? "ج.م." : "EGP"}`
}

/* Product image */
export function ProductImage({
    src,
    name,
    category,
    isMedicine,
    isFridge,
    className = "",
}: {
    src?: string | null
    name: string
    category?: string | null
    isMedicine?: boolean
    isFridge?: boolean
    className?: string
}) {
    const [failed, setFailed] = useState(false)

    useEffect(() => {
        setFailed(false)
    }, [src])

    if (src && !failed) {
        // eslint-disable-next-line @next/next/no-img-element
        return (
            <img
                src={src}
                alt={name}
                loading="lazy"
                onError={() => setFailed(true)}
                className={`bg-white object-contain ${className}`}
            />
        )
    }

    const h = hue(category || name)

    const Icon = isFridge
        ? Snowflake
        : isMedicine
            ? Pill
            : Package

    return (
        <div
            role="img"
            aria-label={name}
            className={`flex items-center justify-center ${className}`}
            style={{
                background: `linear-gradient(135deg, hsl(${h} 70% 96%), hsl(${h} 55% 88%))`,
            }}
        >
            <Icon
                className="h-1/3 w-1/3 opacity-60"
                style={{ color: `hsl(${h} 45% 36%)` }}
            />
        </div>
    )
}

/* Availability badge */
export function AvailabilityBadge({
    summary,
    className = "",
}: {
    summary: AvailabilitySummary
    className?: string
}) {
    const { t } = useLanguage()
    const s = STATUS_STYLES[summary.status]

    return (
        <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${s.bg} ${s.text} ${className}`}
        >
            <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
            {t(summary.label)}
        </span>
    )
}

/* Product card */
export function ProductCard({
    product,
    pharmacyId,
}: {
    product: MarketProduct
    pharmacyId?: string
}) {
    const { t } = useLanguage()
    const isArabic = detectArabic(t)

    const best = product.bestOffer

    const price = formatPrice(best?.price, isArabic)
    const oldPrice = formatPrice(best?.oldPrice, isArabic)

    const multi = product.offerCount > 1

    const saving =
        product.maxPrice != null && product.minPrice != null
            ? product.maxPrice - product.minPrice
            : 0

    const [cart, setCart] = useState<Cart | null>(null)
    const [drawerOpen, setDrawerOpen] = useState(false)
    const [adding, setAdding] = useState(false)
    const [message, setMessage] = useState("")

    const addingRef = useRef(false)
    const cartDrop = useCartDrop()
    const imageDragStart = useRef<{ x: number; y: number } | null>(null)
    const suppressImageClick = useRef(false)
    const canAdd = Boolean(
        best?.pharmacyId && best.productId && best.price != null &&
        best.price > 0 && best.availability !== "out_of_stock" && !adding
    )

    async function addToCart(offer: Offer, openDrawer = true): Promise<boolean> {
        if (
            addingRef.current ||
            !offer.pharmacyId ||
            !offer.productId ||
            offer.price == null ||
            offer.price <= 0 ||
            offer.availability === "out_of_stock"
        ) return false

        addingRef.current = true
        setAdding(true)
        setMessage("")

        try {
            const current = await getCart()

            const existing = current.lines.find(
                (line) =>
                    line.pharmacy_id === offer.pharmacyId &&
                    line.product_id === offer.productId
            )

            if ((existing?.quantity ?? 0) >= 99) {
                setMessage(t("Maximum quantity reached."))
                return false
            }

            const updated = await setCartQuantity(
                current,
                offer.pharmacyId,
                offer.productId,
                (existing?.quantity ?? 0) + 1
            )

            setCart(updated)

            window.dispatchEvent(
                new CustomEvent("pharmacy-cart-updated", {
                    detail: updated,
                })
            )

            window.dispatchEvent(new Event("pharmacy-item-added"))
            if (openDrawer) setDrawerOpen(true)
            return true
        } catch (error) {
            setMessage(
                error instanceof Error
                    ? t(error.message)
                    : t("Could not add this product.")
            )
            return false
        } finally {
            addingRef.current = false
            setAdding(false)
        }
    }

    return (
        <>
            <article className="group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-gray-100 bg-white transition-all duration-300 hover:-translate-y-1 hover:border-gray-200 hover:shadow-xl">
                <Link
                    href={productHref(product, pharmacyId)}
                    draggable={false}
                    onDragStart={(event) => event.preventDefault()}
                    onPointerDown={(event) => {
                        suppressImageClick.current = false
                        if (event.pointerType !== "mouse" || event.ctrlKey || event.metaKey ||
                            event.shiftKey || event.altKey || !cartDrop || !best || !canAdd) return
                        if (cartDrop.start(event, product.name, () => addToCart(best, false))) {
                            imageDragStart.current = { x: event.clientX, y: event.clientY }
                        }
                    }}
                    onPointerMove={(event) => cartDrop?.move(event)}
                    onPointerUp={(event) => {
                        const start = imageDragStart.current
                        if (!start) return
                        imageDragStart.current = null
                        suppressImageClick.current = Math.hypot(event.clientX - start.x, event.clientY - start.y) >= 6
                        void cartDrop?.end(event)
                    }}
                    onPointerCancel={(event) => {
                        imageDragStart.current = null
                        cartDrop?.cancel(event)
                    }}
                    onLostPointerCapture={(event) => {
                        imageDragStart.current = null
                        cartDrop?.cancel(event)
                    }}
                    onClick={(event) => {
                        if (event.detail > 0 && suppressImageClick.current) event.preventDefault()
                        suppressImageClick.current = false
                    }}
                    className={`relative block aspect-[4/3] overflow-hidden focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${cartDrop && canAdd ? "select-none cursor-grab active:cursor-grabbing" : ""}`}
                >
                    <ProductImage
                        src={product.imageUrl}
                        name={product.name}
                        category={product.category}
                        isMedicine={product.isMedicine}
                        isFridge={product.isFridge}
                        className="h-full w-full transition-transform duration-500 group-hover:scale-105"
                    />

                    {/* Discount */}
                    {best?.discountPercent ? (
                        <span className="absolute left-3 top-3 rounded-full bg-primary px-2.5 py-1 text-[10px] font-bold text-white shadow">
                            {formatNumber(
                                Math.round(best.discountPercent),
                                isArabic
                            )}% {t("OFF")}
                        </span>
                    ) : null}

                    {/* Refrigerated product */}
                    {product.isFridge && (
                        <span className="absolute right-3 top-3 rounded-full bg-sky-50 px-2 py-1 text-[10px] font-semibold text-sky-700">
                            {t("Keep chilled")}
                        </span>
                    )}
                </Link>

                <div className="flex flex-1 flex-col p-4">
                    {/* Category */}
                    <p className="truncate text-[10px] font-bold uppercase tracking-[0.14em] text-primary">
                        {t(product.category ?? "Healthcare")}
                    </p>

                    {/* Product name */}
                    <Link
                        href={productHref(product, pharmacyId)}
                        className="mt-1.5 line-clamp-2 min-h-10 text-sm font-bold leading-5 text-secondary transition-colors hover:text-primary"
                    >
                        {product.name}
                    </Link>

                    {/* Pharmacy availability */}
                    <p className="mt-2 text-[11px] text-gray-500">
                        {multi
                            ? t("Available at {n} pharmacies", {
                                n: formatNumber(
                                    product.offerCount,
                                    isArabic
                                ),
                            })
                            : best?.pharmacyName ??
                            t("Pharmacy not specified")}
                    </p>

                    {/* Availability status */}
                    <div className="mt-2">
                        <AvailabilityBadge
                            summary={product.availability}
                        />
                    </div>

                    {/* Price and actions */}
                    <div className="mt-auto pt-4">
                        {price ? (
                            <>
                                {multi && (
                                    <p className="text-[10px] font-medium uppercase tracking-wide text-gray-400">
                                        {t("Best available price")}
                                    </p>
                                )}

                                <div className="flex flex-wrap items-baseline gap-x-2">
                                    <span
                                        className="text-lg font-bold tracking-tight text-secondary"
                                        dir="auto"
                                    >
                                        {price}
                                    </span>

                                    {oldPrice && (
                                        <span
                                            className="text-[11px] text-gray-400 line-through"
                                            dir="auto"
                                        >
                                            {oldPrice}
                                        </span>
                                    )}
                                </div>

                                {/* Savings */}
                                {multi &&
                                    saving > 0 &&
                                    savingsPct(product) >= 1 && (
                                        <p className="mt-1 text-[11px] font-semibold text-emerald-600">
                                            {t("Compare and save up to {amount}", {
                                                amount: formatPrice(
                                                    saving,
                                                    isArabic
                                                ),
                                            })}
                                        </p>
                                    )}
                            </>
                        ) : (
                            <p className="text-sm font-semibold text-gray-400">
                                {t("Price unavailable")}
                            </p>
                        )}

                        {/* Buttons */}
                        <div className="mt-3 flex flex-wrap gap-2">
                            <button
                                type="button"
                                disabled={!canAdd}
                                onClick={() =>
                                    best && void addToCart(best)
                                }
                                className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-primary px-2 text-xs font-bold text-white transition hover:bg-secondary disabled:cursor-not-allowed disabled:bg-gray-300"
                            >
                                <ShoppingCart className="h-3.5 w-3.5" />

                                {adding
                                    ? t("Adding…")
                                    : t("Add to cart")}
                            </button>

                            {cartDrop && best && canAdd && (
                                <span
                                    title={t("Drag to cart")}
                                    aria-hidden="true"
                                    onPointerDown={(event) => cartDrop.start(event, product.name, () => addToCart(best, false))}
                                    onPointerMove={cartDrop.move}
                                    onPointerUp={(event) => void cartDrop.end(event)}
                                    onPointerCancel={cartDrop.cancel}
                                    onLostPointerCapture={cartDrop.cancel}
                                    className="inline-flex h-10 touch-none cursor-grab select-none items-center rounded-lg border border-gray-200 px-2 hover:border-primary active:cursor-grabbing"
                                >
                                    <GripVertical className="h-4 w-4" />
                                </span>
                            )}

                            <Link
                                href={productHref(product, pharmacyId)}
                                aria-label={t("View {name} details", {
                                    name: product.name,
                                })}
                                className="flex h-10 items-center justify-center rounded-lg border border-gray-200 px-3 text-secondary transition hover:border-primary hover:text-primary"
                            >
                                <ArrowRight
                                    className={`h-4 w-4 ${isArabic ? "rotate-180" : ""}`}
                                />
                            </Link>
                        </div>

                        {/* Error message */}
                        {message && (
                            <p
                                role="status"
                                className="mt-2 text-[11px] text-red-600"
                            >
                                {message}
                            </p>
                        )}
                    </div>
                </div>
            </article>

            {/* Cart drawer */}
            {drawerOpen && cart && (
                <CartDrawer
                    cart={cart}
                    onClose={() => setDrawerOpen(false)}
                    onCartChange={setCart}
                    images={{
                        [`${best?.pharmacyId}:${best?.productId}`]: {
                            src: product.imageUrl,
                            category: product.category,
                            isMedicine: product.isMedicine,
                            isFridge: product.isFridge,
                        },
                    }}
                />
            )}
        </>
    )
}

/* Product card skeleton */
export function ProductCardSkeleton() {
    return (
        <div className="animate-pulse overflow-hidden rounded-2xl border border-gray-100 bg-white">
            <div className="aspect-[4/3] bg-gray-100" />

            <div className="space-y-3 p-4">
                <div className="h-2 w-1/3 rounded bg-gray-100" />
                <div className="h-4 w-4/5 rounded bg-gray-100" />
                <div className="h-3 w-1/2 rounded bg-gray-100" />
                <div className="h-5 w-1/3 rounded bg-gray-100" />
                <div className="h-10 rounded bg-gray-100" />
            </div>
        </div>
    )
}

const GRID =
    "grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 lg:grid-cols-4"

/* Product grid */
export function ProductGrid({
    products,
    pharmacyId,
}: {
    products: MarketProduct[]
    pharmacyId?: string
}) {
    return (
        <div className={GRID}>
            {products.map((p) => (
                <ProductCard
                    key={p.key}
                    product={p}
                    pharmacyId={pharmacyId}
                />
            ))}
        </div>
    )
}

/* Product grid skeleton */
export function ProductGridSkeleton({
    count = 8,
}: {
    count?: number
}) {
    return (
        <div className={GRID}>
            {Array.from({ length: count }, (_, i) => (
                <ProductCardSkeleton key={i} />
            ))}
        </div>
    )
}

/* Product shelf */
export function Shelf({
    id,
    eyebrow,
    title,
    subtitle,
    href,
    hrefLabel = "See all",
    products,
    loading,
    limit = 4,
    pharmacyId,
    emptyMessage,
}: {
    id?: string
    eyebrow?: string
    title: string
    subtitle?: string
    href?: string
    hrefLabel?: string
    products: MarketProduct[]
    loading?: boolean
    limit?: number
    pharmacyId?: string
    emptyMessage?: string
}) {
    const { t } = useLanguage()
    const isArabic = detectArabic(t)

    if (!loading && products.length === 0 && !emptyMessage) {
        return null
    }

    return (
        <section
            id={id}
            className="scroll-mt-24 py-8 sm:py-10"
        >
            <div className="mb-5 flex items-end justify-between gap-4">
                <div>
                    {eyebrow && (
                        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-primary">
                            {t(eyebrow)}
                        </p>
                    )}

                    <h2 className="mt-1 text-xl font-bold tracking-tight text-secondary sm:text-2xl">
                        {t(title)}
                    </h2>

                    {subtitle && (
                        <p className="mt-1 text-sm text-gray-500">
                            {t(subtitle)}
                        </p>
                    )}
                </div>

                {href && (
                    <Link
                        href={href}
                        className="flex shrink-0 items-center gap-1 text-sm font-semibold text-primary hover:underline"
                    >
                        {t(hrefLabel)}

                        <ArrowRight
                            className={`h-4 w-4 ${isArabic ? "rotate-180" : ""}`}
                        />
                    </Link>
                )}
            </div>

            {loading ? (
                <ProductGridSkeleton count={limit} />
            ) : products.length ? (
                <ProductGrid
                    products={products.slice(0, limit)}
                    pharmacyId={pharmacyId}
                />
            ) : (
                <EmptyState
                    title={t(emptyMessage ?? "Nothing to show")}
                />
            )}
        </section>
    )
}
