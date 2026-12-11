"use client"

import { useState, type Dispatch, type SetStateAction } from "react"
import Link from "next/link"
import { ArrowRight, Minus, Plus, ShoppingCart, Trash2, X } from "lucide-react"
import { ProductImage } from "@/components/pharmacy/product-card"
import { getCart, setCartQuantity, type Cart, type CartLine } from "@/lib/pharmacy/cart"

type CartImage = {
    src?: string | null
    category?: string | null
    isMedicine?: boolean
    isFridge?: boolean
}

type CartDrawerProps = {
    cart: Cart
    onClose: () => void
    onCartChange: Dispatch<SetStateAction<Cart | null>>
    images?: Record<string, CartImage>
}

const money = (piastres: number) =>
    (piastres / 100).toLocaleString("en-EG", { style: "currency", currency: "EGP" })

export function CartDrawer({ cart, onClose, onCartChange, images = {} }: CartDrawerProps) {
    const [busyKey, setBusyKey] = useState("")
    const [error, setError] = useState("")

    async function update(line: CartLine, quantity: number) {
        const key = `${line.pharmacy_id}:${line.product_id}`
        if (busyKey) return
        setBusyKey(key)
        setError("")

        try {
            const updated = await setCartQuantity(cart, line.pharmacy_id, line.product_id, quantity)
            onCartChange(updated)
            window.dispatchEvent(new CustomEvent("pharmacy-cart-updated", { detail: updated }))
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Could not update your cart.")
            try {
                onCartChange(await getCart())
            } catch {
                setError("Your cart could not be refreshed. Close this panel and try again.")
            }
        } finally {
            setBusyKey("")
        }
    }

    const subtotal = cart.lines.reduce(
        (total, line) => total + line.unit_price_piastres * line.quantity,
        0,
    )

    return (
        <div className="fixed inset-0 z-[100]">
            <button
                type="button"
                aria-label="Close cart"
                onClick={onClose}
                className="absolute inset-0 h-full w-full cursor-default bg-slate-950/45"
            />
            <aside
                role="dialog"
                aria-modal="true"
                aria-labelledby="cart-drawer-title"
                className="absolute inset-y-0 right-0 flex h-full w-full max-w-md flex-col bg-white shadow-2xl"
            >
                <header className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
                    <div>
                        <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-primary">PHARMACY</span>
                        <h2 id="cart-drawer-title" className="mt-1 flex items-center gap-2 text-lg font-extrabold text-secondary">
                            <ShoppingCart className="h-5 w-5" /> Your cart
                        </h2>
                    </div>
                    <button type="button" onClick={onClose} aria-label="Close cart" className="rounded-full p-2 text-gray-500 hover:bg-gray-100">
                        <X className="h-5 w-5" />
                    </button>
                </header>

                {error && <p role="alert" className="mx-5 mt-4 rounded-lg bg-red-50 p-3 text-xs text-red-700">{error}</p>}

                <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
                    {!cart.lines.length ? (
                        <div className="grid min-h-56 place-items-center text-center">
                            <div>
                                <ShoppingCart className="mx-auto h-9 w-9 text-gray-300" />
                                <h3 className="mt-3 font-bold text-secondary">Your cart is empty</h3>
                                <p className="mt-1 text-sm text-gray-500">Browse pharmacy offers to add products.</p>
                            </div>
                        </div>
                    ) : (
                        <ul className="space-y-3">
                            {cart.lines.map((line) => {
                                const key = `${line.pharmacy_id}:${line.product_id}`
                                const image = images[key]
                                const lineBusy = busyKey === key
                                return (
                                    <li key={key} className="flex gap-3 rounded-2xl border border-gray-100 p-3">
                                        <ProductImage
                                            src={image?.src}
                                            name={line.product_name}
                                            category={image?.category}
                                            isMedicine={image?.isMedicine}
                                            isFridge={image?.isFridge}
                                            className="h-16 w-16 shrink-0 rounded-xl"
                                        />
                                        <div className="min-w-0 flex-1">
                                            <strong className="block truncate text-sm text-secondary">{line.product_name}</strong>
                                            <span className="mt-0.5 block text-xs text-gray-500">{line.pharmacy_name}</span>
                                            <span className="mt-1 block text-xs font-bold text-secondary">{money(line.unit_price_piastres * line.quantity)}</span>
                                            <div className="mt-2 flex items-center gap-2">
                                                <button
                                                    type="button"
                                                    aria-label={`Decrease ${line.product_name} quantity`}
                                                    disabled={Boolean(busyKey) || line.quantity <= 1}
                                                    onClick={() => void update(line, line.quantity - 1)}
                                                    className="rounded-lg border border-gray-200 p-1.5 disabled:opacity-40"
                                                ><Minus className="h-3.5 w-3.5" /></button>
                                                <span className="min-w-5 text-center text-xs font-semibold" aria-live="polite">{line.quantity}</span>
                                                <button
                                                    type="button"
                                                    aria-label={`Increase ${line.product_name} quantity`}
                                                    disabled={Boolean(busyKey) || line.quantity >= 99}
                                                    onClick={() => void update(line, line.quantity + 1)}
                                                    className="rounded-lg border border-gray-200 p-1.5 disabled:opacity-40"
                                                ><Plus className="h-3.5 w-3.5" /></button>
                                                <button
                                                    type="button"
                                                    disabled={Boolean(busyKey)}
                                                    onClick={() => void update(line, 0)}
                                                    className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-red-600 disabled:opacity-40"
                                                ><Trash2 className="h-3.5 w-3.5" /> Remove</button>
                                                {lineBusy && <span className="sr-only">Updating</span>}
                                            </div>
                                        </div>
                                    </li>
                                )
                            })}
                        </ul>
                    )}
                </div>

                <footer className="border-t border-gray-100 bg-white px-5 py-4">
                    <div className="mb-3 flex items-center justify-between text-sm">
                        <span className="text-gray-500">Estimated subtotal</span>
                        <strong className="text-secondary">{money(subtotal)}</strong>
                    </div>
                    <Link
                        href="/pharmacy/cart"
                        onClick={onClose}
                        className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-bold text-white hover:bg-secondary"
                    >
                        View cart and checkout <ArrowRight className="h-4 w-4" />
                    </Link>
                    <button type="button" onClick={onClose} className="mt-2 w-full py-2 text-xs font-semibold text-gray-500 hover:text-secondary">
                        Continue browsing
                    </button>
                </footer>
            </aside>
        </div>
    )
}
