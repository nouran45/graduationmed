
"use client"

import Link from "next/link"
import { useParams } from "next/navigation"
import { useEffect, useState } from "react"
import { PharmacyShell } from "@/components/pharmacy/shell"
import { ApiError } from "@/lib/auth-client"
import { cancelCustomerOrder, formatOrderTotal, getCheckoutTracking } from "@/lib/pharmacy/orders"
import type { CheckoutTracking } from "@/lib/pharmacy/orders"

const statusLabels: Record<string, string> = {
    pending_pharmacy: "Awaiting pharmacy decision",
    pending_send: "Order processing unavailable",
    accepted: "Accepted by pharmacy",
    rejected: "Rejected by pharmacy",
    confirmation_pending: "Confirmation pending",
    confirmed: "Confirmed",
    preparing: "Preparing",
    ready: "Ready for pickup",
    out_for_delivery: "Out for delivery",
    completed: "Completed",
    cancelled: "Cancelled",
}

const receiptDate = new Intl.DateTimeFormat("en-EG", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Cairo",
})

export default function OrderTrackingPage() {
    const { checkoutReference } = useParams<{ checkoutReference: string }>()
    const [tracking, setTracking] = useState<CheckoutTracking | null>(null)
    const [error, setError] = useState("")
    const [cancelError, setCancelError] = useState("")
    const [busyOrder, setBusyOrder] = useState("")

    useEffect(() => {
        const controller = new AbortController()
        setTracking(null)
        setError("")

        async function load() {
            try {
                const result = await getCheckoutTracking(
                    checkoutReference,
                    controller.signal
                )

                if (!controller.signal.aborted) {
                    setTracking(result)
                    setError("")
                }
            } catch (err: unknown) {
                if (controller.signal.aborted) return

                setError(
                    err instanceof ApiError && [404, 422].includes(err.status)
                        ? "Checkout not found."
                        : "Couldn’t load tracking. Refresh to try again."
                )
            }
        }

        void load()

        const timer = window.setInterval(() => void load(), 10000)

        return () => {
            controller.abort()
            window.clearInterval(timer)
        }
    }, [checkoutReference])

    async function cancelOrder(orderReference: string) {
        setBusyOrder(orderReference)
        setCancelError("")

        try {
            await cancelCustomerOrder(orderReference)

            const controller = new AbortController()

            const result = await getCheckoutTracking(
                checkoutReference,
                controller.signal
            )

            setTracking(result)
        } catch (err: unknown) {
            setCancelError(
                err instanceof ApiError
                    ? err.message
                    : "This order could not be cancelled. Refresh and try again."
            )
        } finally {
            setBusyOrder("")
        }
    }

    return (
        <PharmacyShell>
            <main className="container mx-auto max-w-3xl space-y-4 px-4 py-8">

                <h1 className="text-2xl font-bold">Track checkout</h1>

                <Link href="/pharmacy/orders" className="underline">
                    Back to my orders
                </Link>

                {error && <p role="alert">{error}</p>}

                {cancelError && <p role="alert">{cancelError}</p>}

                {!tracking && !error && (
                    <p role="status">Loading tracking…</p>
                )}

                {tracking && (
                    <>
                        <p className="break-all">
                            {tracking.checkout_reference}
                        </p>

                        <p>
                            Original checkout total{" "}
                            {formatOrderTotal(tracking.original_total_piastres)}
                        </p>

                        {tracking.orders.map((order) => {
                            const { cod } = order
                            const isLocal = order.fulfilment_status === "local"

                            return (
                                <section
                                    key={order.order_reference}
                                    className="space-y-2 rounded-xl border bg-white p-4"
                                >
                                    <h2 className="font-semibold">
                                        {order.pharmacy_name}
                                    </h2>

                                    <p className="break-all">
                                        {order.order_reference}
                                    </p>

                                    <p>
                                        {statusLabels[order.status] ?? "Status unavailable"}
                                    </p>

                                    {isLocal &&
                                        order.status === "pending_pharmacy" && (
                                            <p
                                                role="status"
                                                className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900"
                                            >
                                                Your order has been submitted.
                                                The pharmacy will review your
                                                order and accept or reject it.
                                            </p>
                                        )}

                                    {!isLocal &&
                                        order.status === "pending_pharmacy" && (
                                            <p
                                                role="status"
                                                className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900"
                                            >
                                                This older order requires
                                                administrative review.
                                                Please contact the pharmacy
                                                for assistance.
                                            </p>
                                        )}

                                    {order.rejection_message && (
                                        <p role="status">
                                            Pharmacy response:{" "}
                                            {order.rejection_message}
                                        </p>
                                    )}

                                    <p>
                                        Original pharmacy total{" "}
                                        {formatOrderTotal(
                                            order.original_total_piastres
                                        )}
                                    </p>

                                    {cod?.status === "uncollected" &&
                                        cod.amount_due_piastres !== null && (
                                            <p>
                                                Cash due at pickup if fulfilled:{" "}
                                                {formatOrderTotal(
                                                    cod.amount_due_piastres
                                                )}
                                            </p>
                                        )}

                                    {cod?.status === "not_due" && (
                                        <p>No cash due for this order.</p>
                                    )}

                                    {(!cod || cod.status === "unknown") && (
                                        <p>Payment status unavailable.</p>
                                    )}

                                    {isLocal &&
                                        order.status === "pending_pharmacy" && (
                                            <button
                                                type="button"
                                                disabled={
                                                    busyOrder === order.order_reference
                                                }
                                                onClick={() =>
                                                    void cancelOrder(
                                                        order.order_reference
                                                    )
                                                }
                                                className="mt-2 rounded-lg border border-red-300 px-4 py-2 text-sm font-semibold text-red-700 disabled:opacity-50"
                                            >
                                                {busyOrder === order.order_reference
                                                    ? "Cancelling…"
                                                    : "Cancel order"}
                                            </button>
                                        )}

                                    {cod?.status === "collected" && (
                                        <div className="space-y-1 border-t pt-3">
                                            <h3 className="font-semibold">
                                                {cod.receipt_reference
                                                    ? "COD receipt"
                                                    : "Cash collected"}
                                            </h3>

                                            {cod.amount_collected_piastres !== null && (
                                                <p>
                                                    Amount collected:{" "}
                                                    {formatOrderTotal(
                                                        cod.amount_collected_piastres
                                                    )}
                                                </p>
                                            )}

                                            {cod.receipt_reference && (
                                                <p className="break-all">
                                                    Receipt:{" "}
                                                    {cod.receipt_reference}
                                                </p>
                                            )}

                                            {cod.collected_at && (
                                                <p>
                                                    Collected on{" "}
                                                    {receiptDate.format(
                                                        new Date(cod.collected_at)
                                                    )}{" "}
                                                    Cairo time
                                                </p>
                                            )}
                                        </div>
                                    )}
                                </section>
                            )
                        })}
                    </>
                )}
            </main>
        </PharmacyShell>
    )
}
