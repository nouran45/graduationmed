
"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useMemo, useRef, useState } from "react"
import {
    AlertTriangle,
    ArrowLeft,
    ArrowRight,
    RefreshCw,
    ShieldCheck,
    ShoppingBag,
    Store,
} from "lucide-react"

import { PharmacyShell, Breadcrumbs } from "@/components/pharmacy/shell"
import { ProductImage } from "@/components/pharmacy/product-card"
import { ApiError } from "@/lib/auth-client"
import { getCart } from "@/lib/pharmacy/cart"
import { requestCheckoutReview, submitCheckout } from "@/lib/pharmacy/checkout"
import type { CheckoutReview } from "@/lib/pharmacy/checkout"
import {
    imageKey,
    useProductImages,
    type ImageLine,
} from "@/lib/pharmacy/use-cart-images"
import { useLanguage } from "@/lib/i18n"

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
    const router = useRouter()
    const { language } = useLanguage()
    const isArabic = language === "ar"

    const t = (en: string, ar: string) => isArabic ? ar : en

    const [state, setState] = useState<ReviewState>({ kind: "loading" })
    const [attempt, setAttempt] = useState(0)
    const [submitting, setSubmitting] = useState(false)
    const [submitError, setSubmitError] = useState("")

    const idempotency = useRef<{
        quoteId: string
        key: string
    } | null>(null)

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

                const review = await requestCheckoutReview(
                    cart.revision,
                    controller.signal
                )

                if (!controller.signal.aborted) {
                    setState({ kind: "loaded", review })
                }
            } catch (error) {
                if (controller.signal.aborted) return

                setState({
                    kind: "error",
                    message: error instanceof ApiError && error.status === 409
                        ? t(
                            "Your cart changed while we were checking it. Check again.",
                            "تغيّرت سلة التسوق أثناء مراجعتها. يرجى إعادة التحقق."
                        )
                        : t(
                            "We couldn’t load your checkout review. Try again shortly.",
                            "تعذّر تحميل مراجعة طلبك. يرجى المحاولة مرة أخرى."
                        ),
                })
            }
        }

        void loadReview()
        return () => controller.abort()
    }, [attempt, isArabic])

    function refreshReview() {
        setState({ kind: "loading" })
        setSubmitError("")
        idempotency.current = null
        setAttempt((previous) => previous + 1)
    }

    async function placeOrder() {
        if (
            submitting ||
            state.kind !== "loaded" ||
            state.review.status !== "ready" ||
            !state.review.quote_id
        ) return

        setSubmitting(true)
        setSubmitError("")

        const quoteId = state.review.quote_id

        if (
            !idempotency.current ||
            idempotency.current.quoteId !== quoteId
        ) {
            idempotency.current = {
                quoteId,
                key: crypto.randomUUID().replaceAll("-", ""),
            }
        }

        try {
            const result = await submitCheckout({
                quote_id: quoteId,
                expected_revision: state.review.cart_revision,
                idempotency_key: idempotency.current.key,
            })

            idempotency.current = null

            router.push(
                `/pharmacy/orders/${encodeURIComponent(result.checkout_reference)}`
            )
        } catch (error) {
            setSubmitError(
                error instanceof ApiError
                    ? error.message
                    : t(
                        "We couldn’t submit your order. You can retry safely.",
                        "تعذّر إرسال طلبك. يمكنك المحاولة مرة أخرى بأمان."
                    )
            )
        } finally {
            setSubmitting(false)
        }
    }

    // Product images share the cart page's cache.
    const imageLines = useMemo<ImageLine[]>(
        () =>
            state.kind === "loaded"
                ? state.review.groups.flatMap((group) =>
                    group.lines.map((line) => ({
                        pharmacy_id: String(group.pharmacy_id),
                        product_id: String(line.product_id),
                        product_name: line.product_name,
                    })),
                )
                : [],
        [state],
    )

    const { images, loading: imageLoading } = useProductImages(imageLines)

    const loaded = state.kind === "loaded" ? state.review : null

    const totalItems =
        loaded?.groups.reduce(
            (sum, group) =>
                sum + group.lines.reduce((inner, line) => inner + line.quantity, 0),
            0,
        ) ?? 0

    const productCount =
        loaded?.groups.reduce((sum, group) => sum + group.lines.length, 0) ?? 0

    const productsSubtotal =
        loaded && loaded.groups.every((group) => group.subtotal_piastres !== null)
            ? loaded.groups.reduce((sum, group) => sum + (group.subtotal_piastres ?? 0), 0)
            : null

    const pickupFees =
        loaded && loaded.groups.every((group) => group.pickup_fee_piastres !== null)
            ? loaded.groups.reduce((sum, group) => sum + (group.pickup_fee_piastres ?? 0), 0)
            : null

    const blocked = loaded?.status === "blocked"
    const ready = loaded?.status === "ready"

    return (
        <PharmacyShell>
            <main className="container mx-auto max-w-7xl px-4 py-7 sm:py-10">
                <Breadcrumbs
                    items={[
                        { label: t("Pharmacy", "الصيدلية"), href: "/pharmacy" },
                        { label: t("Your cart", "سلة التسوق"), href: "/pharmacy/cart" },
                        { label: t("Checkout", "إتمام الطلب") },
                    ]}
                />

                <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
                    <div>
                        <h1 className="text-3xl font-extrabold tracking-tight text-secondary sm:text-4xl">
                            {t("Review your order", "مراجعة طلبك")}
                        </h1>

                        <p className="mt-2 text-sm text-gray-500">
                            {t(
                                "Check prices and availability before you place your order.",
                                "تحقق من الأسعار وتوفر المنتجات قبل تأكيد طلبك."
                            )}
                        </p>
                    </div>

                    <Link
                        href="/pharmacy/cart"
                        className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-secondary transition hover:border-primary hover:text-primary"
                    >
                        <ArrowLeft className="h-4 w-4" />
                        {t("Back to cart", "العودة إلى السلة")}
                    </Link>
                </div>

                {state.kind === "error" && (
                    <div
                        role="alert"
                        className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700"
                    >
                        <span>{state.message}</span>

                        <button
                            type="button"
                            onClick={refreshReview}
                            className="font-bold underline"
                        >
                            {t("Check again", "إعادة التحقق")}
                        </button>
                    </div>
                )}

                {state.kind === "loading" && (
                    <div className="grid gap-6 lg:grid-cols-[1fr_350px]" role="status" aria-label={t("Checking your pharmacy offers", "جارٍ التحقق من عروض الصيدليات")}>
                        <div className="h-72 animate-pulse rounded-2xl bg-gray-200" />
                        <div className="h-64 animate-pulse rounded-2xl bg-gray-200" />
                    </div>
                )}

                {state.kind === "empty" && (
                    <section className="rounded-3xl border border-gray-100 bg-white px-6 py-16 text-center shadow-sm">
                        <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-primary/10 text-primary">
                            <ShoppingBag className="h-11 w-11" />
                        </div>

                        <h2 className="mt-6 text-2xl font-bold text-secondary">
                            {t("Your cart is empty", "سلة التسوق فارغة")}
                        </h2>

                        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-gray-500">
                            {t(
                                "Add products from a pharmacy to start checkout.",
                                "أضف منتجات من إحدى الصيدليات لبدء إتمام طلبك."
                            )}
                        </p>

                        <Link
                            href="/pharmacy"
                            className="mt-7 inline-flex items-center gap-2 rounded-xl bg-primary px-6 py-3 text-sm font-bold text-white transition hover:bg-secondary"
                        >
                            {t("Explore products", "استكشف المنتجات")}
                            <ArrowRight className="h-4 w-4" />
                        </Link>
                    </section>
                )}

                {loaded && (
                    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_350px]">
                        <div className="space-y-5">
                            <div className="flex items-center justify-between rounded-2xl border border-gray-100 bg-white px-5 py-4 shadow-sm">
                                <div className="flex items-center gap-3">
                                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                                        <ShoppingBag className="h-5 w-5" />
                                    </div>

                                    <div>
                                        <p className="text-sm font-bold text-secondary">
                                            {totalItems} {t("items to review", "منتجات للمراجعة")}
                                        </p>

                                        <p className="text-xs text-gray-400">
                                            {t("From", "من")} {loaded.groups.length}{" "}
                                            {t("pharmacies", "صيدليات")}
                                        </p>
                                    </div>
                                </div>

                                {imageLoading && (
                                    <span className="flex items-center gap-1.5 text-[11px] text-gray-400">
                                        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                                        {t("Loading images", "جارٍ تحميل الصور")}
                                    </span>
                                )}
                            </div>

                            {blocked && (
                                <div
                                    role="status"
                                    className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950"
                                >
                                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                                    <p>
                                        {t(
                                            "Checkout can’t continue yet. Fix the issues below or go back to your cart.",
                                            "لا يمكن إتمام الطلب حاليًا. يرجى حل المشكلات الموضحة أدناه أو العودة إلى سلة التسوق."
                                        )}
                                    </p>
                                </div>
                            )}

                            {loaded.groups.map((group) => (
                                <section
                                    key={group.pharmacy_id}
                                    className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm"
                                >
                                    <div className="flex items-center justify-between gap-3 border-b border-gray-100 bg-gray-50/80 px-5 py-4">
                                        <div className="flex min-w-0 items-center gap-2.5">
                                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-primary shadow-sm">
                                                <Store className="h-4 w-4" />
                                            </div>

                                            <div className="min-w-0">
                                                <h2 className="truncate text-sm font-bold text-secondary">
                                                    {group.pharmacy_name}
                                                </h2>

                                                <p className="text-[11px] text-gray-400">
                                                    {group.lines.length} {t("products", "منتجات")}
                                                </p>
                                            </div>
                                        </div>

                                        {group.total_piastres !== null && (
                                            <span className="shrink-0 text-xs font-bold text-secondary">
                                                {formatPrice(group.total_piastres)}
                                            </span>
                                        )}
                                    </div>

                                    <div className="divide-y divide-gray-100">
                                        {group.lines.map((line) => {
                                            const productImage =
                                                images[
                                                imageKey({
                                                    pharmacy_id: String(group.pharmacy_id),
                                                    product_id: String(line.product_id),
                                                })
                                                ]

                                            const priceChanged =
                                                line.current_unit_price_piastres !== null &&
                                                line.current_unit_price_piastres !==
                                                line.cart_unit_price_piastres

                                            const lineTotal =
                                                line.current_unit_price_piastres === null
                                                    ? null
                                                    : line.current_unit_price_piastres * line.quantity

                                            return (
                                                <article
                                                    key={line.product_id}
                                                    className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-5"
                                                >
                                                    <div className="h-28 w-full shrink-0 overflow-hidden rounded-xl border border-gray-100 bg-gray-50 sm:w-28">
                                                        <ProductImage
                                                            src={productImage?.src}
                                                            name={line.product_name}
                                                            category={productImage?.category}
                                                            isMedicine={productImage?.isMedicine}
                                                            isFridge={productImage?.isFridge}
                                                            className="h-full w-full"
                                                        />
                                                    </div>

                                                    <div className="min-w-0 flex-1">
                                                        <h3 className="text-sm font-bold leading-5 text-secondary sm:text-base">
                                                            {line.product_name}
                                                        </h3>

                                                        <p className="mt-1 text-xs text-gray-500">
                                                            {t("Sold by", "يباع بواسطة")} {group.pharmacy_name}
                                                        </p>

                                                        <p className="mt-2 text-xs text-gray-400">
                                                            {line.current_unit_price_piastres === null
                                                                ? t("Current price unavailable", "السعر الحالي غير متاح")
                                                                : `${formatPrice(line.current_unit_price_piastres)} ${t("per pack", "للعبوة")}`}
                                                            {" · "}
                                                            {t("Quantity", "الكمية")} {line.quantity}
                                                        </p>

                                                        {priceChanged && (
                                                            <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900">
                                                                <AlertTriangle className="h-3.5 w-3.5" />
                                                                {t("Price changed from", "تغير السعر من")} {formatPrice(line.cart_unit_price_piastres)} {t("per pack", "للعبوة")}
                                                            </p>
                                                        )}
                                                    </div>

                                                    <div className="flex items-center justify-between border-t border-dashed border-gray-100 pt-3 sm:block sm:border-0 sm:pt-0 sm:text-right">
                                                        <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                                                            {t("Item total", "إجمالي المنتج")}
                                                        </p>

                                                        <p className="mt-1 text-base font-extrabold text-secondary">
                                                            {lineTotal === null ? "—" : formatPrice(lineTotal)}
                                                        </p>
                                                    </div>
                                                </article>
                                            )
                                        })}
                                    </div>

                                    {(group.subtotal_piastres !== null ||
                                        group.pickup_fee_piastres !== null) && (
                                            <dl className="space-y-2 border-t border-gray-100 bg-gray-50/50 px-5 py-4 text-sm">
                                                {group.subtotal_piastres !== null && (
                                                    <div className="flex justify-between gap-3">
                                                        <dt className="text-gray-500">{t("Product subtotal", "إجمالي المنتجات")}</dt>
                                                        <dd className="font-semibold text-secondary">
                                                            {formatPrice(group.subtotal_piastres)}
                                                        </dd>
                                                    </div>
                                                )}

                                                {group.pickup_fee_piastres !== null && (
                                                    <div className="flex justify-between gap-3">
                                                        <dt className="text-gray-500">{t("Pickup fee", "رسوم الاستلام")}</dt>
                                                        <dd className="font-semibold text-secondary">
                                                            {formatPrice(group.pickup_fee_piastres)}
                                                        </dd>
                                                    </div>
                                                )}

                                                {group.total_piastres !== null && (
                                                    <div className="flex justify-between gap-3 border-t border-gray-100 pt-2">
                                                        <dt className="font-semibold text-secondary">{t("Pharmacy total", "إجمالي الصيدلية")}</dt>
                                                        <dd className="font-extrabold text-secondary">
                                                            {formatPrice(group.total_piastres)}
                                                        </dd>
                                                    </div>
                                                )}
                                            </dl>
                                        )}

                                    {group.issues.length > 0 && (
                                        <ul className="space-y-2 border-t border-amber-100 bg-amber-50 px-5 py-4 text-sm text-amber-950">
                                            {group.issues.map((issue, index) => {
                                                const product = group.lines.find(
                                                    (line) => line.product_id === issue.product_id
                                                )

                                                return (
                                                    <li
                                                        key={`${issue.code}-${issue.product_id ?? "branch"}-${index}`}
                                                        className="flex items-start gap-2"
                                                    >
                                                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                                                        <span>
                                                            {product && (
                                                                <strong>{product.product_name}: </strong>
                                                            )}
                                                            {issue.message}
                                                        </span>
                                                    </li>
                                                )
                                            })}
                                        </ul>
                                    )}
                                </section>
                            ))}
                        </div>

                        <aside className="lg:sticky lg:top-28">
                            <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm sm:p-6">
                                <h2 className="text-lg font-extrabold text-secondary">
                                    {t("Order summary", "ملخص الطلب")}
                                </h2>

                                <p className="mt-1 text-xs text-gray-400">
                                    {t("Based on the latest pharmacy prices", "بناءً على أحدث أسعار الصيدليات")}
                                </p>

                                <div className="mt-6 space-y-4 border-b border-gray-100 pb-5 text-sm">
                                    <div className="flex justify-between gap-3">
                                        <span className="text-gray-500">{t("Products", "المنتجات")}</span>
                                        <span className="font-semibold text-secondary">{productCount}</span>
                                    </div>

                                    <div className="flex justify-between gap-3">
                                        <span className="text-gray-500">{t("Total quantity", "إجمالي الكمية")}</span>
                                        <span className="font-semibold text-secondary">{totalItems}</span>
                                    </div>

                                    <div className="flex justify-between gap-3">
                                        <span className="text-gray-500">{t("Pharmacies", "الصيدليات")}</span>
                                        <span className="font-semibold text-secondary">{loaded.groups.length}</span>
                                    </div>

                                    {productsSubtotal !== null && (
                                        <div className="flex justify-between gap-3">
                                            <span className="text-gray-500">{t("Products subtotal", "إجمالي المنتجات")}</span>
                                            <span className="font-semibold text-secondary">
                                                {formatPrice(productsSubtotal)}
                                            </span>
                                        </div>
                                    )}

                                    {pickupFees !== null && (
                                        <div className="flex justify-between gap-3">
                                            <span className="text-gray-500">{t("Pickup fees", "رسوم الاستلام")}</span>
                                            <span className="font-semibold text-secondary">
                                                {formatPrice(pickupFees)}
                                            </span>
                                        </div>
                                    )}
                                </div>

                                {loaded.total_piastres !== null && (
                                    <div className="flex items-center justify-between gap-3 py-5">
                                        <span className="text-sm font-semibold text-secondary">
                                            {t("Checkout total", "الإجمالي النهائي")}
                                        </span>

                                        <span className="text-2xl font-extrabold tracking-tight text-secondary">
                                            {formatPrice(loaded.total_piastres)}
                                        </span>
                                    </div>
                                )}

                                {ready && (
                                    <p className="mb-5 text-[11px] leading-5 text-gray-500">
                                        {t(
                                            "Pay cash on pickup. You can track your order after you place it.",
                                            "ادفع نقدًا عند الاستلام. يمكنك تتبع طلبك بعد تأكيده."
                                        )}
                                    </p>
                                )}

                                {submitError && (
                                    <p
                                        role="alert"
                                        className="mb-4 rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
                                    >
                                        {submitError}
                                    </p>
                                )}

                                <button
                                    type="button"
                                    disabled={submitting || !ready}
                                    onClick={() => void placeOrder()}
                                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-primary/15 transition hover:bg-secondary disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    {submitting
                                        ? t("Placing your order…", "جارٍ تأكيد طلبك…")
                                        : blocked
                                            ? t("Fix issues to continue", "يرجى حل المشكلات للمتابعة")
                                            : t("Place order", "تأكيد الطلب")}
                                    {!submitting && !blocked && <ArrowRight className="h-4 w-4" />}
                                </button>

                                <button
                                    type="button"
                                    disabled={submitting}
                                    onClick={refreshReview}
                                    className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-gray-200 px-5 py-3 text-sm font-semibold text-secondary transition hover:bg-gray-50 disabled:opacity-50"
                                >
                                    <RefreshCw className="h-4 w-4" />
                                    {t("Check again", "إعادة التحقق")}
                                </button>

                                <Link
                                    href="/pharmacy/cart"
                                    className="mt-3 flex w-full items-center justify-center rounded-xl px-5 py-2.5 text-sm font-semibold text-gray-500 transition hover:text-primary"
                                >
                                    {t("Back to cart", "العودة إلى السلة")}
                                </Link>

                                <div className="mt-5 flex items-start gap-2 rounded-xl bg-primary/5 p-3">
                                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />

                                    <p className="text-[10px] leading-5 text-gray-500">
                                        {t(
                                            "Prices and stock follow the latest pharmacy inventory. We recheck them before your order is placed.",
                                            "تعتمد الأسعار وتوفر المنتجات على أحدث بيانات مخزون الصيدليات. نعيد التحقق منها قبل تأكيد طلبك."
                                        )}
                                    </p>
                                </div>
                            </section>
                        </aside>
                    </div>
                )}
            </main>
        </PharmacyShell>
    )
}
