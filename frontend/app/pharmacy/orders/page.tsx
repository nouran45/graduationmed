"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { PharmacyShell } from "@/components/pharmacy/shell"
import { formatOrderTotal, getCheckoutHistory } from "@/lib/pharmacy/orders"
import type { CheckoutHistoryItem } from "@/lib/pharmacy/orders"

const checkoutDate = new Intl.DateTimeFormat("en-EG", {
    dateStyle: "medium",
    timeZone: "Africa/Cairo",
})

export default function OrderHistoryPage() {
    const [history, setHistory] = useState<CheckoutHistoryItem[] | null>(null)
    const [failed, setFailed] = useState(false)

    useEffect(() => {
        const controller = new AbortController()
        getCheckoutHistory(controller.signal)
            .then((result) => {
                if (!controller.signal.aborted) setHistory(result)
            })
            .catch(() => {
                if (!controller.signal.aborted) setFailed(true)
            })
        return () => controller.abort()
    }, [])

    return (
        <PharmacyShell>
            <main className="container mx-auto max-w-3xl space-y-4 px-4 py-8">
                <h1 className="text-2xl font-bold">My orders</h1>
                <Link href="/pharmacy" className="underline">Continue browsing</Link>

                {failed && <p role="alert">Couldn’t load your orders. Refresh to try again.</p>}
                {!history && !failed && <p role="status">Loading your orders…</p>}
                {history?.length === 0 && <p>You haven’t placed any orders yet.</p>}

                {history && history.length > 0 && (
                    <ul className="divide-y rounded-xl border bg-white">
                        {history.map((checkout) => (
                            <li key={checkout.checkout_reference}>
                                <Link
                                    href={`/pharmacy/orders/${encodeURIComponent(checkout.checkout_reference)}`}
                                    className="block space-y-1 p-4 hover:bg-gray-50 focus-visible:outline"
                                >
                                    <p className="break-all font-semibold">{checkout.checkout_reference}</p>
                                    <p>{checkoutDate.format(new Date(checkout.created_at))}</p>
                                    <p>Original total {formatOrderTotal(checkout.original_total_piastres)}</p>
                                </Link>
                            </li>
                        ))}
                    </ul>
                )}
            </main>
        </PharmacyShell>
    )
}