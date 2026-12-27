"use client"

import { useState } from "react"
import {
    cairoToday,
    addDays,
    daysLeft,
    useExpiry,
    PAGE_SIZE,
    EXPIRY_FILTERS,
    type ExpiryFilter,
    type ExpiryRecord,
} from "@/lib/pharmacy-expiry"

const dateFormat = new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeZone: "UTC" })
const syncFormat = new Intl.DateTimeFormat("ar-EG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Cairo" })
const relative = new Intl.RelativeTimeFormat("ar-EG", { numeric: "auto" })

function status(days: number) {
    if (days < 0) return { label: "منتهي", tone: "bg-red-100 text-red-800" }
    if (days <= 7) return { label: "حرج", tone: "bg-amber-200 text-amber-900" }
    if (days <= 30) return { label: "قريب الانتهاء", tone: "bg-amber-50 text-amber-800" }
    return { label: "صالح", tone: "bg-emerald-50 text-emerald-800" }
}

// Shown only in the development preview, and labelled as sample data.
function sampleRows(): ExpiryRecord[] {
    const today = cairoToday()
    return [-3, 5, 22, 90].map((offset, i) => ({
        expiry_record_id: i + 1,
        source_record_id: 200 + i,
        expiry_date: addDays(today, offset),
        synced_at: null,
        product_id: i + 1,
        product_name: `Sample product ${i + 1}`,
        product_name_ar: `منتج تجريبي ${i + 1}`,
        barcode: null,
        price: 25.5,
        category_name: null,
        category_name_ar: "أقراص",
        quantity_packs: 12,
    }))
}

export function OwnerExpiry({
    preview,
    initialFilter = "month",
    refreshKey = 0,
}: {
    preview: boolean
    initialFilter?: ExpiryFilter
    refreshKey?: number
}) {
    const [filter, setFilter] = useState<ExpiryFilter>(initialFilter)
    const [query, setQuery] = useState("")
    const [search, setSearch] = useState("")
    const [offset, setOffset] = useState(0)

    const { page, error, loading, retry } = useExpiry(filter, { q: search, offset, refreshKey, enabled: !preview })
    const samples = preview
        ? sampleRows().filter(row => {
            const days = daysLeft(row.expiry_date)
            if (filter === "expired") return days < 0
            if (filter === "week") return days >= 0 && days <= 7
            if (filter === "month") return days >= 0 && days <= 30
            return true
        })
        : []
    const rows = preview ? samples : page?.items ?? []
    const total = preview ? rows.length : page?.total ?? 0

    return (
        <section className="mt-7 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
            <h2 className="text-xl font-semibold">صلاحية المنتجات</h2>
            <p className="mt-1 text-sm leading-6 text-slate-500">
                كل صف هو سجل صلاحية من المخزن الرئيسي. رصيد المنتج يتكرر في كل سجل له، فلا تجمع العبوات.
            </p>

            {preview && (
                <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">بيانات تجريبية للمعاينة فقط.</p>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1" role="group" aria-label="تصفية حسب تاريخ الانتهاء">
                    {EXPIRY_FILTERS.map(({ key, label }) => (
                        <button
                            key={key}
                            type="button"
                            aria-pressed={filter === key}
                            onClick={() => { setFilter(key); setOffset(0) }}
                            className={`rounded-lg px-3 py-2 text-sm font-semibold ${filter === key ? "bg-white text-secondary shadow-sm" : "text-slate-600"}`}
                        >
                            {label}
                        </button>
                    ))}
                </div>

                {!preview && (
                    <form className="flex gap-2" onSubmit={e => { e.preventDefault(); setSearch(query.trim()); setOffset(0) }}>
                        <input
                            value={query}
                            onChange={e => setQuery(e.target.value)}
                            maxLength={200}
                            aria-label="البحث بالاسم أو الباركود"
                            placeholder="الاسم أو الباركود"
                            className="w-48 rounded-lg border px-3 py-2 text-sm"
                        />
                        <button className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white">بحث</button>
                    </form>
                )}
            </div>

            {error && (
                <div role="alert" className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-800">
                    <p>{error}{page ? " البيانات المعروضة قد تكون قديمة." : ""}</p>
                    <button type="button" onClick={retry} className="mt-2 font-semibold underline">إعادة المحاولة</button>
                </div>
            )}

            {(!error || page) && (
                <div className="mt-5 overflow-x-auto" aria-busy={loading}>
                    <table className="w-full min-w-[760px] text-start text-sm">
                        <thead className="border-b text-slate-500">
                            <tr>
                                {["المنتج", "الباركود", "التصنيف", "تاريخ الانتهاء", "المتبقي", "رصيد المنتج (عبوة)", "السعر (جنيه)", "الحالة"].map(heading => (
                                    <th key={heading} scope="col" className="px-2 py-3 text-start font-medium">{heading}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {loading && Array.from({ length: 5 }, (_, i) => (
                                <tr key={i} className="border-b">
                                    <td colSpan={8} className="px-2 py-4">
                                        <div className="h-5 rounded bg-slate-100 motion-safe:animate-pulse" />
                                    </td>
                                </tr>
                            ))}
                            {rows.map(row => {
                                const days = daysLeft(row.expiry_date)
                                const { label, tone } = status(days)
                                return (
                                    <tr key={row.expiry_record_id} className="border-b last:border-0">
                                        <td className="px-2 py-4 font-medium">
                                            <span dir="auto">{row.product_name_ar?.trim() || row.product_name?.trim() || "منتج بدون اسم"}</span>
                                            <span className="mt-1 block text-xs font-normal text-slate-500">سجل رقم {row.source_record_id}</span>
                                        </td>
                                        <td className="px-2 tabular-nums" dir="ltr">{row.barcode || "—"}</td>
                                        <td className="px-2">{row.category_name_ar || row.category_name || "—"}</td>
                                        <td className="px-2 whitespace-nowrap">{dateFormat.format(Date.parse(row.expiry_date))}</td>
                                        <td className="px-2 whitespace-nowrap">{relative.format(days, "day")}</td>
                                        <td className="px-2 tabular-nums">{row.quantity_packs != null ? Number(row.quantity_packs).toLocaleString("ar-EG") : "—"}</td>
                                        <td className="px-2 tabular-nums">{row.price != null ? Number(row.price).toFixed(2) : "—"}</td>
                                        <td className="px-2">
                                            <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${tone}`}>{label}</span>
                                        </td>
                                    </tr>
                                )
                            })}
                        </tbody>
                    </table>
                </div>
            )}

            {!loading && !error && rows.length === 0 && (
                <p className="py-6 text-sm text-slate-500">
                    {search
                        ? "لا توجد نتائج لهذا البحث."
                        : filter === "all"
                            ? "لا توجد سجلات صلاحية. تأكد من اكتمال مزامنة تواريخ الصلاحية."
                            : "لا توجد سجلات في هذه الفترة."}
                </p>
            )}

            {!preview && total > 0 && (
                <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
                    <button type="button" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))} className="rounded-lg border px-3 py-2 disabled:opacity-40">السابق</button>
                    <button type="button" disabled={offset + PAGE_SIZE >= total} onClick={() => setOffset(offset + PAGE_SIZE)} className="rounded-lg border px-3 py-2 disabled:opacity-40">التالي</button>
                    <span className="text-slate-500">{total.toLocaleString("ar-EG")} سجل</span>
                    {rows[0]?.synced_at && (
                        <span className="text-slate-500">مزامنة أول سجل معروض: {syncFormat.format(new Date(rows[0].synced_at))}</span>
                    )}
                </div>
            )}
        </section>
    )
}