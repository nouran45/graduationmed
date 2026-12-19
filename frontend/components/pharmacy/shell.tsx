
"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { FloatingCart } from "./floating-cart"
import { ChevronRight, ShieldCheck, ShoppingCart } from "lucide-react"
import { SearchBox } from "./search-box"
import { getCart, type Cart } from "@/lib/pharmacy/cart"
import { useLanguage } from "@/lib/i18n"

export function PharmacyShell({
    children,
    hideSearch = false,
}: {
    children: React.ReactNode
    hideSearch?: boolean
}) {
    const { t } = useLanguage()
    const [cartCount, setCartCount] = useState(0)
    const pathname = usePathname()
    const showFloatingCart = pathname === "/pharmacy" || /^\/pharmacy\/(category|store)\//.test(pathname ?? "")

    useEffect(() => {
        let active = true
        let receivedUpdate = false

        const syncCount = (cart: Cart) => {
            setCartCount(
                cart.lines.reduce((sum, line) => sum + line.quantity, 0)
            )
        }

        getCart()
            .then((cart) => {
                if (active && !receivedUpdate) syncCount(cart)
            })
            .catch(() => {
                if (active && !receivedUpdate) setCartCount(0)
            })

        const handleCartUpdate = (event: Event) => {
            const customEvent = event as CustomEvent<Cart>
            if (customEvent.detail) {
                receivedUpdate = true
                syncCount(customEvent.detail)
            }
        }

        window.addEventListener("pharmacy-cart-updated", handleCartUpdate)

        return () => {
            active = false
            window.removeEventListener("pharmacy-cart-updated", handleCartUpdate)
        }
    }, [])

    return (
        <div className="min-h-screen bg-[#F7F9F8] text-secondary">
            <header className="sticky top-0 z-40 border-b border-gray-100/90 bg-white/95 shadow-sm shadow-slate-900/[0.02] backdrop-blur-xl">
                <div className="container flex flex-wrap items-center gap-x-6 gap-y-3 py-3">
                    <Link
                        href="/"
                        className="shrink-0 text-xl font-extrabold tracking-tight text-secondary"
                    >
                        Shif<span className="text-primary">AI</span>

                        <span className="ml-2 hidden text-[10px] font-bold uppercase tracking-[0.18em] text-gray-400 sm:inline">
                            {t("Pharmacy")}
                        </span>
                    </Link>

                    {!hideSearch && (
                        <div className="order-3 w-full lg:order-none lg:max-w-xl lg:flex-1">
                            <SearchBox />
                        </div>
                    )}

                    <nav className="ml-auto flex items-center gap-3 text-sm font-semibold text-gray-500 sm:gap-5">
                        <Link
                            href="/pharmacy#categories"
                            className="hidden transition hover:text-primary md:block"
                        >
                            {t("Categories")}
                        </Link>

                        <Link
                            href="/pharmacy#deals"
                            className="hidden transition hover:text-primary md:block"
                        >
                            {t("Offers")}
                        </Link>

                        <Link
                            href="/pharmacy#pharmacies"
                            className="hidden transition hover:text-primary md:block"
                        >
                            {t("Pharmacies")}
                        </Link>

                        <Link
                            href="/pharmacy/orders"
                            className="inline-flex items-center gap-1.5 transition hover:text-primary"
                        >
                            {t("Orders")}
                        </Link>

                        <Link
                            href="/pharmacy/cart"
                            className="relative inline-flex shrink-0 items-center gap-2 rounded-xl border border-gray-200 px-3 py-2 text-secondary transition hover:border-primary hover:bg-primary/5"
                            aria-label={t("Shopping cart, {n} items", {
                                n: cartCount,
                            })}
                        >
                            <ShoppingCart
                                className="h-[18px] w-[18px]"
                                aria-hidden="true"
                            />

                            <span className="hidden sm:inline">
                                {t("Cart")}
                            </span>

                            {cartCount > 0 && (
                                <span
                                    aria-live="polite"
                                    className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-extrabold text-white ring-2 ring-white"
                                >
                                    {cartCount > 99 ? "99+" : cartCount}
                                </span>
                            )}
                        </Link>
                    </nav>
                </div>
            </header>

            {showFloatingCart ? <FloatingCart count={cartCount}>{children}</FloatingCart> : children}

            <footer className="mt-12 border-t border-gray-100 bg-white">
                <div className="container flex items-start gap-3 py-8 text-xs leading-5 text-gray-500">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />

                    <p>
                        {t("Prices and availability are reported by each pharmacy and synchronised periodically; stock marked “not confirmed” or “outdated” should be verified with the pharmacy. Information here is not medical advice.")}
                    </p>
                </div>
            </footer>
        </div>
    )
}

export function Breadcrumbs({
    items,
}: {
    items: { label: string; href?: string }[]
}) {
    const { t } = useLanguage()

    return (
        <nav
            aria-label={t("Breadcrumb")}
            className="mb-5 flex flex-wrap items-center gap-1.5 text-xs text-gray-400"
        >
            {items.map((item, i) => (
                <span
                    key={i}
                    className="flex min-w-0 items-center gap-1.5"
                >
                    {i > 0 && (
                        <ChevronRight className="h-3 w-3 shrink-0" />
                    )}

                    {item.href ? (
                        <Link
                            href={item.href}
                            className="hover:text-primary"
                        >
                            {t(item.label)}
                        </Link>
                    ) : (
                        <span className="max-w-[40ch] truncate text-gray-600">
                            {t(item.label)}
                        </span>
                    )}
                </span>
            ))}
        </nav>
    )
}
