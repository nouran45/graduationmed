
"use client"

// app/pharmacy/store/[pharmacyId]/page.tsx

import { Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import Link from "next/link"
import { useParams, useSearchParams } from "next/navigation"
import { useLanguage } from "@/lib/i18n"
import { PharmacyShell, Breadcrumbs } from "@/components/pharmacy/shell"
import { SearchBox } from "@/components/pharmacy/search-box"
import { ProductBrowser } from "@/components/pharmacy/product-browser"
import { Shelf } from "@/components/pharmacy/product-card"
import { CategoryShelf, categoryKeyOf, categoryNameOf } from "@/components/pharmacy/category-shelf"
import { ErrorState } from "@/components/pharmacy/states"
import { fetchDiscounts, fetchProducts, getKnownPharmacies } from "@/lib/pharmacy/api"
import { useAsync } from "@/lib/pharmacy/hooks"
import { useCategories } from "@/lib/pharmacy/use-categories"
import { groupProducts, isFresh, safeDecode, timeAgo } from "@/lib/pharmacy/marketplace"

/**
 * Mounts its children only when they are about to scroll into view.
 * Each CategoryShelf triggers its own product request, so without this
 * six shelves fire six requests at once, most of them for content below the fold.
 */
function LazyMount({
    eager,
    minHeight = 340,
    children,
}: {
    eager?: boolean
    minHeight?: number
    children: ReactNode
}) {
    const ref = useRef<HTMLDivElement>(null)
    const [show, setShow] = useState(!!eager)

    useEffect(() => {
        if (show) return
        const node = ref.current
        if (!node) return

        if (!("IntersectionObserver" in window)) {
            setShow(true)
            return
        }

        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) {
                    setShow(true)
                    observer.disconnect()
                }
            },
            { rootMargin: "800px" },
        )

        observer.observe(node)
        return () => observer.disconnect()
    }, [show])

    return (
        <div ref={ref} style={show ? undefined : { minHeight }}>
            {show ? children : null}
        </div>
    )
}

function Store() {
    const { locale, t } = useLanguage()

    // useLanguage() returns locale, language, and t — not isArabic.
    const isArabic =
        String(locale ?? "").toLowerCase().startsWith("ar") ||
        t("Pharmacy") === "الصيدلية"

    const tr = (english: string, arabic: string) =>
        isArabic ? arabic : english

    const params = useParams<{ pharmacyId: string }>()
    const id = safeDecode(String(params.pharmacyId ?? ""))
    const sp = useSearchParams()
    const category = sp.get("category") ?? ""
    const q = (sp.get("q") ?? "").trim()
    const viewAll = sp.get("view") === "all"

    // Independent requests, all started in the same tick.
    const info = useAsync((s) => fetchProducts({ pharmacy_id: id, limit: 20 }, s), `store-${id}`)
    const cats = useCategories(id)
    const offers = useAsync((s) => fetchDiscounts({ pharmacy_id: id, limit: 12 }, s), `store-deals-${id}`)

    // The pharmacy name is usually already known from earlier visits (localStorage),
    // so the header can render before any network response.
    const [knownName, setKnownName] = useState("")
    useEffect(() => {
        const found = getKnownPharmacies().find((pharmacy) => pharmacy.id === id)?.name
        setKnownName(found && found !== id ? found : "")
    }, [id])

    const name = info.data?.items[0]?.pharmacy_name || knownName || ""
    const displayName = name || tr("Pharmacy", "الصيدلية")

    const total = info.data?.total

    const syncs = (info.data?.items ?? []).map((i) => i.last_synced_at).filter(Boolean) as string[]

    const latest = syncs.length
        ? syncs.reduce((a, b) => (new Date(b) > new Date(a) ? b : a))
        : null

    const base = useMemo(
        () => ({
            pharmacy_id: id,
            category_key: category || undefined,
            q: q || undefined,
        }),
        [id, category, q],
    )

    // Stock filtering already happens in the API layer (rawDiscounts), so
    // no second filter is needed here. Discount presence is still checked.
    const deals = useMemo(
        () => groupProducts(offers.data?.items ?? []).filter((p) => p.maxDiscount),
        [offers.data],
    )

    const list = cats.data ?? []
    const browsing = !!(category || q || viewAll)

    const activeCat = list.find((c) => categoryKeyOf(c) === category)

    const href = (extra = "") => `/pharmacy/store/${encodeURIComponent(id)}${extra}`

    // Only block the page if nothing at all could be loaded.
    const failed = !!info.error && !info.data && !!cats.error && !cats.data

    if (failed) {
        return (
            <div className="container py-10">
                <ErrorState message={info.error as string} onRetry={() => window.location.reload()} />
            </div>
        )
    }

    return (
        <div className="container py-7 sm:py-10">
            <Breadcrumbs
                items={[
                    { label: tr("Pharmacy", "الصيدلية"), href: "/pharmacy" },
                    { label: tr("Pharmacies", "الصيدليات"), href: "/pharmacy#pharmacies" },
                    { label: displayName },
                    ...(activeCat ? [{ label: categoryNameOf(activeCat) }] : []),
                ]}
            />

            <div className="rounded-3xl border border-gray-100 bg-white p-5 sm:p-7">
                <div className="flex flex-wrap items-center gap-4">
                    {name ? (
                        <div
                            className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-2xl font-bold text-primary"
                            aria-hidden
                        >
                            {name.charAt(0).toUpperCase()}
                        </div>
                    ) : (
                        <div className="h-16 w-16 animate-pulse rounded-2xl bg-gray-100" aria-hidden />
                    )}

                    <div className="min-w-0 flex-1">
                        {name ? (
                            <h1 className="truncate text-2xl font-bold tracking-tight sm:text-3xl">{name}</h1>
                        ) : (
                            <div className="h-8 w-56 animate-pulse rounded-lg bg-gray-100" aria-hidden />
                        )}

                        <div className="mt-2 flex min-h-[28px] flex-wrap items-center gap-2 text-xs">
                            {typeof total === "number" && (
                                <span className="rounded-full bg-gray-100 px-3 py-1 font-semibold text-gray-600">
                                    {total.toLocaleString()} {tr("products", "منتج")}
                                </span>
                            )}

                            {info.data ? (
                                <span
                                    className={`rounded-full px-3 py-1 font-semibold ${!latest
                                        ? "bg-gray-100 text-gray-600"
                                        : isFresh(latest)
                                            ? "bg-emerald-50 text-emerald-700"
                                            : "bg-amber-50 text-amber-700"
                                        }`}
                                >
                                    {!latest
                                        ? tr("Inventory sync unknown", "حالة مزامنة المخزون غير معروفة")
                                        : isFresh(latest)
                                            ? `${tr("Inventory up to date · synced", "المخزون محدّث · تمت المزامنة")} ${timeAgo(latest)}`
                                            : `${tr("Inventory may be outdated · synced", "قد يكون المخزون غير محدّث · تمت المزامنة")} ${timeAgo(latest)}`}
                                </span>
                            ) : (
                                <span className="h-6 w-44 animate-pulse rounded-full bg-gray-100" aria-hidden />
                            )}
                        </div>
                    </div>

                    <div className="w-full md:w-96">
                        <SearchBox
                            pharmacyId={id}
                            initialValue={q}
                            placeholder={`${tr("Search in", "ابحث في")} ${name || tr("this pharmacy", "هذه الصيدلية")}…`}
                        />
                    </div>
                </div>
            </div>

            <div
                className="-mx-4 mt-5 flex min-h-[40px] gap-2 overflow-x-auto px-4 pb-1"
                aria-label={tr("Pharmacy categories", "أقسام الصيدلية")}
            >
                <Link
                    href={href()}
                    className={`shrink-0 rounded-full border px-4 py-2 text-xs font-semibold ${!browsing
                        ? "border-primary bg-primary text-white"
                        : "border-gray-200 bg-white text-gray-600 hover:border-primary"
                        }`}
                >
                    {tr("Overview", "نظرة عامة")}
                </Link>

                <Link
                    href={href("?view=all")}
                    className={`shrink-0 rounded-full border px-4 py-2 text-xs font-semibold ${viewAll && !category
                        ? "border-primary bg-primary text-white"
                        : "border-gray-200 bg-white text-gray-600 hover:border-primary"
                        }`}
                >
                    {tr("All products", "كل المنتجات")}
                </Link>

                {cats.loading && list.length === 0
                    ? Array.from({ length: 6 }, (_, index) => (
                        <div
                            key={index}
                            className="h-8 w-24 shrink-0 animate-pulse rounded-full bg-gray-100"
                            aria-hidden
                        />
                    ))
                    : list.map((c) => {
                        const k = categoryKeyOf(c)

                        return (
                            <Link
                                key={k}
                                href={href(`?category=${encodeURIComponent(k)}`)}
                                className={`shrink-0 rounded-full border px-4 py-2 text-xs font-semibold ${k === category
                                    ? "border-primary bg-primary text-white"
                                    : "border-gray-200 bg-white text-gray-600 hover:border-primary"
                                    }`}
                            >
                                {t(categoryNameOf(c))}
                                {typeof c.product_count === "number"
                                    ? ` (${c.product_count.toLocaleString()})`
                                    : ""}
                            </Link>
                        )
                    })}
            </div>

            <div className="mt-6">
                {browsing ? (
                    <>
                        {q && (
                            <p className="mb-4 text-sm text-gray-500">
                                {tr("Results for", "نتائج البحث عن")}{" "}
                                <span className="font-semibold text-secondary">“{q}”</span>{" "}
                                {tr("in this pharmacy.", "في هذه الصيدلية.")}{" "}
                                <Link href={href()} className="font-semibold text-primary hover:underline">
                                    {tr("Clear", "مسح")}
                                </Link>
                            </p>
                        )}

                        <ProductBrowser
                            baseParams={base}
                            emptyTitle={tr(
                                "No products found in this pharmacy",
                                "لم يتم العثور على منتجات في هذه الصيدلية",
                            )}
                            emptyMessage={tr(
                                "Try another category or search term.",
                                "جرّب قسمًا آخر أو كلمة بحث مختلفة.",
                            )}
                        />
                    </>
                ) : (
                    <>
                        <Shelf
                            eyebrow={tr("Offers", "العروض")}
                            title={tr("Offers & discounts", "العروض والخصومات")}
                            products={deals}
                            loading={offers.loading}
                            limit={4}
                            pharmacyId={id}
                        />

                        {/* First two shelves load immediately; the rest only near the viewport. */}
                        {list.slice(0, 6).map((c, index) => (
                            <LazyMount key={categoryKeyOf(c)} eager={index < 2}>
                                <CategoryShelf category={c} pharmacyId={id} />
                            </LazyMount>
                        ))}

                        {!cats.loading && list.length === 0 && (
                            <p className="rounded-2xl border border-dashed border-gray-200 bg-white p-8 text-center text-sm text-gray-500">
                                {tr(
                                    "No categories were returned for this pharmacy.",
                                    "لم يتم العثور على أقسام لهذه الصيدلية.",
                                )}{" "}
                                <Link href={href("?view=all")} className="font-semibold text-primary">
                                    {tr("Browse all products", "تصفح جميع المنتجات")}
                                </Link>
                            </p>
                        )}
                    </>
                )}
            </div>
        </div>
    )
}

export default function StorePage() {
    return (
        <PharmacyShell hideSearch>
            <Suspense
                fallback={
                    <div className="container py-10">
                        <div className="h-64 animate-pulse rounded-2xl bg-gray-200" />
                    </div>
                }
            >
                <Store />
            </Suspense>
        </PharmacyShell>
    )
}
