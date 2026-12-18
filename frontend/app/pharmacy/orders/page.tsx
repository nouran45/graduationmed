
"use client"

import Link from "next/link"
import { useLanguage } from "@/lib/i18n"
import { useCallback, useEffect, useState } from "react"
import {
    ArrowRight,
    CalendarDays,
    CheckCircle2,
    ClipboardList,
    Package,
    RefreshCw,
    ShoppingBag,
} from "lucide-react"

import { PharmacyShell } from "@/components/pharmacy/shell"
import {
    formatOrderTotal,
    getCheckoutHistory,
} from "@/lib/pharmacy/orders"
import type { CheckoutHistoryItem } from "@/lib/pharmacy/orders"

const checkoutDate = (locale: string) =>
    new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "Africa/Cairo" })

export default function OrderHistoryPage() {
    const { locale, t } = useLanguage()
    const [history, setHistory] = useState<CheckoutHistoryItem[] | null>(null)
    const [failed, setFailed] = useState(false)
    const [refreshing, setRefreshing] = useState(false)

    const loadHistory = useCallback(async (signal?: AbortSignal) => {
        try {
            setFailed(false)

            // getCheckoutHistory requires a non-optional AbortSignal.
            const controller = signal ? null : new AbortController()
            const activeSignal = signal ?? controller!.signal

            const result = await getCheckoutHistory(activeSignal)

            if (!activeSignal.aborted) {
                setHistory(result)
            }
        } catch {
            if (!signal?.aborted) {
                setFailed(true)
            }
        }
    }, [])

    useEffect(() => {
        const controller = new AbortController()
        void loadHistory(controller.signal)

        return () => controller.abort()
    }, [loadHistory])

    async function handleRefresh() {
        setRefreshing(true)
        await loadHistory()
        setRefreshing(false)
    }

    return (
        <PharmacyShell>
            <main className="min-h-screen bg-[#f6f8fb] text-secondary">
                <div className="mx-auto w-full max-w-5xl space-y-7 px-4 py-7 sm:px-6 lg:py-10">

                    {/* Header */}
                    <section className="space-y-5">
                        <Link
                            href="/pharmacy"
                            className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 transition hover:text-primary"
                        >
                            <ArrowRight className="h-4 w-4 rotate-180 rtl:rotate-0" />
                            {t("Continue browsing")}
                        </Link>

                        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
                            <div className="flex items-start gap-4">
                                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                                    <ClipboardList className="h-6 w-6" />
                                </div>

                                <div>
                                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">
                                        {t("Your account")}
                                    </p>
                                    <h1 className="mt-1 text-2xl font-bold tracking-tight text-secondary sm:text-3xl">
                                        {t("My orders")}
                                    </h1>
                                    <p className="mt-1 max-w-xl text-sm leading-6 text-slate-500">
                                        {t("View your previous checkouts and follow the progress of your pharmacy orders.")}
                                    </p>
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={handleRefresh}
                                disabled={refreshing}
                                className="inline-flex h-10 items-center justify-center gap-2 self-start rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-secondary shadow-sm transition hover:border-primary/30 hover:bg-primary/5 hover:text-primary disabled:cursor-not-allowed disabled:opacity-60 sm:self-auto"
                            >
                                <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
                                {t("Refresh")}
                            </button>
                        </div>
                    </section>

                    {/* History count */}
                    {history && history.length > 0 && (
                        <section className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm">
                            <div className="flex items-center gap-3">
                                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-50 text-slate-600">
                                    <ShoppingBag className="h-5 w-5" />
                                </div>
                                <div>
                                    <p className="text-sm font-semibold text-secondary">
                                        {t("Order history")}
                                    </p>
                                    <p className="mt-0.5 text-xs text-slate-500">
                                        {t("Your previous checkouts")}
                                    </p>
                                </div>
                            </div>

                            <span className="rounded-full bg-primary/10 px-3 py-1.5 text-sm font-semibold text-primary">
                                {t(history.length === 1 ? "{n} order" : "{n} orders", { n: history.length })}
                            </span>
                        </section>
                    )}

                    {/* Loading */}
                    {!history && !failed && (
                        <div className="space-y-3" role="status" aria-live="polite">
                            <p className="text-sm text-slate-500">{t("Loading your orders…")}</p>

                            {[1, 2, 3].map((item) => (
                                <div
                                    key={item}
                                    className="animate-pulse rounded-xl border border-slate-200 bg-white p-5"
                                >
                                    <div className="h-4 w-40 rounded bg-slate-100" />
                                    <div className="mt-4 h-3 w-28 rounded bg-slate-100" />
                                    <div className="mt-5 h-9 w-32 rounded-lg bg-slate-100" />
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Error */}
                    {failed && (
                        <section
                            role="alert"
                            className="rounded-xl border border-red-200 bg-white p-6 shadow-sm"
                        >
                            <div className="flex items-start gap-3">
                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600">
                                    <RefreshCw className="h-5 w-5" />
                                </div>

                                <div className="flex-1">
                                    <h2 className="font-semibold text-secondary">
                                        {t("Unable to load your orders")}
                                    </h2>
                                    <p className="mt-1 text-sm leading-6 text-slate-500">
                                        {t("Something went wrong while retrieving your order history. Please try again.")}
                                    </p>

                                    <button
                                        type="button"
                                        onClick={handleRefresh}
                                        disabled={refreshing}
                                        className="mt-4 inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-60"
                                    >
                                        <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
                                        {t("Try again")}
                                    </button>
                                </div>
                            </div>
                        </section>
                    )}

                    {/* Empty state */}
                    {history?.length === 0 && (
                        <section className="rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center shadow-sm">
                            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                                <Package className="h-8 w-8" />
                            </div>

                            <h2 className="mt-5 text-lg font-bold text-secondary">
                                {t("No orders yet")}
                            </h2>
                            <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-500">
                                {t("Your checkouts will appear here. Browse the pharmacy catalogue to find the products you need.")}
                            </p>

                            <Link
                                href="/pharmacy"
                                className="mt-6 inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-5 py-3 text-sm font-semibold text-white transition hover:opacity-90"
                            >
                                {t("Browse pharmacy")}
                                <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                            </Link>
                        </section>
                    )}

                    {/* Orders */}
                    {history && history.length > 0 && (
                        <section className="space-y-3" aria-label={t("Your order history")}>
                            {history.map((checkout, index) => (
                                <article
                                    key={checkout.checkout_reference}
                                    className="group overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition duration-200 hover:border-primary/30 hover:shadow-md motion-safe:animate-[orderFadeIn_350ms_ease-out_both]"
                                    style={{
                                        animationDelay: `${Math.min(index * 60, 300)}ms`,
                                    }}
                                >
                                    <div className="p-5 sm:p-6">
                                        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                                            <div className="min-w-0 flex-1">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className="inline-flex items-center gap-1.5 rounded-md bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
                                                        <Package className="h-3.5 w-3.5" />
                                                        {t("Checkout")}
                                                    </span>

                                                    <span className="text-xs text-slate-400">
                                                        #{checkout.checkout_reference}
                                                    </span>
                                                </div>

                                                <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
                                                    <div className="flex items-center gap-2 text-sm text-slate-500">
                                                        <CalendarDays className="h-4 w-4 text-slate-400" />
                                                        <span>
                                                            {checkoutDate(locale).format(new Date(checkout.created_at))}
                                                        </span>
                                                    </div>

                                                    <div>
                                                        <p className="text-xs text-slate-400">
                                                            {t("Original total")}
                                                        </p>
                                                        <p className="mt-0.5 text-base font-bold text-secondary">
                                                            {formatOrderTotal(checkout.original_total_piastres)}
                                                        </p>
                                                    </div>
                                                </div>
                                            </div>

                                            <Link
                                                href={`/pharmacy/orders/${encodeURIComponent(checkout.checkout_reference)}`}
                                                className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-white transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                                            >
                                                {t("Track order")}
                                                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5 rtl:rotate-180" />
                                            </Link>
                                        </div>
                                    </div>

                                    <div className="h-px bg-slate-100" />

                                    <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50/70 px-5 py-3 sm:px-6">
                                        <p className="flex items-center gap-2 text-xs text-slate-500">
                                            <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
                                            {t("Your checkout details are available")}
                                        </p>

                                        <Link
                                            href={`/pharmacy/orders/${encodeURIComponent(checkout.checkout_reference)}`}
                                            className="inline-flex items-center gap-1 text-xs font-semibold text-primary transition hover:opacity-75"
                                        >
                                            {t("View order details")}
                                            <ArrowRight className="h-3.5 w-3.5 rtl:rotate-180" />
                                        </Link>
                                    </div>
                                </article>
                            ))}
                        </section>
                    )}

                    {history && history.length > 0 && (
                        <p className="flex items-center justify-center gap-2 pt-2 text-center text-xs text-slate-400">
                            <Package className="h-3.5 w-3.5" />
                            {t("Select an order to view its pharmacy tracking details.")}
                        </p>
                    )}
                </div>
            </main>

            <style jsx global>{`
                @keyframes orderFadeIn {
                    from {
                        opacity: 0;
                        transform: translateY(8px);
                    }
                    to {
                        opacity: 1;
                        transform: translateY(0);
                    }
                }

                @media (prefers-reduced-motion: reduce) {
                    *, *::before, *::after {
                        animation-duration: 0.01ms !important;
                        animation-iteration-count: 1 !important;
                        scroll-behavior: auto !important;
                        transition-duration: 0.01ms !important;
                    }
                }
            `}</style>
        </PharmacyShell>
    )
}
