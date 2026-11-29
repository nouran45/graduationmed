"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { PharmacyShell } from "@/components/pharmacy/shell"
import { ApiError } from "@/lib/auth-client"
import { getCart } from "@/lib/pharmacy/cart"
import { requestCheckoutReview } from "@/lib/pharmacy/checkout"
import type { CheckoutReview } from "@/lib/pharmacy/checkout"

const money = new Intl.NumberFormat("en-EG", {
    style: "currency",
    currency: "EGP",
})

function formatPrice(piastres: number): string {
    return money.format(piastres / 100)
}

type ReviewState =
    | { kind: "loading" }
    | { kind: "empty" }
    | { kind: "error"; message: string }
    | { kind: "loaded"; review: CheckoutReview }

export default function CheckoutPage() {
    const [state, setState] = useState<ReviewState>({ kind: "loading" })
    const [attempt, setAttempt] = useState(0)

    useEffect(() => {
        const controller = new AbortController()

        async function loadReview() {
            try {
                const cart = await getCart()
                if (controller.signal.aborted) return

                if (cart.lines.length === 0) {
                    setState({ kind: "empty" })
                    return
                }

                const review = await requestCheckoutReview(cart.revision, controller.signal)
                if (!controller.signal.aborted) {
                    setState({ kind: "loaded", review })
                }
            } catch (error) {
                if (controller.signal.aborted) return

                setState({
                    kind: "error",
                    message: error instanceof ApiError && error.status === 409
                        ? "Your cart changed while we were checking it. Check again."
                        : "We couldn’t load your checkout review. Try again shortly.",
                })
            }
        }

        void loadReview()
        return () => controller.abort()
    }, [attempt])

    function refreshReview() {
        setState({ kind: "loading" })
        setAttempt((previous) => previous + 1)
    }

    return (
        <PharmacyShell>
            <main className="container mx-auto max-w-3xl space-y-5 px-4 py-8">
                <h1 className="text-2xl font-bold">Review checkout</h1>
                <Link href="/pharmacy/cart" className="underline">
                    Back to cart
                </Link>

                {state.kind === "loading" && (
                    <p role="status">Checking your pharmacy offers…</p>
                )}
                {state.kind === "empty" && <p>Your cart is empty.</p>}
                {state.kind === "error" && <p role="alert">{state.message}</p>}

                {state.kind === "loaded" && (
                    <>
                        {state.review.status === "blocked" && (
                            <p role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-950">
                                Checkout can’t continue. Review the issues below or return to your cart.
                            </p>
                        )}

                        {state.review.groups.map((group) => (
                            <section key={group.pharmacy_id} className="space-y-3 rounded-xl border bg-white p-4">
                                <h2 className="text-lg font-semibold">{group.pharmacy_name}</h2>

                                <ul className="divide-y">
                                    {group.lines.map((line) => (
                                        <li key={line.product_id} className="space-y-1 py-3">
                                            <p className="font-medium">{line.product_name}</p>
                                            <p>Quantity: {line.quantity}</p>
                                            <p>
                                                {line.current_unit_price_piastres === null
                                                    ? "Current price unavailable"
                                                    : `${formatPrice(line.current_unit_price_piastres)} per pack`}
                                            </p>
                                            {line.current_unit_price_piastres !== null &&
                                                line.current_unit_price_piastres !== line.cart_unit_price_piastres && (
                                                    <p className="text-sm text-amber-900">
                                                        Price changed from {formatPrice(line.cart_unit_price_piastres)} per pack.
                                                    </p>
                                                )}
                                        </li>
                                    ))}
                                </ul>

                                {group.subtotal_piastres !== null && (
                                    <p>Product subtotal: {formatPrice(group.subtotal_piastres)}</p>
                                )}
                                {group.pickup_fee_piastres !== null && (
                                    <p>Pickup fee: {formatPrice(group.pickup_fee_piastres)}</p>
                                )}
                                {group.total_piastres !== null && (
                                    <p className="font-semibold">
                                        Pharmacy total: {formatPrice(group.total_piastres)}
                                    </p>
                                )}

                                {group.issues.length > 0 && (
                                    <ul className="list-disc space-y-1 pl-5 text-sm text-amber-950">
                                        {group.issues.map((issue, index) => {
                                            const product = group.lines.find(
                                                (line) => line.product_id === issue.product_id
                                            )
                                            return (
                                                <li key={`${issue.code}-${issue.product_id ?? "branch"}-${index}`}>
                                                    {product && <strong>{product.product_name}: </strong>}
                                                    {issue.message}
                                                </li>
                                            )
                                        })}
                                    </ul>
                                )}
                            </section>
                        ))}

                        {state.review.total_piastres !== null && (
                            <p className="text-lg font-bold">
                                Checkout total: {formatPrice(state.review.total_piastres)}
                            </p>
                        )}
                    </>
                )}

                {(state.kind === "loaded" || state.kind === "error") && (
                    <button
                        type="button"
                        className="rounded-lg border px-4 py-2 font-medium"
                        onClick={refreshReview}
                    >
                        Check again
                    </button>
                )}
            </main>
        </PharmacyShell>
    )
}