
"use client"

// app/pharmacy/category/[key]/page.tsx

import {
    startTransition,
    useDeferredValue,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react"
import Link from "next/link"
import { useLanguage } from "@/lib/i18n"
import { useParams, useRouter } from "next/navigation"
import { Search } from "lucide-react"
import { PharmacyShell, Breadcrumbs } from "@/components/pharmacy/shell"
import { Shelf } from "@/components/pharmacy/product-card"
import { ErrorState } from "@/components/pharmacy/states"
import { fetchProducts, getKnownPharmacies, isAbortError } from "@/lib/pharmacy/api"
import {
    categoryIcon,
    categoryKeyOf,
    categoryNameOf,
    friendlyCategory,
    hue,
    isRealProduct,
    sortCategories,
} from "@/lib/pharmacy/categories"
import { useCategories } from "@/lib/pharmacy/use-categories"
import { getImageUrl, imagesFirst } from "@/lib/pharmacy/images"
import { groupProducts, safeDecode, savingsPct } from "@/lib/pharmacy/marketplace"
import type { ApiProduct } from "@/lib/pharmacy/types"

const FIRST_PAGE = 30
const PAGE_SIZE = 100
const MAX_PAGES = 500
const STEP = 96
const SKELETONS = 24
const FLUSH_MS = 150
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

/* Warm the first page of a category when the user hovers/touches its pill. */
const warmed = new Map<string, number>()

function prefetchCategory(key: string) {
    const last = warmed.get(key)
    if (last && Date.now() - last < 5 * 60_000) return
    warmed.set(key, Date.now())

    for (const pharmacy of getKnownPharmacies()) {
        void fetchProducts(
            {
                category_key: key,
                pharmacy_id: pharmacy.id,
                limit: FIRST_PAGE,
                offset: 0,
            },
            undefined,
            undefined,
            "low",
        ).catch(() => { })
    }
}

/**
 * Every pharmacy streams independently:
 *   1. a small first page (shown immediately),
 *   2. the rest in the background at LOW priority.
 *
 * Incoming pages are batched, and later batches render as transitions,
 * so scrolling and typing stay smooth while thousands of products load.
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

        /* ----- batched state updates ----- */
        const buffer: ApiProduct[] = []
        let timer: ReturnType<typeof setTimeout> | undefined
        let firstFlush = true

        const flush = () => {
            timer = undefined
            if (signal.aborted || buffer.length === 0) return

            const batch = buffer.splice(0)

            if (firstFlush) {
                firstFlush = false
                setItems((previous) => previous.concat(batch))
            } else {
                startTransition(() => setItems((previous) => previous.concat(batch)))
            }
        }

        const push = (batch: ApiProduct[]) => {
            if (batch.length === 0) return

            buffer.push(...batch)

            if (firstFlush) flush()
            else if (!timer) timer = setTimeout(flush, FLUSH_MS)
        }

        /* ----- per-pharmacy streams ----- */
        let firstFailed = false
        let laterFailed = false
        let pendingFirst = 0

        const firstSettled = () => {
            if (--pendingFirst === 0 && !signal.aborted) {
                flush()
                setLoading(false)
            }
        }

        async function stream(
            pharmacyId: string | undefined,
            initial?: { done: boolean },
        ) {
            let settled = false

            const settleFirst = () => {
                if (!settled) {
                    settled = true
                    firstSettled()
                }
            }

            try {
                let offset = FIRST_PAGE
                let done: boolean

                if (initial) {
                    done = initial.done
                } else {
                    const result = await fetchProducts(
                        {
                            category_key: categoryKey,
                            pharmacy_id: pharmacyId,
                            limit: FIRST_PAGE,
                            offset: 0,
                        },
                        signal,
                    )

                    if (signal.aborted) return

                    push(result.items)

                    // Ensure done is always a boolean.
                    done = result.done ?? result.items.length < FIRST_PAGE
                }

                settleFirst()

                while (!done && offset < PAGE_SIZE * MAX_PAGES) {
                    const result = await fetchProducts(
                        {
                            category_key: categoryKey,
                            pharmacy_id: pharmacyId,
                            limit: PAGE_SIZE,
                            offset,
                        },
                        signal,
                        undefined,
                        "low",
                    )

                    if (signal.aborted) return

                    push(result.items)

                    // Ensure done is always a boolean.
                    done = result.done ?? result.items.length < PAGE_SIZE

                    offset += PAGE_SIZE
                }
            } catch (e) {
                if (signal.aborted || isAbortError(e)) return

                if (!settled) firstFailed = true
                else laterFailed = true
            } finally {
                settleFirst()
            }
        }

        async function load() {
            try {
                let pharmacies = getKnownPharmacies()
                let boot: { done: boolean } | undefined

                // Cold start: one plain request shows products immediately.
                if (pharmacies.length === 0) {
                    const result = await fetchProducts(
                        {
                            category_key: categoryKey,
                            limit: FIRST_PAGE,
                            offset: 0,
                        },
                        signal,
                    )

                    if (signal.aborted) return

                    push(result.items)

                    boot = {
                        done: result.done ?? result.items.length < FIRST_PAGE,
                    }

                    pharmacies = getKnownPharmacies()
                }

                const targets: Array<{
                    id: string | undefined
                    initial?: { done: boolean }
                }> = pharmacies.length
                        ? pharmacies.map((pharmacy) => ({ id: pharmacy.id }))
                        : [{ id: undefined, initial: boot }]

                pendingFirst = targets.length

                await Promise.all(
                    targets.map((target) => stream(target.id, target.initial)),
                )

                if (signal.aborted) return

                if (firstFailed) {
                    setError("Some products could not be loaded.")
                } else if (laterFailed) {
                    setError("Some additional products could not be loaded.")
                }
            } catch (e) {
                if (!signal.aborted && !isAbortError(e)) {
                    setError("Products could not be loaded.")
                }
            } finally {
                if (!signal.aborted) {
                    flush()
                    setLoading(false)
                    setComplete(true)
                }
            }
        }

        void load()

        return () => {
            controller.abort()
            if (timer) clearTimeout(timer)
        }
    }, [categoryKey, attempt])

    return {
        items,
        loading,
        complete,
        error,
        retry: () => setAttempt((current) => current + 1),
    }
}

export default function CategoryPage() {
    const params = useParams<{ key: string }>()
    const key = safeDecode(String(params.key ?? ""))

    return (
        <PharmacyShell>
            <CategoryView key={key} categoryKey={key} />
        </PharmacyShell>
    )
}

function CategoryView({ categoryKey }: { categoryKey: string }) {
    const { t } = useLanguage()
    const router = useRouter()
    const { data: categories } = useCategories()
    const { items, loading, complete, error, retry } =
        useCategoryProducts(categoryKey)

    const [query, setQuery] = useState("")
    const deferredQuery = useDeferredValue(query)
    const [sort, setSort] = useState<SortKey>("recommended")
    const [count, setCount] = useState(STEP)

    const sentinel = useRef<HTMLDivElement>(null)
    const categoryNavRef = useRef<HTMLElement>(null)

    const current = categories?.find(
        (category) => categoryKeyOf(category) === categoryKey,
    )

    const name = t(
        friendlyCategory(current ? categoryNameOf(current) : categoryKey),
    )

    const h = hue(current ? categoryNameOf(current) : categoryKey)

    const products = useMemo(
        () => groupProducts(items).filter(isRealProduct),
        [items],
    )

    // A category is empty only after every page has finished successfully.
    const isEmpty = complete && !error && products.length === 0

    const cats = useMemo(
        () =>
            sortCategories(categories ?? []).filter((category) => {
                const rawCount = (
                    category as typeof category & {
                        product_count?: number | string
                    }
                ).product_count

                if (rawCount === undefined || rawCount === null) return true

                const productCount = Number(rawCount)

                return Number.isFinite(productCount) && productCount > 0
            }),
        [categories],
    )

    useEffect(() => {
        if (isEmpty) router.replace("/pharmacy#categories")
    }, [isEmpty, router])

    // Persist the horizontal position of the category bar.
    useEffect(() => {
        const nav = categoryNavRef.current
        if (!nav) return

        const savePosition = () =>
            sessionStorage.setItem(
                CATEGORY_SCROLL_KEY,
                String(nav.scrollLeft),
            )

        nav.addEventListener("scroll", savePosition, { passive: true })

        const savedPosition = sessionStorage.getItem(CATEGORY_SCROLL_KEY)

        if (savedPosition !== null) {
            requestAnimationFrame(() => {
                if (categoryNavRef.current) {
                    categoryNavRef.current.scrollLeft = Number(savedPosition)
                }
            })
        }

        return () => nav.removeEventListener("scroll", savePosition)
    }, [categories])

    const covers = useMemo(
        () =>
            Array.from(
                new Set(
                    products
                        .map((product) => getImageUrl(product))
                        .filter((url): url is string => Boolean(url)),
                ),
            ).slice(0, 3),
        [products],
    )

    // Search text is built once per product list, not on every keystroke.
    const indexed = useMemo(
        () => products.map((product) => ({
            product,
            text: searchText(product),
        })),
        [products],
    )

    const results = useMemo(() => {
        const words = deferredQuery
            .trim()
            .toLowerCase()
            .split(/\s+/)
            .filter(Boolean)

        const list = indexed
            .filter(({ text }) => words.every((word) => text.includes(word)))
            .map(({ product }) => product)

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
    }, [indexed, deferredQuery, sort])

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
                    setCount((currentCount) => currentCount + STEP)
                }
            },
            { rootMargin: "800px" },
        )

        observer.observe(node)

        return () => observer.disconnect()
    }, [count, hasMore])

    if (isEmpty) return null

    return (
        <div className="container py-7 sm:py-10">
            <Breadcrumbs
                items={[
                    { label: t("Pharmacy"), href: "/pharmacy" },
                    { label: t("Categories"), href: "/pharmacy#categories" },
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
                            {t("Category")}
                        </p>

                        <h1 className="mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">
                            {name}
                        </h1>

                        <p className="mt-3 max-w-xl text-sm leading-6 text-white/80">
                            {t("Compare prices and availability across partner pharmacies before you choose.")}
                        </p>

                        <div className="mt-5 flex min-h-[28px] flex-wrap gap-2 text-xs font-semibold text-white">
                            {typeof current?.pharmacy_count === "number" && (
                                <span className="rounded-full bg-white/15 px-3 py-1">
                                    {t("{n} pharmacies", {
                                        n: current.pharmacy_count,
                                    })}
                                </span>
                            )}

                            {complete && !error && (
                                <span className="rounded-full bg-white/15 px-3 py-1">
                                    {t("{n} products available", {
                                        n: products.length.toLocaleString(),
                                    })}
                                </span>
                            )}
                        </div>
                    </div>

                    {covers.length > 0 && (
                        <div
                            className="hidden shrink-0 gap-3 lg:flex"
                            aria-hidden
                        >
                            {covers.map((src, index) => (
                                <div
                                    key={src}
                                    className={`h-32 w-32 overflow-hidden rounded-2xl bg-white p-3 shadow-xl ${index === 1
                                            ? "-translate-y-3"
                                            : "translate-y-2"
                                        }`}
                                >
                                    <img
                                        src={src}
                                        alt=""
                                        loading="lazy"
                                        decoding="async"
                                        className="h-full w-full object-contain"
                                    />
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </header>

            {cats.length > 0 ? (
                <nav
                    ref={categoryNavRef}
                    className="mt-5 flex gap-2 overflow-x-auto overscroll-x-contain pb-2"
                    aria-label={t("Categories")}
                    style={{
                        scrollbarWidth: "thin",
                        WebkitOverflowScrolling: "touch",
                    }}
                >
                    {cats.map((category) => {
                        const key = categoryKeyOf(category)
                        const Icon = categoryIcon(categoryNameOf(category))
                        const active = key === categoryKey
                        const warm = () => prefetchCategory(key)

                        return (
                            <Link
                                key={key}
                                href={`/pharmacy/category/${encodeURIComponent(key)}`}
                                aria-current={active ? "page" : undefined}
                                onMouseEnter={warm}
                                onFocus={warm}
                                onTouchStart={warm}
                                onClick={() => {
                                    if (categoryNavRef.current) {
                                        sessionStorage.setItem(
                                            CATEGORY_SCROLL_KEY,
                                            String(
                                                categoryNavRef.current.scrollLeft,
                                            ),
                                        )
                                    }
                                }}
                                className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition ${active
                                        ? "border-primary bg-primary text-white"
                                        : "border-gray-200 bg-white text-gray-600 hover:border-primary hover:text-primary"
                                    }`}
                            >
                                <Icon className="h-3.5 w-3.5" />
                                {t(friendlyCategory(categoryNameOf(category)))}
                            </Link>
                        )
                    })}
                </nav>
            ) : (
                <div className="mt-5 flex gap-2 pb-2" aria-hidden>
                    {Array.from({ length: 7 }, (_, index) => (
                        <div
                            key={index}
                            className="h-8 w-28 shrink-0 animate-pulse rounded-full bg-gray-100"
                        />
                    ))}
                </div>
            )}

            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-gray-500" aria-live="polite">
                    {loading
                        ? t("Loading products… {n} so far", {
                            n: products.length.toLocaleString(),
                        })
                        : !complete
                            ? t("{n} products loaded · loading more in background", {
                                n: products.length.toLocaleString(),
                            })
                            : t(
                                results.length === 1
                                    ? "{n} product"
                                    : "{n} products",
                                {
                                    n: results.length.toLocaleString(),
                                },
                            )}
                </p>

                <div className="flex flex-col gap-2 sm:flex-row">
                    <label className="relative sm:w-72">
                        <span className="sr-only">
                            {t("Search in {name}", { name })}
                        </span>

                        <Search className="pointer-events-none absolute start-3 top-3 h-4 w-4 text-gray-400" />

                        <input
                            value={query}
                            onChange={(event) => {
                                setQuery(event.target.value)
                                setCount(STEP)
                            }}
                            placeholder={t("Search by name or barcode")}
                            className="h-10 w-full rounded-xl border border-gray-200 bg-white ps-10 pe-3 text-sm outline-none focus:border-primary"
                        />
                    </label>

                    <select
                        value={sort}
                        onChange={(event) => {
                            setSort(event.target.value as SortKey)
                            setCount(STEP)
                        }}
                        aria-label={t("Sort products")}
                        className="h-10 rounded-xl border border-gray-200 bg-white px-3 text-sm font-semibold outline-none focus:border-primary"
                    >
                        {SORTS.map((option) => (
                            <option key={option.value} value={option.value}>
                                {t(option.label)}
                            </option>
                        ))}
                    </select>
                </div>
            </div>

            {error && products.length > 0 && (
                <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    {t(error)}{" "}
                    <button
                        type="button"
                        onClick={retry}
                        className="font-bold underline"
                    >
                        {t("Try again")}
                    </button>
                </p>
            )}

            {error && complete && products.length === 0 ? (
                <div className="mt-6">
                    <ErrorState message={t(error)} onRetry={retry} />
                </div>
            ) : !complete || results.length > 0 ? (
                <>
                    {/* Display the full product image instead of cropping it. */}
                    <div className="[&_img]:!object-contain">
                        <Shelf
                            title={name}
                            eyebrow={t("Available now")}
                            href="/pharmacy#categories"
                            hrefLabel={t("All categories")}
                            products={visible}
                            loading={!complete && results.length === 0}
                            limit={
                                !complete && results.length === 0
                                    ? SKELETONS
                                    : visible.length
                            }
                        />
                    </div>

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
                    <p className="text-sm font-bold">{t("No matches")}</p>

                    <button
                        type="button"
                        onClick={() => setQuery("")}
                        className="mt-3 text-sm font-semibold text-primary"
                    >
                        {t("Clear search")}
                    </button>
                </div>
            )}
        </div>
    )
}
