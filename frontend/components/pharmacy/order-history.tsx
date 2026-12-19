"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { apiJson } from "@/lib/auth-client"
import { Package, RefreshCw, ArrowRight } from "lucide-react"
import { useLanguage } from "@/lib/i18n"

type Checkout = {
    checkout_reference: string
    created_at: string
    currency: string
    original_total_piastres: number
}

type PharmacyOrder = {
    order_reference: string
    pharmacy_name: string
    status: string
    original_total_piastres: number
    rejection_message?: string | null
    cod?: {
        status: string
        amount_due_piastres?: number | null
    } | null
}

type Row = Checkout & { orders: PharmacyOrder[] | null }

const PAGE = 50
const REFRESH_MS = 30000
const FINAL = ["completed", "rejected", "cancelled"]

const LABELS: Record<string, string> = {
    pending_pharmacy: "Waiting for pharmacy",
    accepted: "Accepted",
    preparing: "Preparing",
    ready: "Ready",
    out_for_delivery: "Out for delivery",
    completed: "Completed",
    rejected: "Rejected",
    cancelled: "Cancelled",
}

const money = (piastres: number, currency: string, locale: string) =>
    (piastres / 100).toLocaleString(locale, {
        style: "currency",
        currency,
    })

// MongoDB dates can arrive without a timezone; they are UTC.
const when = (value: string, locale: string) =>
    new Date(/(Z|[+-]\d\d:?\d\d)$/.test(value) ? value : `${value}Z`)
        .toLocaleString(locale, {
            dateStyle: "medium",
            timeStyle: "short",
            timeZone: "Africa/Cairo",
        })

const isCurrent = (row: Row) =>
    !row.orders?.length || row.orders.some((o) => !FINAL.includes(o.status))

async function loadCheckouts(signal: AbortSignal) {
    // The current backend endpoint supports limit (maximum 50), not skip.
    return apiJson<Checkout[]>(`/api/checkout/history?limit=${PAGE}`, {
        signal,
        cache: "no-store",
    })
}

async function loadTracking(
    items: Checkout[],
    signal: AbortSignal,
): Promise<Row[]> {
    const rows: Row[] = []

    for (let i = 0; i < items.length; i += 5) {
        rows.push(
            ...await Promise.all(
                items.slice(i, i + 5).map(async (item) => {
                    try {
                        const result = await apiJson<{ orders: PharmacyOrder[] }>(
                            `/api/checkout/${encodeURIComponent(item.checkout_reference)}/tracking`,
                            { signal, cache: "no-store" },
                        )

                        return { ...item, orders: result.orders }
                    } catch (error) {
                        if (signal.aborted) throw error
                        return { ...item, orders: null }
                    }
                }),
            ),
        )
    }

    return rows
}

function Progress({ status }: { status: string }) {
    const { t } = useLanguage()

    if (status === "rejected" || status === "cancelled") return null

    const steps = [
        "pending_pharmacy",
        "accepted",
        "preparing",
        "ready",
        ...(status === "out_for_delivery" ? ["out_for_delivery"] : []),
        "completed",
    ]

    const current = steps.indexOf(status)

    if (current < 0) return null

    return (
        <ol className="mt-4 grid grid-cols-2 gap-2 sm:flex">
            {steps.map((step, i) => (
                <li
                    key={step}
                    aria-current={i === current ? "step" : undefined}
                    className={`flex-1 border-t-4 pt-2 text-xs ${i <= current
                            ? "border-emerald-600 text-emerald-800"
                            : "border-slate-200 text-slate-500"
                        } ${i === current ? "font-bold" : ""}`}
                >
                    {i === 0 ? t("Placed") : t(LABELS[step])}
                </li>
            ))}
        </ol>
    )
}

export default function OrderHistory() {
    const { language, t } = useLanguage()
    const displayLocale = language === "ar" ? "ar-EG" : "en-EG"
    const formatCount = (value: number) => new Intl.NumberFormat(displayLocale).format(value)

    const [rows, setRows] = useState<Row[] | null>(null)
    const [error, setError] = useState("")
    const [tab, setTab] = useState<"current" | "past">("current")
    const [busy, setBusy] = useState("")
    const [version, setVersion] = useState(0)

    const known = useRef<Row[]>([])

    const refresh = useCallback(() => setVersion((n) => n + 1), [])

    useEffect(() => {
        const controller = new AbortController()

            ; (async () => {
                try {
                    const checkouts = await loadCheckouts(controller.signal)

                    // Finished orders never change, so reuse them.
                    const done = new Map(
                        known.current
                            .filter((r) => !isCurrent(r))
                            .map((r) => [r.checkout_reference, r]),
                    )

                    const fresh = await loadTracking(
                        checkouts.filter(
                            (c) => !done.has(c.checkout_reference),
                        ),
                        controller.signal,
                    )

                    const byRef = new Map(
                        fresh.map((r) => [r.checkout_reference, r]),
                    )

                    const next = checkouts.map(
                        (c) =>
                            done.get(c.checkout_reference) ??
                            byRef.get(c.checkout_reference)!,
                    )

                    if (controller.signal.aborted) return

                    known.current = next
                    setRows(next)
                    setError("")
                } catch (e) {
                    if (!controller.signal.aborted) {
                        setError(
                            e instanceof Error
                                ? e.message
                                : t("Unable to load your orders"),
                        )
                    }
                }
            })()

        return () => controller.abort()
    }, [version, t])

    useEffect(() => {
        const timer = setInterval(() => {
            if (!document.hidden && !busy) refresh()
        }, REFRESH_MS)

        return () => clearInterval(timer)
    }, [refresh, busy])

    async function cancel(reference: string) {
        setBusy(reference)
        setError("")

        try {
            await apiJson(
                `/api/checkout/orders/${encodeURIComponent(reference)}/cancel`,
                { method: "POST" },
            )
        } catch (e) {
            setError(
                e instanceof Error
                    ? e.message
                    : t("Unable to cancel this order"),
            )
        } finally {
            setBusy("")
            refresh()
        }
    }

    const current = rows?.filter(isCurrent) ?? []
    const past = rows?.filter((r) => !isCurrent(r)) ?? []
    const shown = tab === "current" ? current : past

    return (
        <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <p className="text-xs font-bold uppercase tracking-widest text-emerald-700">
                        {t("Order tracking")}
                    </p>

                    <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#082C52]">
                        {t("Your orders")}
                    </h2>

                    <p className="mt-1 text-sm text-slate-500">
                        {t("Follow pharmacy decisions and fulfillment.")}
                    </p>
                </div>

                <button
                    type="button"
                    onClick={refresh}
                    disabled={!!busy}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold disabled:opacity-50"
                >
                    <RefreshCw className="h-4 w-4" />
                    {t("Refresh")}
                </button>
            </div>

            <div
                className="flex w-fit gap-1 rounded-xl bg-slate-100 p-1"
                aria-label={t("Filter orders")}
            >
                {(["current", "past"] as const).map((value) => (
                    <button
                        key={value}
                        type="button"
                        aria-pressed={tab === value}
                        onClick={() => setTab(value)}
                        className={`rounded-lg px-4 py-2 text-sm font-semibold ${tab === value
                                ? "bg-white text-emerald-800 shadow-sm"
                                : "text-slate-600"
                            }`}
                    >
                        {value === "current" ? t("Current") : t("Past")}
                        {rows
                            ? <bdi dir="ltr"> ({formatCount(value === "current" ? current.length : past.length)})</bdi>
                            : ""}
                    </button>
                ))}
            </div>

            {error && (
                <p
                    role="alert"
                    className="rounded-xl bg-red-50 p-3 text-sm text-red-800"
                >
                    {t(error)}
                </p>
            )}

            {!rows ? (
                !error && (
                    <p role="status" className="py-8 text-sm text-slate-500">
                        {t("Loading your orders…")}
                    </p>
                )
            ) : !shown.length ? (
                <div className="rounded-2xl border border-dashed border-slate-200 py-12 text-center">
                    <Package className="mx-auto h-10 w-10 text-slate-400" />

                    <h3 className="mt-3 font-semibold text-[#082C52]">
                        {tab === "current"
                            ? t("No current orders")
                            : t("No past orders")}
                    </h3>

                    <p className="mt-1 text-sm text-slate-500">
                        {tab === "current"
                            ? t("Your active checkouts will appear here.")
                            : t("Completed, cancelled and rejected orders appear here.")}
                    </p>

                    <Link
                        href="/pharmacy"
                        className="mt-4 inline-block text-sm font-semibold text-emerald-700"
                    >
                        {t("Explore pharmacy")}
                    </Link>
                </div>
            ) : (
                shown.map((row) => (
                    <article
                        key={row.checkout_reference}
                        className="overflow-hidden rounded-2xl border border-slate-200"
                    >
                        <header className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-4">
                            <div className="min-w-0">
                                <h3 className="font-semibold text-[#082C52]">
                                    <bdi dir="auto">{when(row.created_at, displayLocale)}</bdi>
                                </h3>

                                <p className="mt-1 break-all text-xs text-slate-500">
                                    <bdi dir="ltr">{row.checkout_reference}</bdi>
                                </p>
                            </div>

                            <div className="text-right">
                                <p className="text-xs text-slate-500">
                                    {t("Original total")}
                                </p>

                                <p className="font-bold tabular-nums text-[#082C52]">
                                    <bdi dir="auto">{money(
                                        row.original_total_piastres,
                                        row.currency,
                                        displayLocale,
                                    )}</bdi>
                                </p>
                            </div>
                        </header>

                        <div className="divide-y divide-slate-100 px-4">
                            {!row.orders?.length ? (
                                <p
                                    role="status"
                                    className="py-4 text-sm text-slate-600"
                                >
                                    {t("Tracking is unavailable right now. Press Refresh to try again.")}
                                </p>
                            ) : (
                                row.orders.map((order) => (
                                    <div
                                        key={order.order_reference}
                                        className="py-4"
                                    >
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <strong dir="auto" className="text-[#082C52]">
                                                {order.pharmacy_name}
                                            </strong>

                                            <span
                                                className={`rounded-full px-3 py-1 text-xs font-semibold ${order.status === "completed"
                                                        ? "bg-emerald-50 text-emerald-800"
                                                        : ["rejected", "cancelled"].includes(order.status)
                                                            ? "bg-slate-100 text-slate-600"
                                                            : "bg-amber-50 text-amber-800"
                                                    }`}
                                            >
                                                {t(
                                                    LABELS[order.status] ??
                                                    order.status.replaceAll("_", " "),
                                                )}
                                            </span>
                                        </div>

                                        <p className="mt-2 text-sm text-slate-600">
                                            <bdi dir="auto">{money(
                                                order.original_total_piastres,
                                                row.currency,
                                                displayLocale,
                                            )}</bdi>

                                            {order.cod?.status === "collected" &&
                                                ` · ${t("Paid in cash")}`}

                                            {order.cod?.status === "uncollected" &&
                                                ` · ${t("Cash due")}`}
                                        </p>

                                        <Progress status={order.status} />

                                        {order.rejection_message && (
                                            <p dir="auto" className="mt-3 text-sm text-slate-600">
                                                {t(order.rejection_message)}
                                            </p>
                                        )}

                                        {order.status === "pending_pharmacy" && (
                                            <button
                                                type="button"
                                                disabled={!!busy}
                                                onClick={() => {
                                                    if (
                                                        window.confirm(
                                                            t("Cancel this order?"),
                                                        )
                                                    ) {
                                                        void cancel(order.order_reference)
                                                    }
                                                }}
                                                className="mt-3 rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 disabled:opacity-50"
                                            >
                                                {busy === order.order_reference
                                                    ? t("Cancelling…")
                                                    : t("Cancel order")}
                                            </button>
                                        )}
                                    </div>
                                ))
                            )}
                        </div>

                        <footer className="border-t border-slate-100 p-4">
                            <Link
                                href={`/pharmacy/orders/${encodeURIComponent(row.checkout_reference)}`}
                                className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-700"
                            >
                                {t("View order details")}
                                <ArrowRight className={language === "ar" ? "h-4 w-4 rotate-180" : "h-4 w-4"} />
                            </Link>
                        </footer>
                    </article>
                ))
            )}

            <p className="text-xs text-slate-500">
                {t("Showing up to {n} recent checkouts. Statuses refresh every 30 seconds while this page is visible.", {
                    n: PAGE,
                })}
            </p>
        </section>
    )
}