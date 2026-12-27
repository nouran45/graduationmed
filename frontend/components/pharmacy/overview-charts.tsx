"use client"

import type { ReactNode } from "react"
import { addDays, cairoToday, useExpiry } from "@/lib/pharmacy-expiry"

export type ChartOrder = { status: string; created_at: string }
type ChartCategory = { category_key: string; name?: string; name_ar?: string; product_count?: number }
type Bar = { label: string; value: number; color?: string }

const ORDER_STATUS: Record<string, string> = {
    pending: "قيد الانتظار", confirmed: "تم التأكيد", processing: "قيد التجهيز", ready: "جاهز",
    shipped: "تم الشحن", delivered: "تم التسليم", cancelled: "ملغي", rejected: "مرفوض", completed: "مكتمل",
}

const number = (value: number) => value.toLocaleString("ar-EG")
const weekday = new Intl.DateTimeFormat("ar-EG", { weekday: "short", timeZone: "UTC" })

function Card({ title, note, empty, children }: { title: string; note: string; empty?: string; children: ReactNode }) {
    return (
        <article className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5">
            <h3 className="font-bold">{title}</h3>
            <p className="mt-1 text-xs leading-5 text-slate-500">{note}</p>
            <div className="mt-4 flex min-h-44 flex-1 flex-col justify-center">
                {empty ? <p className="text-center text-sm text-slate-500">{empty}</p> : children}
            </div>
        </article>
    )
}

function Rows({ bars }: { bars: Bar[] }) {
    const max = Math.max(1, ...bars.map(bar => bar.value))
    return (
        <ul className="space-y-3">
            {bars.map(bar => (
                <li key={bar.label} title={`${bar.label}: ${number(bar.value)}`}>
                    <div className="flex justify-between gap-3 text-sm">
                        <span className="truncate text-slate-600">{bar.label}</span>
                        <span className="font-semibold tabular-nums">{number(bar.value)}</span>
                    </div>
                    <div className="mt-1 h-2 rounded bg-slate-100" aria-hidden="true">
                        <div className={`h-2 rounded ${bar.color ?? "bg-primary"}`} style={{ width: `${(bar.value / max) * 100}%` }} />
                    </div>
                </li>
            ))}
        </ul>
    )
}

function Columns({ bars }: { bars: Bar[] }) {
    const max = Math.max(1, ...bars.map(bar => bar.value))
    return (
        <ul className="flex h-44 items-stretch gap-2">
            {bars.map((bar, index) => (
                <li key={index} className="flex flex-1 flex-col items-center gap-1" title={`${bar.label}: ${number(bar.value)}`}>
                    <span className="text-xs font-semibold tabular-nums">{number(bar.value)}</span>
                    <div className="flex w-full flex-1 items-end justify-center border-b border-slate-200" aria-hidden="true">
                        <div className="w-full max-w-6 rounded-t bg-primary" style={{ height: `${(bar.value / max) * 100}%` }} />
                    </div>
                    <span className="text-xs text-slate-500">{bar.label}</span>
                </li>
            ))}
        </ul>
    )
}

export function OverviewCharts({
    preview,
    refreshKey,
    categories,
    orders,
}: {
    preview: boolean
    refreshKey: number
    categories: ChartCategory[]
    orders: ChartOrder[] | null
}) {
    const options = { refreshKey, enabled: !preview }
    const expired = useExpiry("expired", options)
    const week = useExpiry("week", options)
    const month = useExpiry("month", options)
    const quarter = useExpiry("quarter", options)

    const signIn = preview ? "سجّل الدخول لعرض البيانات." : ""

    const expiryResults = [expired, week, month, quarter]
    let expiryBars: Bar[] = []
    if (expired.page && week.page && month.page && quarter.page) {
        expiryBars = [
            { label: "منتهية", value: expired.page.total, color: "bg-red-600" },
            { label: "خلال 7 أيام", value: week.page.total, color: "bg-amber-600" },
            { label: "من 8 إلى 30 يومًا", value: Math.max(0, month.page.total - week.page.total), color: "bg-amber-400" },
            { label: "من 31 إلى 90 يومًا", value: Math.max(0, quarter.page.total - month.page.total), color: "bg-slate-400" },
        ]
    }
    const expiryEmpty = signIn
        || (expiryResults.some(r => r.loading) ? "جارٍ التحميل…"
            : expiryBars.length === 0 ? "تعذر تحميل بيانات الصلاحية."
                : expiryBars.every(bar => bar.value === 0) ? "لا توجد سجلات منتهية أو تنتهي خلال 90 يومًا." : "")

    const categoryBars = categories
        .map(item => ({ label: item.name_ar || item.name || item.category_key, value: item.product_count ?? 0 }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 6)

    const today = cairoToday()
    const orderDays = (orders ?? []).map(order => {
        const date = new Date(order.created_at)
        return Number.isNaN(date.getTime()) ? "" : cairoToday(date)
    })
    const dayBars = Array.from({ length: 7 }, (_, index) => {
        const day = addDays(today, index - 6)
        return { label: weekday.format(Date.parse(day)), value: orderDays.filter(d => d === day).length }
    })

    const statusCounts = new Map<string, number>()
    for (const order of orders ?? []) statusCounts.set(order.status, (statusCounts.get(order.status) ?? 0) + 1)
    const statusBars = [...statusCounts]
        .sort((a, b) => b[1] - a[1])
        .map(([status, value]) => ({ label: ORDER_STATUS[status] ?? status.replaceAll("_", " "), value }))

    const ordersEmpty = signIn || (orders === null ? "بيانات الطلبات غير متاحة بعد." : orders.length === 0 ? "لا توجد طلبات على MediCheck حتى الآن." : "")

    return (
        <section className="mt-6 grid gap-4 lg:grid-cols-2" aria-label="الرسوم البيانية">
            <Card title="الصلاحية حسب المدة" note="عدد سجلات الصلاحية، وليس عدد المنتجات." empty={expiryEmpty}>
                <Rows bars={expiryBars} />
            </Card>
            <Card title="أكبر التصنيفات" note="أعلى 6 تصنيفات حسب عدد المنتجات." empty={signIn || (categoryBars.length === 0 ? "لا توجد تصنيفات لعرضها بعد." : "")}>
                <Rows bars={categoryBars} />
            </Card>
            <Card title="طلبات آخر 7 أيام" note="من أحدث 100 طلب، بتوقيت القاهرة." empty={ordersEmpty}>
                <Columns bars={dayBars} />
            </Card>
            <Card title="حالات الطلبات" note="توزيع أحدث 100 طلب." empty={ordersEmpty}>
                <Rows bars={statusBars} />
            </Card>
        </section>
    )
}