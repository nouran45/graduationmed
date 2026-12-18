"use client"

import {
    Suspense,
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react"

import { useSearchParams } from "next/navigation"
import Link from "next/link"

import {
    ArrowLeft,
    ArrowUpDown,
    Loader2,
    Search,
    SlidersHorizontal,
    X,
    PackageSearch,
    Sparkles,
    Lightbulb,
} from "lucide-react"

import { useLanguage } from "@/lib/i18n"
import { fetchProducts } from "@/lib/pharmacy/api"
import { smartSearch, type Fetcher } from "@/lib/pharmacy/smart-search"
import type { ApiProduct } from "@/lib/pharmacy/types"

import { ProductCard } from "@/components/pharmacy/search-product-card"
import type { PharmacyApiProduct } from "@/components/pharmacy/search-product-card"
import { SearchBox } from "@/components/pharmacy/search-box"

const PAGE_SIZE = 24

type ProductFilter = "all" | "offers"
type SortOption = "relevance" | "price_low" | "price_high"

/* =====================================================
   HELPERS
===================================================== */

function toNumber(value: number | string | null | undefined): number | null {
    if (value === null || value === undefined || value === "") return null

    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : null
}

function extractImageUrl(value: unknown): string | null {
    if (typeof value === "string") {
        const image = value.trim()
        return image.length > 0 ? image : null
    }

    if (value && typeof value === "object" && !Array.isArray(value)) {
        const record = value as Record<string, unknown>

        for (const key of ["url", "image_url", "src", "path", "secure_url", "original_url"]) {
            const candidate = record[key]
            if (typeof candidate === "string" && candidate.trim()) return candidate.trim()
        }
    }

    return null
}

function getProductImage(product: ApiProduct): string | null {
    const raw = product as unknown as Record<string, unknown>

    const candidates = [
        raw.image_url, raw.imageUrl, raw.image, raw.thumbnail, raw.thumbnail_url,
        raw.thumbnailUrl, raw.product_image, raw.product_image_url, raw.main_image,
        raw.photo, raw.picture,
    ]

    for (const candidate of candidates) {
        const imageUrl = extractImageUrl(candidate)
        if (imageUrl) return imageUrl
    }

    if (Array.isArray(raw.images)) {
        for (const image of raw.images) {
            const imageUrl = extractImageUrl(image)
            if (imageUrl) return imageUrl
        }
    }

    return null
}

/** Converts the API product into the shape ProductCard needs. */
function toProductCardProduct(product: ApiProduct): PharmacyApiProduct {
    const categoryName =
        typeof product.category === "string"
            ? product.category
            : product.category?.name || product.category?.name_ar || null

    const availability = ["in_stock", "out_of_stock", "unknown", "stale"].includes(product.availability ?? "")
        ? (product.availability as PharmacyApiProduct["availability"])
        : "unknown"

    const image = getProductImage(product)

    return {
        id: String(product.id),
        pharmacy_id: String(product.pharmacy_id ?? ""),
        pharmacy_name: product.pharmacy_name ?? product.pharmacy_name_ar ?? null,
        // Empty names are translated to "Unnamed product" inside the card
        name: product.name || "",
        name_ar: product.name_ar ?? null,
        description: product.description ?? null,
        barcode: product.barcode ?? null,
        price: toNumber(product.price),
        old_price: toNumber(product.old_price),
        discount_percent: toNumber(product.discount_percent),
        category: categoryName,
        availability,
        last_synced_at: product.last_synced_at ?? null,
        quantity_packs: toNumber(product.quantity_packs),
        available_packs: toNumber(product.available_packs),
        parts: product.parts === null || product.parts === undefined ? null : String(product.parts),
        is_medicine: product.is_medicine ?? false,
        is_fridge: product.is_fridge ?? false,
        image_url: image,
        image,
        thumbnail: image,
    }
}

const productKey = (product: ApiProduct) => `${product.pharmacy_id ?? ""}-${product.id}`

/* =====================================================
   SEARCH RESULTS PAGE
===================================================== */

function SearchResultsContent() {
    const { t, language } = useLanguage()
    const isArabic = language === "ar"

    const searchParams = useSearchParams()
    const query = searchParams.get("q")?.trim() ?? ""
    const pharmacyId = searchParams.get("pharmacy_id") ?? undefined

    const [products, setProducts] = useState<ApiProduct[]>([])
    const [total, setTotal] = useState(0)
    const [loading, setLoading] = useState(true)
    const [loadingMore, setLoadingMore] = useState(false)
    const [error, setError] = useState("")

    // "fuzzy" = nothing matched exactly, so we show the closest products instead
    const [mode, setMode] = useState<"exact" | "fuzzy">("exact")
    const [suggestion, setSuggestion] = useState<string | undefined>()

    const [filter, setFilter] = useState<ProductFilter>("all")
    const [sort, setSort] = useState<SortOption>("relevance")

    const [nextOffset, setNextOffset] = useState(PAGE_SIZE)
    const [hasMore, setHasMore] = useState(false)

    const requestRef = useRef<AbortController | null>(null)
    const moreRequestRef = useRef<AbortController | null>(null)

    const fetcher = useMemo<Fetcher<ApiProduct>>(
        () => async (q, options, signal) => {
            const response = await fetchProducts(
                { q, pharmacy_id: pharmacyId, limit: options.limit, offset: options.offset },
                signal
            )

            return { items: response.items ?? [], total: response.total, done: response.done }
        },
        [pharmacyId]
    )

    /* ---------- First page ---------- */

    const loadProducts = useCallback(async () => {
        requestRef.current?.abort()
        moreRequestRef.current?.abort()

        const controller = new AbortController()
        requestRef.current = controller

        setProducts([])
        setTotal(0)
        setNextOffset(0)
        setHasMore(false)
        setError("")
        setLoadingMore(false)
        setMode("exact")
        setSuggestion(undefined)

        if (!query) {
            setLoading(false)
            return
        }

        setLoading(true)

        try {
            const result = await smartSearch(fetcher, query, {
                limit: PAGE_SIZE,
                signal: controller.signal,
            })

            if (controller.signal.aborted) return

            setProducts(result.items)
            setTotal(result.total)
            setNextOffset(result.items.length)
            setHasMore(result.mode === "exact" && !result.done)
            setMode(result.mode)
            setSuggestion(result.suggestion)
        } catch (err) {
            if (controller.signal.aborted) return

            setError(err instanceof Error ? err.message : "Unable to load search results. Please try again.")
        } finally {
            if (!controller.signal.aborted) setLoading(false)
        }
    }, [query, fetcher])

    useEffect(() => {
        loadProducts()

        return () => {
            requestRef.current?.abort()
            moreRequestRef.current?.abort()
        }
    }, [loadProducts])

    /* ---------- Load more (exact mode only) ---------- */

    const loadMore = async () => {
        if (loadingMore || !hasMore || !query) return

        moreRequestRef.current?.abort()

        const controller = new AbortController()
        moreRequestRef.current = controller

        setLoadingMore(true)
        setError("")

        try {
            const response = await fetcher(
                query,
                { limit: PAGE_SIZE, offset: nextOffset },
                controller.signal
            )

            if (controller.signal.aborted) return

            const items = response.items

            setProducts((previous) => {
                const seen = new Set(previous.map(productKey))
                return [...previous, ...items.filter((product) => !seen.has(productKey(product)))]
            })

            setNextOffset((previous) => previous + items.length)
            setHasMore(response.done !== undefined ? !response.done : items.length === PAGE_SIZE)

            if (response.total !== undefined) setTotal(response.total)
        } catch (err) {
            if (controller.signal.aborted) return

            setError(err instanceof Error ? err.message : "Unable to load more products.")
        } finally {
            if (!controller.signal.aborted) setLoadingMore(false)
        }
    }

    /* ---------- Filtering and sorting ---------- */

    const visibleProducts = useMemo(() => {
        let result = [...products]

        if (filter === "offers") {
            result = result.filter((product) => {
                const discount = toNumber(product.discount_percent)
                return discount !== null && discount > 0
            })
        }

        // "relevance" keeps the order we received: backend order in exact mode,
        // best fuzzy match first in fuzzy mode.
        if (sort === "price_low") {
            result.sort(
                (a, b) =>
                    (toNumber(a.price) ?? Number.MAX_SAFE_INTEGER) -
                    (toNumber(b.price) ?? Number.MAX_SAFE_INTEGER)
            )
        }

        if (sort === "price_high") {
            result.sort((a, b) => (toNumber(b.price) ?? 0) - (toNumber(a.price) ?? 0))
        }

        return result
    }, [products, filter, sort])

    const cardProducts = useMemo(
        () => visibleProducts.map((product) => ({
            key: productKey(product),
            product: toProductCardProduct(product),
        })),
        [visibleProducts]
    )

    const clearFilters = () => {
        setFilter("all")
        setSort("relevance")
    }

    const filtersActive = filter !== "all"

    const searchHref = (q: string) =>
        `/pharmacy/search?${new URLSearchParams({
            q,
            ...(pharmacyId ? { pharmacy_id: pharmacyId } : {}),
        }).toString()}`

    const filterOptions = [
        ["all", "All products"],
        ["offers", "Offers"],
    ] as const

    return (
        <main className="min-h-screen bg-[#f8fafc] pb-16">

            {/* HEADER */}
            <section className="border-b border-gray-100 bg-white">
                <div className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8">
                    <Link
                        href="/pharmacy"
                        className="mb-7 inline-flex items-center gap-2 text-sm font-semibold text-gray-500 transition hover:text-primary"
                    >
                        <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
                        {t("Back to pharmacy")}
                    </Link>

                    <div className="grid gap-8 lg:grid-cols-[0.9fr_1.3fr] lg:items-center">
                        <div>
                            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700">
                                <Sparkles className="h-3.5 w-3.5" />
                                {t("MEDICHECK PHARMACY")}
                            </div>

                            <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-secondary sm:text-4xl">
                                {t("Find your products")}
                            </h1>

                            <p className="mt-3 max-w-lg text-sm leading-7 text-gray-500">
                                {t("Discover medicines, healthcare products, personal care essentials, and more across connected pharmacies.")}
                            </p>
                        </div>

                        <SearchBox
                            key={`${query}-${pharmacyId ?? ""}`}
                            initialValue={query}
                            pharmacyId={pharmacyId}
                            large
                            placeholder={t("Search by product name, brand or barcode...")}
                        />
                    </div>
                </div>
            </section>

            {/* MAIN CONTENT */}
            <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">

                {/* Results heading */}
                <div className="flex flex-col justify-between gap-4 border-b border-gray-200 pb-6 sm:flex-row sm:items-end">
                    <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-gray-400">
                            {t("Pharmacy search")}
                        </p>

                        <h2 className="mt-2 break-words text-2xl font-extrabold text-secondary sm:text-3xl">
                            {query ? (
                                <>
                                    {t("Results for")}{" "}
                                    <span dir="auto" className="text-primary">
                                        &ldquo;{query}&rdquo;
                                    </span>
                                </>
                            ) : (
                                t("Browse products")
                            )}
                        </h2>

                        {!loading && query && !error && (
                            <p className="mt-2 text-sm text-gray-500">
                                {t("{n} matching products", { n: total })}
                            </p>
                        )}
                    </div>

                    <div className="flex items-center gap-2 text-sm font-medium text-gray-500">
                        <SlidersHorizontal className="h-4 w-4" />
                        {t("Refine your search")}
                    </div>
                </div>

                {/* Similar-results notice (typos, other spelling, other script) */}
                {!loading && !error && mode === "fuzzy" && cardProducts.length > 0 && (
                    <div
                        role="status"
                        className="mt-6 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4"
                    >
                        <Lightbulb className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />

                        <div className="text-sm leading-6 text-amber-900">
                            <p className="font-semibold">
                                {t("No exact match. Showing the closest products to “{query}”.", { query })}
                            </p>

                            {suggestion && (
                                <p className="mt-1">
                                    {t("Did you mean")}{" "}
                                    <Link
                                        href={searchHref(suggestion)}
                                        dir="auto"
                                        className="font-bold text-primary underline underline-offset-2"
                                    >
                                        {suggestion}
                                    </Link>
                                    {isArabic ? "؟" : "?"}
                                </p>
                            )}
                        </div>
                    </div>
                )}

                {/* Filters and sorting */}
                <section className="my-6 flex flex-col gap-4 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-wrap items-center gap-2">
                        {filterOptions.map(([value, label]) => (
                            <button
                                key={value}
                                type="button"
                                aria-pressed={filter === value}
                                onClick={() => setFilter(value)}
                                className={`rounded-full px-4 py-2 text-xs font-bold transition ${filter === value
                                    ? value === "offers"
                                        ? "bg-primary text-white shadow-sm"
                                        : "bg-secondary text-white shadow-sm"
                                    : "bg-gray-50 text-gray-600 hover:bg-gray-100"
                                    }`}
                            >
                                {t(label)}
                            </button>
                        ))}

                        {filtersActive && (
                            <button
                                type="button"
                                onClick={clearFilters}
                                className="rounded-full px-3 py-2 text-xs font-bold text-gray-400 transition hover:text-red-500"
                            >
                                {t("Clear filters")}
                            </button>
                        )}
                    </div>

                    <label className="flex shrink-0 items-center gap-2 text-xs font-bold text-gray-500">
                        <ArrowUpDown className="h-4 w-4" />
                        {t("Sort by")}

                        <select
                            value={sort}
                            onChange={(event) => setSort(event.target.value as SortOption)}
                            className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-secondary outline-none transition focus:border-primary"
                        >
                            <option value="relevance">{t("Relevance")}</option>
                            <option value="price_low">{t("Price: low to high")}</option>
                            <option value="price_high">{t("Price: high to low")}</option>
                        </select>
                    </label>
                </section>

                {/* Empty search */}
                {!query && !loading && (
                    <div className="flex min-h-[320px] flex-col items-center justify-center rounded-2xl border border-gray-100 bg-white px-5 text-center shadow-sm">
                        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-50">
                            <PackageSearch className="h-8 w-8 text-emerald-600" />
                        </div>

                        <h3 className="mt-5 text-xl font-bold text-secondary">
                            {t("What are you looking for?")}
                        </h3>

                        <p className="mt-2 max-w-md text-sm leading-6 text-gray-500">
                            {t("Enter a medicine name, brand, or barcode above to discover matching pharmacy products.")}
                        </p>
                    </div>
                )}

                {/* Loading */}
                {loading && (
                    <div role="status" className="flex min-h-[320px] flex-col items-center justify-center">
                        <Loader2 className="h-9 w-9 animate-spin text-primary" />
                        <p className="mt-4 text-sm font-semibold text-gray-500">
                            {t("Finding the right products...")}
                        </p>
                    </div>
                )}

                {/* Error */}
                {!loading && error && (
                    <div role="alert" className="rounded-2xl border border-red-100 bg-white p-8 text-center shadow-sm">
                        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-50">
                            <X className="h-6 w-6 text-red-500" />
                        </div>

                        <h3 className="mt-4 font-bold text-red-600">
                            {t("Unable to load products")}
                        </h3>

                        <p className="mt-2 break-words text-sm text-gray-500">{t(error)}</p>

                        <button
                            type="button"
                            onClick={loadProducts}
                            className="mt-5 rounded-xl bg-secondary px-5 py-2.5 text-sm font-bold text-white transition hover:bg-primary"
                        >
                            {t("Try again")}
                        </button>
                    </div>
                )}

                {/* No results */}
                {!loading && !error && query && visibleProducts.length === 0 && (
                    <div className="flex min-h-[350px] flex-col items-center justify-center rounded-2xl border border-gray-100 bg-white px-5 text-center shadow-sm">
                        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gray-50">
                            <Search className="h-7 w-7 text-gray-300" />
                        </div>

                        <h3 className="mt-5 text-xl font-bold text-secondary">
                            {t("No products found")}
                        </h3>

                        <p className="mt-2 max-w-md text-sm leading-6 text-gray-500">
                            {products.length > 0
                                ? t("No products match your selected filters. Try changing or clearing your filters.")
                                : t("We couldn't find matching products. Check the spelling or try another product name or barcode.")}
                        </p>

                        {filtersActive && (
                            <button
                                type="button"
                                onClick={clearFilters}
                                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-bold text-white transition hover:opacity-90"
                            >
                                <X className="h-4 w-4" />
                                {t("Clear filters")}
                            </button>
                        )}
                    </div>
                )}

                {/* Product grid */}
                {!loading && !error && cardProducts.length > 0 && (
                    <>
                        <div className="mb-5 flex items-center justify-between">
                            <p className="text-sm text-gray-500">
                                {t("Showing {n} loaded products", { n: cardProducts.length })}
                            </p>
                        </div>

                        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4 xl:grid-cols-5">
                            {cardProducts.map(({ key, product }) => (
                                <ProductCard key={key} product={product} />
                            ))}
                        </div>

                        {hasMore && (
                            <div className="mt-10 flex justify-center">
                                <button
                                    type="button"
                                    onClick={loadMore}
                                    disabled={loadingMore}
                                    className="inline-flex min-w-52 items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-7 py-3 text-sm font-bold text-secondary shadow-sm transition hover:border-primary hover:text-primary disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                    {loadingMore ? (
                                        <>
                                            <Loader2 className="h-4 w-4 animate-spin" />
                                            {t("Loading more…")}
                                        </>
                                    ) : (
                                        <>
                                            {t("Load more products")}
                                            <ArrowUpDown className="h-4 w-4" />
                                        </>
                                    )}
                                </button>
                            </div>
                        )}
                    </>
                )}
            </div>
        </main>
    )
}

/* Suspense is required because useSearchParams() is used inside SearchResultsContent. */
export default function PharmacySearchPage() {
    return (
        <Suspense
            fallback={
                <div className="flex min-h-screen items-center justify-center bg-[#f8fafc]">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
            }
        >
            <SearchResultsContent />
        </Suspense>
    )
}