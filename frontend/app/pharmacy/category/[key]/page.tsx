"use client"

// app/pharmacy/category/[key]/page.tsx

import { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { Search } from "lucide-react"
import { PharmacyShell, Breadcrumbs } from "@/components/pharmacy/shell"
import { Shelf } from "@/components/pharmacy/product-card"
import { ErrorState } from "@/components/pharmacy/states"
import { discoverPharmacies, fetchCategories, fetchProducts } from "@/lib/pharmacy/api"
import {
    categoryIcon,
    categoryKeyOf,
    categoryNameOf,
    friendlyCategory,
    hue,
    isRealProduct,
    sortCategories,
} from "@/lib/pharmacy/categories"
import { useAsync } from "@/lib/pharmacy/hooks"
import { getImageUrl, imagesFirst } from "@/lib/pharmacy/images"
import { groupProducts, safeDecode, savingsPct } from "@/lib/pharmacy/marketplace"
import type { ApiProduct } from "@/lib/pharmacy/types"

const PAGE_SIZE = 100 // Backend maximum per request.
const MAX_PAGES = 500 // Safety stop per pharmacy.
const STEP = 96 // Cards added as the user nears the bottom.
const SKELETONS = 24
const CATEGORY_SCROLL_KEY = "pharmacy-category-nav-scroll"

type SortKey = "recommended" | "price_asc" | "price_desc" | "pharmacies" | "savings"

const SORTS: { value: SortKey; label: string }[] = [
    { value: "recommended", label: "Recommended" },
    { value: "price_asc", label: "Price: low to high" },
    { value: "price_desc", label: "Price: high to low" },
    { value: "pharmacies", label: "Most pharmacies" },
    { value: "savings", label: "Biggest savings" },
]

/** Collects names and barcodes from a product group for in-page search. */
function searchText(value: unknown, depth = 0): string {
    if (!value || typeof value !== "object" || depth > 3) return ""

    return Object.entries(value as Record<string, unknown>)
        .map(([key, nested]) => {
            if (typeof nested === "string") {
                return /name|barcode|title/i.test(key) ? nested : ""
            }
            return searchText(nested, depth + 1)
        })
        .join(" ")
        .toLowerCase()
}

/**
 * Loads the first page from each pharmacy concurrently and adds each result
 * as soon as that pharmacy responds. Remaining pages are fetched in the
 * background, without blocking the first usable render.
 *
 * Stock filtering (quantity above 0) happens in lib/pharmacy/api.ts.
 */
function useCategoryProducts(categoryKey: string) {
    const [items, setItems] = useState<ApiProduct[]>([])
    const [loading, setLoading] = useState(true)
    const [complete, setComplete] = useState(false)
    const [error, setError] = useState("")
    const [attempt, setAttempt] = useState(0)

    useEffect(() => {
        const controller = new AbortController()
        const { signal } = controller

        setItems([])
        setError("")
        setLoading(true)
        setComplete(false)

        async function loadRemainingPages(
            pharmacyId: string | undefined,
            firstOffset: number,
        ) {
            for (
                let offset = firstOffset;
                offset < PAGE_SIZE * MAX_PAGES;
                offset += PAGE_SIZE
            ) {
                if (signal.aborted) return

                const result = await fetchProducts(
                    {
                        category_key: categoryKey,
                        pharmacy_id: pharmacyId,
                        limit: PAGE_SIZE,
                        offset,
                    },
                    signal,
                )

                if (signal.aborted) return

                if (result.items.length > 0) {
                    setItems(previous => previous.concat(result.items))
                }

                if (result.done) return
            }
        }

        async function load() {
            try {
                const pharmacies = await discoverPharmacies(signal)
                if (signal.aborted) return

                const pharmacyIds: (string | undefined)[] = pharmacies.length
                    ? pharmacies.map(pharmacy => pharmacy.id)
                    : [undefined]

                // Fetch each pharmacy's first page concurrently. Each response
                // is rendered immediately instead of waiting for the slowest.
                const firstPageResults = await Promise.allSettled(
                    pharmacyIds.map(async pharmacyId => {
                        const result = await fetchProducts(
                            {
                                category_key: categoryKey,
                                pharmacy_id: pharmacyId,
                                limit: PAGE_SIZE,
                                offset: 0,
                            },
                            signal,
                        )

                        if (!signal.aborted && result.items.length > 0) {
                            setItems(previous => previous.concat(result.items))
                        }

                        return {
                            pharmacyId,
                            done: result.done,
                        }
                    }),
                )

                if (signal.aborted) return

                const remaining: {
                    pharmacyId: string | undefined
                    offset: number
                }[] = []

                let firstPageFailed = false

                firstPageResults.forEach(result => {
                    if (result.status === "rejected") {
                        firstPageFailed = true
                        return
                    }

                    if (!result.value.done) {
                        remaining.push({
                            pharmacyId: result.value.pharmacyId,
                            offset: PAGE_SIZE,
                        })
                    }
                })

                if (firstPageFailed) {
                    setError("Some products could not be loaded.")
                }

                // The page is now usable. Further pages continue in background.
                setLoading(false)

                const backgroundResults = await Promise.allSettled(
                    remaining.map(({ pharmacyId, offset }) =>
                        loadRemainingPages(pharmacyId, offset),
                    ),
                )

                if (signal.aborted) return

                if (backgroundResults.some(result => result.status === "rejected")) {
                    setError("Some additional products could not be loaded.")
                }
            } catch {
                if (!signal.aborted) {
                    setError("Products could not be loaded.")
                }
            } finally {
                if (!signal.aborted) {
                    setLoading(false)
                    setComplete(true)
                }
            }
        }

        void load()

        return () => controller.abort()
    }, [categoryKey, attempt])

    return {
        items,
        loading,
        complete,
        error,
        retry: () => setAttempt(current => current + 1),
    }
}

export default function CategoryPage() {
    const params = useParams<{ key: string }>()
    const key = safeDecode(String(params.key ?? ""))

    // The category view resets its local search and sort when the category changes.
    return <CategoryView key={key} categoryKey={key} />
}

function CategoryView({ categoryKey }: { categoryKey: string }) {
    const router = useRouter()
    const { data: categories } = useAsync(
        signal => fetchCategories(undefined, signal),
        "categories",
    )
    const { items, loading, complete, error, retry } =
        useCategoryProducts(categoryKey)

    const [query, setQuery] = useState("")
    const [sort, setSort] = useState<SortKey>("recommended")
    const [count, setCount] = useState(STEP)

    const sentinel = useRef<HTMLDivElement>(null)
    const categoryNavRef = useRef<HTMLElement>(null)

    const current = categories?.find(
        category => categoryKeyOf(category) === categoryKey,
    )
    const name = friendlyCategory(
        current ? categoryNameOf(current) : categoryKey,
    )
    const h = hue(current ? categoryNameOf(current) : categoryKey)

    const products = useMemo(
        () => groupProducts(items).filter(isRealProduct),
        [items],
    )

    // A category is empty only after every page has finished successfully.
    // A failed request must not cause a false empty-category redirect.
    const isEmpty = complete && !error && products.length === 0

    // The API's product_count is expected to represent currently available
    // products (not total catalogue records). Unknown counts are retained
    // rather than accidentally hiding every category if the field is absent.
    const cats = useMemo(
        () =>
            sortCategories(categories ?? []).filter(category => {
                const rawCount = (
                    category as typeof category & { product_count?: number | string }
                ).product_count

                if (rawCount === undefined || rawCount === null) return true

                const productCount = Number(rawCount)
                return Number.isFinite(productCount) && productCount > 0
            }),
        [categories],
    )

    // Never leave the user on a category that has no available products.
    useEffect(() => {
        if (isEmpty) {
            router.replace("/pharmacy#categories")
        }
    }, [isEmpty, router])

    // Persist the horizontal position continuously. This also works with
    // browser back/forward navigation, not only clicks on category links.
    useEffect(() => {
        const nav = categoryNavRef.current
        if (!nav) return

        const savePosition = () => {
            sessionStorage.setItem(
                CATEGORY_SCROLL_KEY,
                String(nav.scrollLeft),
            )
        }

        nav.addEventListener("scroll", savePosition, { passive: true })

        const savedPosition = sessionStorage.getItem(CATEGORY_SCROLL_KEY)
        if (savedPosition !== null) {
            requestAnimationFrame(() => {
                if (categoryNavRef.current) {
                    categoryNavRef.current.scrollLeft = Number(savedPosition)
                }
            })
        }

        return () => {
            nav.removeEventListener("scroll", savePosition)
        }
    }, [categories])

    const covers = useMemo(
        () =>
            Array.from(
                new Set(
                    products
                        .map(product => getImageUrl(product))
                        .filter((url): url is string => Boolean(url)),
                ),
            ).slice(0, 3),
        [products],
    )

    const results = useMemo(() => {
        const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)

        const list = products.filter(product => {
            if (!words.length) return true
            const text = searchText(product)
            return words.every(word => text.includes(word))
        })

        const price = (
            product: (typeof list)[number],
            fallback: number,
        ) => Number(product.bestOffer?.price ?? fallback)

        list.sort((a, b) => {
            if (sort === "price_asc") {
                return price(a, Infinity) - price(b, Infinity)
            }
            if (sort === "price_desc") {
                return price(b, -1) - price(a, -1)
            }
            if (sort === "savings") {
                return savingsPct(b) - savingsPct(a)
            }
            return b.offerCount - a.offerCount
        })

        // Photos always lead; the selected sort applies inside each group.
        return imagesFirst(list)
    }, [products, query, sort])

    const visible = results.slice(0, count)
    const hasMore = results.length > visible.length

    // Reveal more cards automatically as the user approaches the bottom.
    useEffect(() => {
        const node = sentinel.current
        if (!node || !hasMore) return

        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) {
                    observer.disconnect()
                    setCount(currentCount => currentCount + STEP)
                }
            },
            { rootMargin: "600px" },
        )

        observer.observe(node)
        return () => observer.disconnect()
    }, [count, hasMore])

    // Render nothing while redirecting away from a confirmed empty category.
    if (isEmpty) return null

    return (
        <PharmacyShell>
            <div className="container py-7 sm:py-10">
                <Breadcrumbs
                    items={[
                        { label: "Pharmacy", href: "/pharmacy" },
                        { label: "Categories", href: "/pharmacy#categories" },
                        { label: name },
                    ]}
                />

                <header
                    className="relative overflow-hidden rounded-3xl px-6 py-8 sm:px-10 sm:py-11"
                    style={{
                        background: `linear-gradient(120deg, hsl(${h} 45% 18%), hsl(${h} 55% 34%))`,
                    }}
                >
                    <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/10 blur-2xl" />

                    <div className="relative flex items-center justify-between gap-8">
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-white/60">
                                Category
                            </p>
                            <h1 className="mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">
                                {name}
                            </h1>
                            <p className="mt-3 max-w-xl text-sm leading-6 text-white/80">
                                Compare prices and availability across partner pharmacies before you choose.
                            </p>

                            <div className="mt-5 flex flex-wrap gap-2 text-xs font-semibold text-white">
                                {typeof current?.pharmacy_count === "number" && (
                                    <span className="rounded-full bg-white/15 px-3 py-1">
                                        {current.pharmacy_count} pharmacies
                                    </span>
                                )}

                                {complete && !error && (
                                    <span className="rounded-full bg-white/15 px-3 py-1">
                                        {products.length.toLocaleString()} products available
                                    </span>
                                )}
                            </div>
                        </div>

                        {covers.length > 0 && (
                            <div className="hidden shrink-0 gap-3 lg:flex" aria-hidden>
                                {covers.map((src, index) => (
                                    <div
                                        key={src}
                                        className={`h-32 w-32 overflow-hidden rounded-2xl bg-white p-3 shadow-xl ${index === 1 ? "-translate-y-3" : "translate-y-2"
                                            }`}
                                    >
                                        <img
                                            src={src}
                                            alt=""
                                            className="h-full w-full object-contain"
                                        />
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </header>

                {cats.length > 0 && (
                    <nav
                        ref={categoryNavRef}
                        className="mt-5 flex gap-2 overflow-x-auto overscroll-x-contain pb-2"
                        aria-label="Categories"
                        style={{
                            scrollbarWidth: "thin",
                            WebkitOverflowScrolling: "touch",
                        }}
                    >
                        {cats.map(category => {
                            const key = categoryKeyOf(category)
                            const Icon = categoryIcon(categoryNameOf(category))
                            const active = key === categoryKey

                            return (
                                <Link
                                    key={key}
                                    href={`/pharmacy/category/${encodeURIComponent(key)}`}
                                    aria-current={active ? "page" : undefined}
                                    onClick={() => {
                                        if (categoryNavRef.current) {
                                            sessionStorage.setItem(
                                                CATEGORY_SCROLL_KEY,
                                                String(categoryNavRef.current.scrollLeft),
                                            )
                                        }
                                    }}
                                    className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition ${active
                                            ? "border-primary bg-primary text-white"
                                            : "border-gray-200 bg-white text-gray-600 hover:border-primary hover:text-primary"
                                        }`}
                                >
                                    <Icon className="h-3.5 w-3.5" />
                                    {friendlyCategory(categoryNameOf(category))}
                                </Link>
                            )
                        })}
                    </nav>
                )}

                <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-sm text-gray-500" aria-live="polite">
                        {loading
                            ? `Loading products… ${products.length.toLocaleString()} so far`
                            : !complete
                                ? `${products.length.toLocaleString()} products loaded · loading more in background`
                                : `${results.length.toLocaleString()} ${results.length === 1 ? "product" : "products"
                                }`}
                    </p>

                    <div className="flex flex-col gap-2 sm:flex-row">
                        <label className="relative sm:w-72">
                            <span className="sr-only">Search in {name}</span>
                            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-gray-400" />
                            <input
                                value={query}
                                onChange={event => {
                                    setQuery(event.target.value)
                                    setCount(STEP)
                                }}
                                placeholder="Search by name or barcode"
                                className="h-10 w-full rounded-xl border border-gray-200 bg-white pl-10 pr-3 text-sm outline-none focus:border-primary"
                            />
                        </label>

                        <select
                            value={sort}
                            onChange={event => {
                                setSort(event.target.value as SortKey)
                                setCount(STEP)
                            }}
                            aria-label="Sort products"
                            className="h-10 rounded-xl border border-gray-200 bg-white px-3 text-sm font-semibold outline-none focus:border-primary"
                        >
                            {SORTS.map(option => (
                                <option key={option.value} value={option.value}>
                                    {option.label}
                                </option>
                            ))}
                        </select>
                    </div>
                </div>

                {error && products.length > 0 && (
                    <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
                        {error}{" "}
                        <button
                            type="button"
                            onClick={retry}
                            className="font-bold underline"
                        >
                            Try again
                        </button>
                    </p>
                )}

                {error && complete && products.length === 0 ? (
                    <div className="mt-6">
                        <ErrorState message={error} onRetry={retry} />
                    </div>
                ) : !complete || results.length > 0 ? (
                    <>
                        {/* Display the full product image instead of cropping it. */}
                        <div className="[&_img]:!object-contain">
                            <Shelf
                                title={name}
                                eyebrow="Available now"
                                href="/pharmacy#categories"
                                hrefLabel="All categories"
                                products={visible}
                                loading={!complete && results.length === 0}
                                limit={
                                    !complete && results.length === 0
                                        ? SKELETONS
                                        : visible.length
                                }
                            />
                        </div>

                        {/* Additional placeholders while the first batch is loading. */}
                        {loading && results.length > 0 && !hasMore && (
                            <div
                                className="mt-4 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4"
                                aria-hidden
                            >
                                {Array.from({ length: 8 }, (_, index) => (
                                    <div
                                        key={index}
                                        className="h-64 animate-pulse rounded-2xl bg-gray-100"
                                    />
                                ))}
                            </div>
                        )}

                        <div ref={sentinel} className="h-1" />
                    </>
                ) : (
                    <div className="mt-5 rounded-2xl border border-dashed border-gray-200 bg-white p-10 text-center">
                        <p className="text-sm font-bold">No matches</p>
                        <button
                            type="button"
                            onClick={() => setQuery("")}
                            className="mt-3 text-sm font-semibold text-primary"
                        >
                            Clear search
                        </button>
                    </div>
                )}
            </div>
        </PharmacyShell>
    )
}
