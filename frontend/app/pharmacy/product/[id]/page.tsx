"use client"

import { Suspense, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useParams, useSearchParams } from "next/navigation"
import {
    Clock3, Snowflake, Store, Tag, ShoppingCart,
    ShieldCheck, PackageCheck, Info,
} from "lucide-react"
import { PharmacyShell, Breadcrumbs } from "@/components/pharmacy/shell"
import { AvailabilityBadge, ProductImage } from "@/components/pharmacy/product-card"
import { ErrorState } from "@/components/pharmacy/states"
import { CartDrawer } from "@/components/pharmacy/cart-drawer"
import { fetchProduct, fetchProducts } from "@/lib/pharmacy/api"
import { useAsync } from "@/lib/pharmacy/hooks"
import {
    formatEGP, groupProducts, productKey, safeDecode,
    STATUS_STYLES, timeAgo,
} from "@/lib/pharmacy/marketplace"
import type { Availability, Offer } from "@/lib/pharmacy/types"
import { getCart, setCartQuantity, type Cart } from "@/lib/pharmacy/cart"
import { SaveProductButton } from "@/components/pharmacy/saved-products"

const STATUS_DETAIL: Record<Availability, string> = {
    in_stock: "Stock confirmed by the pharmacy.",
    out_of_stock: "The pharmacy reports this product as unavailable.",
    stale: "Inventory data is outdated — confirm with the pharmacy before visiting.",
    unknown: "The pharmacy has not confirmed availability.",
}

const STATUS_LABEL: Record<Availability, string> = {
    in_stock: "In stock — confirmed",
    out_of_stock: "Out of stock",
    stale: "Stock info outdated",
    unknown: "Not confirmed",
}

function Details() {
    const adding = useRef(false)
    const [cartBusy, setCartBusy] = useState(false)
    const [cartError, setCartError] = useState("")
    const [drawerCart, setDrawerCart] = useState<Cart | null>(null)
    const [drawerImages, setDrawerImages] = useState<Record<string, {
        src?: string | null
        category?: string | null
        isMedicine?: boolean
        isFridge?: boolean
    }>>({})

    const params = useParams<{ id: string }>()
    const id = safeDecode(String(params.id ?? ""))
    const pharmacyId = useSearchParams().get("pharmacy_id") ?? undefined

    const base = useAsync(
        (signal) => fetchProduct(id, pharmacyId, signal),
        `product-${id}-${pharmacyId ?? ""}`,
        /^\d+$/.test(id),
    )

    const related = useAsync(async (signal) => {
        const currentProduct = base.data!
        const key = productKey(currentProduct)
        const term =
            currentProduct.barcode?.trim() && key.startsWith("bc:")
                ? currentProduct.barcode.trim()
                : (currentProduct.name ?? "").trim()

        if (!term || term === "*") return []

        const response = await fetchProducts({ q: term, limit: 50 }, signal)
        return response.items.filter((item) => productKey(item) === key)
    }, `related-${base.data?.id}`, !!base.data)

    const product = useMemo(
        () => base.data
            ? groupProducts([base.data, ...(related.data ?? [])])[0]
            : null,
        [base.data, related.data],
    )

    const offers = useMemo(() => {
        if (!product) return []

        const rank = (offer: Offer) =>
            offer.availability === "in_stock"
                ? 0
                : offer.availability === "stale" || offer.availability === "unknown"
                    ? 1
                    : 2

        return [...product.offers].sort(
            (a, b) => rank(a) - rank(b) || (a.price ?? Infinity) - (b.price ?? Infinity),
        )
    }, [product])

    async function addOffer(offer: Offer) {
        if (adding.current) return

        if (
            !offer.pharmacyId ||
            !offer.productId ||
            !/^[0-9]{1,32}$/.test(offer.productId) ||
            offer.price == null ||
            offer.price <= 0
        ) {
            setCartError("This pharmacy offer cannot currently be added to your cart.")
            return
        }

        adding.current = true
        setCartBusy(true)
        setCartError("")

        try {
            const currentCart = await getCart()
            const existing = currentCart.lines.find(
                (line) =>
                    line.pharmacy_id === offer.pharmacyId &&
                    line.product_id === offer.productId,
            )

            if ((existing?.quantity ?? 0) >= 99) {
                setCartError("This product has reached the maximum cart quantity.")
                return
            }

            const updated = await setCartQuantity(
                currentCart,
                offer.pharmacyId,
                offer.productId,
                (existing?.quantity ?? 0) + 1,
            )

            setDrawerCart(updated)
            setDrawerImages({
                [`${offer.pharmacyId}:${offer.productId}`]: {
                    src: product?.imageUrl,
                    category: product?.category,
                    isMedicine: product?.isMedicine,
                    isFridge: product?.isFridge,
                },
            })

            window.dispatchEvent(
                new CustomEvent("pharmacy-cart-updated", { detail: updated }),
            )
        } catch (error) {
            setCartError(
                error instanceof Error ? error.message : "Could not add this offer to your cart.",
            )
        } finally {
            adding.current = false
            setCartBusy(false)
        }
    }

    if (!/^\d+$/.test(id)) {
        return (
            <div className="container py-10">
                <ErrorState message="This product ID is invalid." />
            </div>
        )
    }

    if (base.error) {
        return (
            <div className="container py-10">
                <ErrorState message={base.error} onRetry={() => window.location.reload()} />
            </div>
        )
    }

    if (base.loading || !product) {
        return (
            <div className="container grid gap-8 py-10 lg:grid-cols-[0.9fr_1.1fr]">
                <div className="aspect-square animate-pulse rounded-3xl bg-gray-200" />
                <div className="space-y-5">
                    <div className="h-4 w-32 animate-pulse rounded bg-gray-200" />
                    <div className="h-10 w-3/4 animate-pulse rounded bg-gray-200" />
                    <div className="h-32 animate-pulse rounded-2xl bg-gray-200" />
                    <div className="h-48 animate-pulse rounded-2xl bg-gray-200" />
                </div>
            </div>
        )
    }

    const best = product.bestOffer
    const bestPrice = formatEGP(best?.price)

    const rows: [string, string | null][] = [
        ["Category", product.category],
        ["Barcode", product.barcode],
        ["Product ID", String(base.data!.id)],
        ["Parts", base.data!.parts == null ? null : String(base.data!.parts)],
        ["Type", product.isMedicine ? "Medicine" : "Healthcare product"],
        [
            "Latest inventory sync",
            product.latestSync
                ? `${new Date(product.latestSync).toLocaleString()} (${timeAgo(product.latestSync)})`
                : null,
        ],
    ]

    return (
        <div className="container py-6 sm:py-9">
            <Breadcrumbs items={[
                { label: "Pharmacy", href: "/pharmacy" },
                ...(product.categoryKey
                    ? [{
                        label: product.category ?? "",
                        href: `/pharmacy/category/${encodeURIComponent(product.categoryKey)}`,
                    }]
                    : []),
                { label: product.name },
            ]} />

            <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-8">
                <div className="space-y-4 lg:sticky lg:top-28">
                    <div className="relative overflow-hidden rounded-3xl border border-gray-100 bg-white p-3 shadow-sm">
                        <div className="overflow-hidden rounded-2xl bg-gray-50">
                            <ProductImage
                                src={product.imageUrl}
                                name={product.name}
                                category={product.category}
                                isMedicine={product.isMedicine}
                                isFridge={product.isFridge}
                                className="aspect-square w-full"
                            />
                        </div>
                        <div className="absolute left-6 top-6 flex flex-wrap gap-2">
                            {product.isMedicine && (
                                <span className="rounded-full border border-white/80 bg-white/95 px-3 py-1.5 text-[11px] font-bold text-secondary shadow-sm">
                                    Medicine
                                </span>
                            )}
                            {product.isFridge && (
                                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/80 bg-white/95 px-3 py-1.5 text-[11px] font-bold text-sky-700 shadow-sm">
                                    <Snowflake className="h-3.5 w-3.5" />
                                    Keep refrigerated
                                </span>
                            )}
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <div className="rounded-2xl border border-gray-100 bg-white p-4">
                            <div className="flex items-center gap-2 text-primary">
                                <Store className="h-4 w-4" />
                                <span className="text-xs font-bold">Pharmacy offers</span>
                            </div>
                            <p className="mt-2 text-2xl font-extrabold text-secondary">{offers.length}</p>
                            <p className="mt-1 text-[11px] text-gray-400">Available comparisons</p>
                        </div>
                        <div className="rounded-2xl border border-gray-100 bg-white p-4">
                            <div className="flex items-center gap-2 text-primary">
                                <PackageCheck className="h-4 w-4" />
                                <span className="text-xs font-bold">Availability</span>
                            </div>
                            <div className="mt-3">
                                <AvailabilityBadge summary={product.availability} />
                            </div>
                        </div>
                    </div>
                </div>

                <div className="space-y-5">
                    <section className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm sm:p-7">
                        <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-primary">
                            {product.category ?? "Healthcare essentials"}
                        </p>
                        <h1 className="mt-2 text-2xl font-extrabold leading-tight tracking-tight text-secondary sm:text-4xl">
                            {product.name}
                        </h1>

                        {product.description && (
                            <p className="mt-4 text-sm leading-7 text-gray-500">
                                {product.description}
                            </p>
                        )}

                        <div className="mt-6 rounded-2xl bg-[#F5F8F7] p-5 sm:p-6">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-gray-400">
                                    {product.offerCount > 1 ? "Best available price" : "Current price"}
                                </p>
                                {product.offerCount > 1 && (
                                    <span className="rounded-full bg-emerald-50 px-3 py-1 text-[10px] font-bold text-emerald-700">
                                        Compare {product.offerCount} offers
                                    </span>
                                )}
                            </div>

                            {bestPrice ? (
                                <div className="mt-2 flex flex-wrap items-baseline gap-3">
                                    <span className="text-3xl font-extrabold tracking-tight text-secondary sm:text-4xl">
                                        {bestPrice} EGP
                                    </span>
                                    {formatEGP(best?.oldPrice) && (
                                        <span className="text-sm text-gray-400 line-through">
                                            {formatEGP(best?.oldPrice)} EGP
                                        </span>
                                    )}
                                    {best?.discountPercent ? (
                                        <span className="rounded-full bg-primary px-2.5 py-1 text-[10px] font-bold text-white">
                                            {Math.round(best.discountPercent)}% OFF
                                        </span>
                                    ) : null}
                                </div>
                            ) : (
                                <p className="mt-2 text-lg font-bold text-gray-400">Price unavailable</p>
                            )}

                            {best && (
                                <p className="mt-2 text-xs text-gray-500">
                                    Best offer from <span className="font-bold text-secondary">{best.pharmacyName}</span>
                                </p>
                            )}

                            <div className="mt-4">
                                <AvailabilityBadge summary={product.availability} />
                            </div>

                            {best && best.availability !== "out_of_stock" && best.price != null && (
                                <button
                                    type="button"
                                    disabled={cartBusy || !best.pharmacyId || !best.productId}
                                    onClick={() => void addOffer(best)}
                                    className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-primary/15 transition hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    <ShoppingCart className="h-4 w-4" />
                                    {cartBusy ? "Adding to cart…" : "Add best offer to cart"}
                                </button>
                            )}

                            <SaveProductButton product={{
                                id, name: product.name, category: product.category, imageUrl: product.imageUrl,
                                isMedicine: product.isMedicine, isFridge: product.isFridge,
                            }} />

                            {cartError && (
                                <p role="alert" className="mt-3 text-xs font-medium text-red-600">
                                    {cartError}
                                </p>
                            )}
                        </div>
                    </section>

                    <section className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm sm:p-7" aria-labelledby="offers">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-primary">
                                    Marketplace comparison
                                </p>
                                <h2 id="offers" className="mt-1 text-xl font-extrabold text-secondary">
                                    Compare pharmacies
                                    <span className="ml-2 text-sm font-semibold text-gray-400">({offers.length})</span>
                                </h2>
                            </div>
                            {related.loading && (
                                <span className="flex items-center gap-1.5 text-xs text-gray-400">
                                    <Clock3 className="h-3.5 w-3.5 animate-pulse" />
                                    Checking other pharmacies…
                                </span>
                            )}
                        </div>

                        {related.error && (
                            <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
                                Other pharmacies could not be checked right now; showing the available offer data.
                            </p>
                        )}

                        {offers.length === 0 ? (
                            <div className="mt-5 rounded-2xl bg-gray-50 p-6 text-center">
                                <Store className="mx-auto h-7 w-7 text-gray-300" />
                                <p className="mt-2 text-sm font-semibold text-secondary">No pharmacy offers found</p>
                                <p className="mt-1 text-xs text-gray-400">Please check again later.</p>
                            </div>
                        ) : (
                            <ul className="mt-5 space-y-3">
                                {offers.map((offer) => {
                                    const cheapest =
                                        offers.length > 1 &&
                                        offer.price != null &&
                                        offer === best
                                    const status = STATUS_STYLES[offer.availability]
                                    const canAdd =
                                        !!offer.pharmacyId &&
                                        /^[0-9]{1,32}$/.test(offer.productId) &&
                                        offer.price != null &&
                                        offer.price > 0 &&
                                        offer.availability !== "out_of_stock"

                                    return (
                                        <li
                                            key={`${offer.pharmacyId}-${offer.productId}`}
                                            className="rounded-2xl border border-gray-100 p-4 transition hover:border-primary/30 hover:shadow-sm sm:p-5"
                                        >
                                            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                                                <div className="min-w-0 flex-1">
                                                    <Link
                                                        href={offer.pharmacyId
                                                            ? `/pharmacy/store/${encodeURIComponent(offer.pharmacyId)}`
                                                            : "/pharmacy"}
                                                        className="inline-flex items-center gap-2 text-sm font-bold text-secondary transition hover:text-primary"
                                                    >
                                                        <Store className="h-4 w-4 text-primary" />
                                                        <span className="truncate">{offer.pharmacyName}</span>
                                                    </Link>
                                                    <p className={`mt-2 text-xs font-bold ${status.text}`}>
                                                        {STATUS_LABEL[offer.availability]}
                                                        {offer.availability === "in_stock" && offer.availablePacks != null
                                                            ? ` · ${offer.availablePacks} packs`
                                                            : ""}
                                                    </p>
                                                    <p className="mt-1 text-[11px] leading-5 text-gray-400">
                                                        {STATUS_DETAIL[offer.availability]}
                                                        {offer.lastSyncedAt
                                                            ? ` Last synced ${timeAgo(offer.lastSyncedAt)}.`
                                                            : " No sync time reported."}
                                                    </p>
                                                </div>

                                                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-dashed border-gray-100 pt-3 sm:block sm:border-0 sm:pt-0 sm:text-right">
                                                    <div>
                                                        {cheapest && (
                                                            <span className="mb-1 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-700">
                                                                <Tag className="h-3 w-3" /> Best price
                                                            </span>
                                                        )}
                                                        <p className="text-lg font-extrabold text-secondary">
                                                            {formatEGP(offer.price)
                                                                ? `${formatEGP(offer.price)} EGP`
                                                                : <span className="text-sm text-gray-400">Price unavailable</span>}
                                                        </p>
                                                        {formatEGP(offer.oldPrice) && (
                                                            <p className="text-[11px] text-gray-400 line-through">
                                                                {formatEGP(offer.oldPrice)} EGP
                                                            </p>
                                                        )}
                                                    </div>
                                                    <button
                                                        type="button"
                                                        disabled={cartBusy || !canAdd}
                                                        onClick={() => void addOffer(offer)}
                                                        className="inline-flex items-center justify-center gap-2 rounded-lg bg-secondary px-4 py-2.5 text-xs font-bold text-white transition hover:bg-primary disabled:cursor-not-allowed disabled:bg-gray-300"
                                                    >
                                                        <ShoppingCart className="h-3.5 w-3.5" />
                                                        Add to cart
                                                    </button>
                                                </div>
                                            </div>
                                        </li>
                                    )
                                })}
                            </ul>
                        )}

                        <div className="mt-4 flex items-start gap-2 rounded-xl bg-blue-50/70 p-3">
                            <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                            <p className="text-[11px] leading-5 text-blue-800">
                                Prices and stock reflect the latest reported pharmacy synchronisation. Confirm availability before visiting.
                            </p>
                        </div>
                    </section>

                    <section className="rounded-3xl border border-gray-100 bg-white p-5 shadow-sm sm:p-7">
                        <div className="flex items-center gap-2">
                            <ShieldCheck className="h-5 w-5 text-primary" />
                            <h2 className="text-lg font-extrabold text-secondary">Product information</h2>
                        </div>
                        <dl className="mt-4 divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-100">
                            {rows.map(([label, value]) => (
                                <div key={label} className="flex flex-wrap justify-between gap-3 px-4 py-3.5 text-xs">
                                    <dt className="text-gray-400">{label}</dt>
                                    <dd className="max-w-[65%] break-words text-right font-semibold text-secondary">
                                        {value || "Not provided by catalogue"}
                                    </dd>
                                </div>
                            ))}
                        </dl>
                        <p className="mt-4 text-[11px] leading-5 text-gray-400">
                            Product information is provided by the catalogue and participating pharmacies. It is not a substitute for professional medical advice.
                        </p>
                    </section>
                </div>
            </div>

            {drawerCart && (
                <CartDrawer
                    cart={drawerCart}
                    onClose={() => setDrawerCart(null)}
                    onCartChange={setDrawerCart}
                    images={drawerImages}
                />
            )}
        </div>
    )
}

export default function ProductDetailsPage() {
    return (
        <PharmacyShell>
            <Suspense
                fallback={
                    <div className="container py-10">
                        <div className="h-64 animate-pulse rounded-2xl bg-gray-200" />
                    </div>
                }
            >
                <Details />
            </Suspense>
        </PharmacyShell>
    )
}