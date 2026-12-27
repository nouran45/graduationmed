"use client"

import { AlertTriangle, CalendarClock, Clock } from "lucide-react"
import { useExpiry, type ExpiryFilter } from "@/lib/pharmacy-expiry"

const ALERTS = [
    { key: "expired", label: "منتهية الصلاحية", icon: AlertTriangle, tone: "border-red-200 bg-red-50 text-red-800" },
    { key: "week", label: "تنتهي خلال 7 أيام", icon: Clock, tone: "border-amber-300 bg-amber-50 text-amber-900" },
    { key: "month", label: "تنتهي خلال 30 يومًا", icon: CalendarClock, tone: "border-amber-200 bg-white text-amber-800" },
] as const

export function ExpiryAlerts({
    preview,
    refreshKey,
    onSelect,
}: {
    preview: boolean
    refreshKey: number
    onSelect: (filter: ExpiryFilter) => void
}) {
    const options = { refreshKey, enabled: !preview }
    // Each card loads on its own. These are also the tab's first pages, so a click opens instantly.
    const results = {
        expired: useExpiry("expired", options),
        week: useExpiry("week", options),
        month: useExpiry("month", options),
    }
    const list = Object.values(results)
    // Only when all three are zero: check whether any expiry data exists at all.
    const allZero = list.every(result => result.page?.total === 0)
    const all = useExpiry("all", { refreshKey, enabled: !preview && allZero })
    const noData = all.page?.total === 0
    const failed = list.some(result => result.error) || Boolean(all.error)
    const loading = list.some(result => result.loading) || all.loading

    return (
        <section className="mt-7" aria-label="تنبيهات الصلاحية">
            <h2 className="text-lg font-bold">تنبيهات الصلاحية</h2>

            <div className="mt-3 grid gap-4 sm:grid-cols-3">
                {ALERTS.map(({ key, label, icon: Icon, tone }) => (
                    <button
                        key={key}
                        type="button"
                        onClick={() => onSelect(key)}
                        className={`rounded-2xl border p-5 text-start focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${tone}`}
                    >
                        <span className="flex items-center gap-2 text-sm font-semibold">
                            <Icon size={18} aria-hidden="true" />
                            {label}
                        </span>
                        <span className="mt-3 block text-3xl font-bold tabular-nums">
                            {results[key].page && !noData
                                ? results[key].page.total.toLocaleString("ar-EG")
                                : results[key].loading ? "…" : "—"}
                        </span>
                        <span className="mt-1 block text-xs">سجل صلاحية، اضغط للعرض</span>
                    </button>
                ))}
            </div>

            <p role="status" className="mt-3 text-sm text-slate-600">
                {preview
                    ? "سجّل الدخول بحساب صيدلية معتمد لعرض التنبيهات."
                    : failed
                        ? "تعذر تحديث بعض التنبيهات. اضغط «تحديث البيانات» للمحاولة مرة أخرى."
                        : loading
                            ? "جارٍ تحميل التنبيهات…"
                            : noData
                                ? "لا توجد بيانات صلاحية بعد. لا يعني ذلك أن المخزون سليم؛ تأكد من مزامنة تواريخ الصلاحية."
                                : ""}
            </p>
        </section>
    )
}