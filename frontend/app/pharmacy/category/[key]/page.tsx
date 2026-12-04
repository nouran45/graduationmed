"use client"

// app/pharmacy/category/[key]/page.tsx

import { useMemo, useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { ImageIcon, LayoutGrid, Search, X } from "lucide-react"
import { PharmacyShell, Breadcrumbs } from "@/components/pharmacy/shell"
import { ProductBrowser } from "@/components/pharmacy/product-browser"
import { Shelf } from "@/components/pharmacy/product-card"
import { ErrorState } from "@/components/pharmacy/states"
import { fetchCategories } from "@/lib/pharmacy/api"
import {
    categoryIcon, categoryKeyOf, categoryNameOf, friendlyCategory, hue, isRealProduct, sortCategories,
} from "@/lib/pharmacy/categories"
import { useAsync, useProductFeed } from "@/lib/pharmacy/hooks"
import { getImageUrl, hasImage, imagesFirst } from "@/lib/pharmacy/images"
import { safeDecode, savingsPct } from "@/lib/pharmacy/marketplace"

const BATCH = 176
const STEP = 24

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
        .map(([k, v]) => {
            if (typeof v === "string") return /name|barcode|title/i.test(k) ? v : ""
            return searchText(v, depth + 1)
        })
        .join(" ")
        .toLowerCase()
}

export default function CategoryPage() {
    const params = useParams<{ key: string }>()
    const key = safeDecode(String(params.key ?? ""))
    // key={key} resets search and filters when the category changes.
    return <CategoryView key={key} categoryKey={key} />
}

function CategoryView({ categoryKey }: { categoryKey: string }) {
    const { data: categories } = useAsync((s) => fetchCategories(undefined, s), "categories")
    const base = useMemo(() => ({ category_key: categoryKey }), [categoryKey])
    const feed = useProductFeed(base, BATCH)

    const [view, setView] = useState<"featured" | "all">("featured")
    const [query, setQuery] = useState("")
    const [sort, setSort] = useState<SortKey>("recommended")
    const [photosOnly, setPhotosOnly] = useState(false)
    const [inStock, setInStock] = useState(false)
    const [compareOnly, setCompareOnly] = useState(false)
    const [count, setCount] = useState(STEP)

    const cats = useMemo(() => sortCategories(categories ?? []), [categories])
    const current = categories?.find((c) => categoryKeyOf(c) === categoryKey)
    const name = friendlyCategory(current ? categoryNameOf(current) : categoryKey)
    const h = hue(current ? categoryNameOf(current) : categoryKey)

    const sample = useMemo(() => feed.groups.filter(isRealProduct), [feed.groups])
    const photoCount = useMemo(() => sample.filter(hasImage).length, [sample])
    const covers = useMemo(
        () => Array.from(new Set(sample.map((p) => getImageUrl(p)).filter((u): u is string => !!u))).slice(0, 3),
        [sample])

    const results = useMemo(() => {
        const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
        const list = sample.filter((p) => {
            if (photosOnly && !hasImage(p)) return false
            if (inStock && p.availability.status !== "in_stock") return false
            if (compareOnly && p.offerCount < 2) return false
            if (!words.length) return true
            const text = searchText(p)
            return words.every((w) => text.includes(w))
        })
        const price = (p: (typeof list)[number], fallback: number) => Number(p.bestOffer?.price ?? fallback)
        list.sort((a, b) => {
            if (sort === "price_asc") return price(a, Infinity) - price(b, Infinity)
            if (sort === "price_desc") return price(b, -1) - price(a, -1)
            if (sort === "savings") return savingsPct(b) - savingsPct(a)
            return b.offerCount - a.offerCount
        })
        // Photos always lead; the chosen sort applies inside each group.
        return imagesFirst(list)
    }, [sample, query, sort, photosOnly, inStock, compareOnly])

    const visible = results.slice(0, count)
    const filtered = !!query || photosOnly || inStock || compareOnly || sort !== "recommended"

    const reset = () => {
        setQuery(""); setSort("recommended"); setPhotosOnly(false)
        setInStock(false); setCompareOnly(false); setCount(STEP)
    }

    const chip = (active: boolean) =>
        `h-10 shrink-0 rounded-xl border px-4 text-xs font-semibold transition ${active
            ? "border-primary bg-primary text-white"
            : "border-gray-200 bg-white text-gray-600 hover:border-primary hover:text-primary"}`

    return (
        <PharmacyShell>
            <div className="container py-7 sm:py-10">
                <Breadcrumbs items={[{ label: "Pharmacy", href: "/pharmacy" }, { label: "Categories", href: "/pharmacy#categories" }, { label: name }]} />

                <header className="relative overflow-hidden rounded-3xl px-6 py-8 sm:px-10 sm:py-11" style={{ background: `linear-gradient(120deg, hsl(${h} 45% 18%), hsl(${h} 55% 34%))` }}>
                    <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/10 blur-2xl" />
                    <div className="relative flex items-center justify-between gap-8">
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-white/60">Category</p>
                            <h1 className="mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">{name}</h1>
                            <p className="mt-3 max-w-xl text-sm leading-6 text-white/80">
                                Compare prices and availability across partner pharmacies before you choose.
                            </p>
                            <div className="mt-5 flex flex-wrap gap-2 text-xs font-semibold text-white">
                                {typeof current?.pharmacy_count === "number" && (
                                    <span className="rounded-full bg-white/15 px-3 py-1">{current.pharmacy_count} pharmacies</span>
                                )}
                                {typeof current?.product_count === "number" && (
                                    <span className="rounded-full bg-white/15 px-3 py-1">{current.product_count.toLocaleString()} pharmacy listings</span>
                                )}
                            </div>
                        </div>
                        {covers.length > 0 && (
                            <div className="hidden shrink-0 gap-3 lg:flex" aria-hidden>
                                {covers.map((src, i) => (
                                    <div key={src} className={`h-32 w-32 overflow-hidden rounded-2xl bg-white p-3 shadow-xl ${i === 1 ? "-translate-y-3" : "translate-y-2"}`}>
                                        <img src={src} alt="" className="h-full w-full object-contain" />
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </header>

                {cats.length > 1 && (
                    <nav className="mt-5 flex gap-2 overflow-x-auto pb-2" aria-label="Categories">
                        {cats.map((c) => {
                            const k = categoryKeyOf(c)
                            const Icon = categoryIcon(categoryNameOf(c))
                            const active = k === categoryKey
                            return (
                                <Link key={k} href={`/pharmacy/category/${encodeURIComponent(k)}`} aria-current={active ? "page" : undefined}
                                    className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition ${active ? "border-primary bg-primary text-white" : "border-gray-200 bg-white text-gray-600 hover:border-primary hover:text-primary"}`}>
                                    <Icon className="h-3.5 w-3.5" />{friendlyCategory(categoryNameOf(c))}
                                </Link>
                            )
                        })}
                    </nav>
                )}

                <div className="mt-5 inline-flex gap-2" role="group" aria-label="View">
                    <button type="button" aria-pressed={view === "featured"} onClick={() => setView("featured")} className={`inline-flex items-center gap-2 ${chip(view === "featured")}`}>
                        <ImageIcon className="h-4 w-4" />Photos first
                    </button>
                    <button type="button" aria-pressed={view === "all"} onClick={() => setView("all")} className={`inline-flex items-center gap-2 ${chip(view === "all")}`}>
                        <LayoutGrid className="h-4 w-4" />Full catalogue
                    </button>
                </div>

                {view === "all" ? (
                    <div className="mt-5">
                        <ProductBrowser baseParams={base} showPharmacyFilter emptyTitle={`No products in ${name}`} emptyMessage="This category has no products matching your filters." />
                    </div>
                ) : feed.error && feed.items.length === 0 ? (
                    <div className="mt-6"><ErrorState message={feed.error} onRetry={feed.retry} /></div>
                ) : (
                    <>
                        <div className="mt-4 rounded-2xl border border-gray-100 bg-white p-3 shadow-sm">
                            <div className="flex flex-col gap-3 sm:flex-row">
                                <label className="relative flex-1">
                                    <span className="sr-only">Search in {name}</span>
                                    <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-gray-400" />
                                    <input value={query} onChange={(e) => { setQuery(e.target.value); setCount(STEP) }}
                                        placeholder="Search these products by name or barcode"
                                        className="h-11 w-full rounded-xl border border-gray-200 pl-10 pr-3 text-sm outline-none focus:border-primary" />
                                </label>
                                <select value={sort} onChange={(e) => { setSort(e.target.value as SortKey); setCount(STEP) }} aria-label="Sort products"
                                    className="h-11 rounded-xl border border-gray-200 bg-white px-3 text-sm font-semibold outline-none focus:border-primary">
                                    {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                                </select>
                            </div>
                            <div className="mt-3 flex flex-wrap items-center gap-2">
                                <button type="button" aria-pressed={photosOnly} onClick={() => { setPhotosOnly((v) => !v); setCount(STEP) }} className={chip(photosOnly)}>With photos only</button>
                                <button type="button" aria-pressed={inStock} onClick={() => { setInStock((v) => !v); setCount(STEP) }} className={chip(inStock)}>In stock</button>
                                <button type="button" aria-pressed={compareOnly} onClick={() => { setCompareOnly((v) => !v); setCount(STEP) }} className={chip(compareOnly)}>2+ pharmacies</button>
                                {filtered && (
                                    <button type="button" onClick={reset} className="inline-flex h-10 items-center gap-1 px-2 text-xs font-semibold text-gray-500 hover:text-primary">
                                        <X className="h-3.5 w-3.5" />Clear
                                    </button>
                                )}
                            </div>
                        </div>

                        {!feed.loading && (
                            <p className="mt-4 text-xs text-gray-500" aria-live="polite">
                                Showing {visible.length} of {results.length} matches from the first {sample.length} products loaded ({photoCount} with photos).
                            </p>
                        )}

                        {feed.loading || results.length > 0 ? (
                            <Shelf title={name} eyebrow="Photos first" href="/pharmacy#categories" hrefLabel="All categories"
                                products={visible} loading={feed.loading} limit={feed.loading ? 8 : visible.length} />
                        ) : (
                            <div className="mt-5 rounded-2xl border border-dashed border-gray-200 bg-white p-10 text-center">
                                <p className="text-sm font-bold">No matches here</p>
                                <p className="mt-1 text-xs text-gray-500">Clear the filters, or search the full catalogue.</p>
                                <div className="mt-4 flex justify-center gap-2">
                                    <button type="button" onClick={reset} className={chip(false)}>Clear filters</button>
                                    <button type="button" onClick={() => setView("all")} className={chip(true)}>Full catalogue</button>
                                </div>
                            </div>
                        )}

                        {!feed.loading && results.length > 0 && (
                            <div className="mt-6 text-center">
                                {results.length > count ? (
                                    <button type="button" onClick={() => setCount((c) => c + STEP)} className={chip(false)}>Show more products</button>
                                ) : (
                                    <button type="button" onClick={() => setView("all")} className={chip(false)}>Browse the full catalogue</button>
                                )}
                            </div>
                        )}
                    </>
                )}
            </div>
        </PharmacyShell>
    )
}