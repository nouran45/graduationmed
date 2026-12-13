
"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
    Activity,
    AlertCircle,
    ArrowLeft,
    ArrowRight,
    CalendarDays,
    Check,
    CheckCircle2,
    Clock3,
    Package,
    PackageCheck,
    RefreshCw,
    ShieldCheck,
    ShoppingBag,
    Store,
    Truck,
    Wallet,
    XCircle,
} from "lucide-react";

import { PharmacyShell } from "@/components/pharmacy/shell";
import { apiJson } from "@/lib/auth-client";

type Checkout = {
    checkout_reference: string;
    created_at: string;
    currency: string;
    original_total_piastres: number;
};

type PharmacyOrder = {
    order_reference: string;
    pharmacy_name: string;
    status: string;
    original_total_piastres: number;
    rejection_message?: string | null;
    cod?: {
        status: string;
        amount_due_piastres?: number | null;
    } | null;
};

type TrackingData = {
    checkout: Checkout;
    orders: PharmacyOrder[];
};

type PageState =
    | { kind: "loading" }
    | { kind: "error"; message: string }
    | { kind: "not-found" }
    | { kind: "loaded"; data: TrackingData };

const PAGE_SIZE = 50;
const REFRESH_MS = 30000;

const FINAL_STATUSES = ["completed", "rejected", "cancelled"];

const LABELS: Record<string, string> = {
    pending_pharmacy: "Awaiting confirmation",
    confirmation_pending: "Awaiting confirmation",
    pending_send: "Awaiting confirmation",
    accepted: "Accepted",
    confirmed: "Confirmed",
    preparing: "Preparing",
    ready: "Ready for pickup",
    out_for_delivery: "Out for delivery",
    completed: "Completed",
    rejected: "Rejected",
    cancelled: "Cancelled",
};

const money = (piastres: number, currency: string) =>
    (piastres / 100).toLocaleString("en-EG", {
        style: "currency",
        currency: currency || "EGP",
    });

function formatDate(value: string) {
    const date = new Date(
        /(Z|[+-]\d\d:?\d\d)$/.test(value) ? value : `${value}Z`
    );

    if (Number.isNaN(date.getTime())) return value;

    return date.toLocaleString("en-EG", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Africa/Cairo",
    });
}

function isFinal(status: string) {
    return FINAL_STATUSES.includes(status);
}

function isAwaiting(status: string) {
    return [
        "pending_pharmacy",
        "confirmation_pending",
        "pending_send",
    ].includes(status);
}

function statusLabel(status: string) {
    return LABELS[status] ?? status.replaceAll("_", " ");
}

function progressIndex(status: string) {
    if (isAwaiting(status)) return 0;
    if (["accepted", "confirmed"].includes(status)) return 1;
    if (status === "preparing") return 2;
    if (status === "ready") return 3;
    if (["out_for_delivery", "completed"].includes(status)) return 4;

    return -1;
}

function StatusBadge({ status }: { status: string }) {
    const rejected = ["rejected", "cancelled"].includes(status);
    const completed = status === "completed";

    const styles = rejected
        ? "bg-red-50 text-red-700 ring-red-100"
        : completed
            ? "bg-emerald-50 text-emerald-700 ring-emerald-100"
            : "bg-[#eaf4f0] text-[#08756b] ring-[#d8ebe3]";

    const dot = rejected
        ? "bg-red-500"
        : completed
            ? "bg-emerald-500"
            : "bg-[#0b8278]";

    return (
        <span
            className={`inline-flex shrink-0 items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ${styles}`}
        >
            <span
                className={`h-1.5 w-1.5 rounded-full ${dot} ${!rejected && !completed ? "animate-pulse" : ""
                    }`}
            />
            {statusLabel(status)}
        </span>
    );
}

function Progress({ status }: { status: string }) {
    if (status === "rejected" || status === "cancelled") {
        return (
            <div className="mt-5 rounded-xl border border-red-100 bg-red-50/70 p-4">
                <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-100 text-red-600">
                        <XCircle className="h-5 w-5" />
                    </div>

                    <div>
                        <p className="text-sm font-semibold text-red-800">
                            {status === "rejected"
                                ? "This order was rejected"
                                : "This order was cancelled"}
                        </p>

                        <p className="mt-1 text-xs leading-5 text-red-700">
                            {status === "rejected"
                                ? "The pharmacy was unable to accept this order."
                                : "This order is no longer being processed."}
                        </p>
                    </div>
                </div>
            </div>
        );
    }

    const current = progressIndex(status);
    const completed = status === "completed";

    const steps = [
        {
            label: "Placed",
            description: "Order submitted",
            icon: ShoppingBag,
        },
        {
            label: "Accepted",
            description: "Pharmacy confirmed",
            icon: ShieldCheck,
        },
        {
            label: "Preparing",
            description: "Items being prepared",
            icon: Package,
        },
        {
            label: "Ready",
            description: "Ready for collection",
            icon: PackageCheck,
        },
        {
            label: status === "out_for_delivery" ? "On the way" : "Completed",
            description:
                status === "out_for_delivery"
                    ? "Being delivered"
                    : "Order completed",
            icon: status === "out_for_delivery" ? Truck : CheckCircle2,
        },
    ];

    const progress = completed
        ? 80
        : Math.max(0, current) * 20;

    return (
        <div className="mt-6 rounded-xl border border-slate-100 bg-[#fafcfb] p-4 sm:p-5">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Order progress
                    </p>

                    <h3 className="mt-1 text-sm font-bold text-secondary">
                        {completed
                            ? "Your order is complete"
                            : current >= 0
                                ? "Follow your order"
                                : "Order status update"}
                    </h3>
                </div>

                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#eaf4f0] px-3 py-1.5 text-[10px] font-semibold text-primary">
                    <Activity className="h-3.5 w-3.5" />
                    {completed ? "Finished" : "Tracking"}
                </span>
            </div>

            <div className="relative">
                {/* Timeline track */}
                <div className="absolute left-[10%] right-[10%] top-[17px] h-[2px] rounded-full bg-slate-200" />

                <div
                    className="absolute left-[10%] top-[17px] h-[2px] rounded-full bg-primary transition-all duration-700 ease-out"
                    style={{ width: `${progress}%` }}
                />

                <div className="relative grid grid-cols-5 gap-1">
                    {steps.map((step, index) => {
                        const Icon = step.icon;
                        const done = index < current || completed;
                        const active = index === current && !completed;
                        const pending = !done && !active;

                        return (
                            <div
                                key={step.label}
                                className="flex min-w-0 flex-col items-center text-center"
                            >
                                <div
                                    className={`relative z-10 flex h-[35px] w-[35px] items-center justify-center rounded-xl border-2 transition-all duration-500 ${done
                                            ? "border-primary bg-primary text-white"
                                            : active
                                                ? "border-primary bg-white text-primary shadow-[0_0_0_4px_rgba(11,130,120,0.09)]"
                                                : "border-slate-200 bg-white text-slate-300"
                                        }`}
                                >
                                    {done ? (
                                        <Check className="h-4 w-4" />
                                    ) : (
                                        <Icon className="h-4 w-4" />
                                    )}

                                    {active && (
                                        <span className="absolute inset-[-5px] rounded-[15px] border border-primary/25 animate-ping" />
                                    )}
                                </div>

                                <p
                                    className={`mt-3 text-[10px] font-bold leading-4 sm:text-xs ${pending
                                            ? "text-slate-400"
                                            : "text-secondary"
                                        }`}
                                >
                                    {step.label}
                                </p>

                                <p className="mt-1 hidden text-[10px] leading-4 text-slate-400 sm:block">
                                    {step.description}
                                </p>

                                {active && (
                                    <span className="mt-1 text-[8px] font-bold uppercase tracking-wider text-primary">
                                        Current
                                    </span>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>

            {current === -1 && (
                <p className="mt-4 text-xs leading-5 text-slate-500">
                    The pharmacy has provided a status that does not yet have a
                    matching tracking milestone.
                </p>
            )}
        </div>
    );
}

async function findCheckout(reference: string, signal: AbortSignal) {
    const all = new Map<string, Checkout>();

    for (let skip = 0; ; skip += PAGE_SIZE) {
        const page = await apiJson<Checkout[]>(
            `/api/checkout/history?limit=${PAGE_SIZE}&skip=${skip}`,
            { signal, cache: "no-store" }
        );

        const before = all.size;
        page.forEach((item) => all.set(item.checkout_reference, item));

        const found = all.get(reference);
        if (found) return found;

        if (page.length < PAGE_SIZE || all.size === before) return null;
    }
}

async function loadTracking(
    reference: string,
    signal: AbortSignal
): Promise<TrackingData | null> {
    const checkout = await findCheckout(reference, signal);

    if (!checkout) return null;

    const result = await apiJson<{ orders: PharmacyOrder[] }>(
        `/api/checkout/${encodeURIComponent(reference)}/tracking`,
        { signal, cache: "no-store" }
    );

    return {
        checkout,
        orders: result.orders ?? [],
    };
}

function LoadingState() {
    return (
        <div className="mt-7 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
            <div className="space-y-5">
                {[1, 2, 3].map((item) => (
                    <div
                        key={item}
                        className="space-y-5 rounded-xl border border-slate-200 bg-white p-6"
                    >
                        <div className="h-5 w-40 rounded bg-slate-100 animate-pulse" />
                        <div className="h-3 w-56 rounded bg-slate-100 animate-pulse" />
                        <div className="h-24 rounded-lg bg-slate-50 animate-pulse" />
                    </div>
                ))}
            </div>

            <div className="h-64 rounded-xl border border-slate-200 bg-white animate-pulse" />
        </div>
    );
}

function SectionHeading({
    eyebrow,
    title,
}: {
    eyebrow: string;
    title: string;
}) {
    return (
        <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {eyebrow}
            </p>
            <h2 className="mt-1 text-lg font-bold text-secondary">
                {title}
            </h2>
        </div>
    );
}

export default function OrderTrackingPage() {
    const params = useParams<{ checkoutReference: string }>();

    // useParams already provides the route parameter in decoded form.
    const reference = params.checkoutReference ?? "";

    const [state, setState] = useState<PageState>({ kind: "loading" });
    const [version, setVersion] = useState(0);
    const [refreshing, setRefreshing] = useState(false);
    const [busy, setBusy] = useState("");
    const [actionError, setActionError] = useState("");

    const refresh = useCallback(() => {
        setVersion((current) => current + 1);
    }, []);

    useEffect(() => {
        if (!reference) {
            setState({ kind: "not-found" });
            return;
        }

        const controller = new AbortController();

        async function load() {
            setRefreshing(true);

            try {
                const data = await loadTracking(reference, controller.signal);

                if (controller.signal.aborted) return;

                setState(
                    data
                        ? { kind: "loaded", data }
                        : { kind: "not-found" }
                );

                setActionError("");
            } catch (error) {
                if (!controller.signal.aborted) {
                    setState({
                        kind: "error",
                        message:
                            error instanceof Error
                                ? error.message
                                : "Unable to retrieve your order.",
                    });
                }
            } finally {
                if (!controller.signal.aborted) {
                    setRefreshing(false);
                }
            }
        }

        void load();

        return () => controller.abort();
    }, [reference, version]);

    useEffect(() => {
        const timer = window.setInterval(() => {
            if (!document.hidden && !busy) {
                refresh();
            }
        }, REFRESH_MS);

        return () => window.clearInterval(timer);
    }, [refresh, busy]);

    async function cancelOrder(orderReference: string) {
        if (!window.confirm("Are you sure you want to cancel this order?")) {
            return;
        }

        setBusy(orderReference);
        setActionError("");

        try {
            await apiJson(
                `/api/checkout/orders/${encodeURIComponent(orderReference)}/cancel`,
                { method: "POST" }
            );

            refresh();
        } catch (error) {
            setActionError(
                error instanceof Error
                    ? error.message
                    : "Unable to cancel this order."
            );
        } finally {
            setBusy("");
        }
    }

    const data = state.kind === "loaded" ? state.data : null;

    const completedCount = useMemo(
        () =>
            data?.orders.filter(
                (order) => order.status === "completed"
            ).length ?? 0,
        [data]
    );

    const rejectedCount = useMemo(
        () =>
            data?.orders.filter(
                (order) => ["rejected", "cancelled"].includes(order.status)
            ).length ?? 0,
        [data]
    );

    const awaitingCount = useMemo(
        () =>
            data?.orders.filter(
                (order) => isAwaiting(order.status)
            ).length ?? 0,
        [data]
    );

    const remainingCount = useMemo(
        () =>
            data?.orders.filter(
                (order) => !isFinal(order.status)
            ).length ?? 0,
        [data]
    );

    const allCompleted =
        !!data?.orders.length &&
        completedCount === data.orders.length;

    const hasRejected = rejectedCount > 0;

    return (
        <PharmacyShell>
            <main className="min-h-screen bg-[#f6f8fb] text-secondary">
                <div className="mx-auto max-w-7xl px-4 pb-12 pt-7 sm:px-6 lg:px-8">

                    {/* Navigation */}
                    <div className="mc-enter mb-6 flex flex-wrap items-center justify-between gap-3">
                        <Link
                            href="/pharmacy/orders"
                            className="group inline-flex items-center gap-2 text-sm font-medium text-slate-500 transition hover:text-primary"
                        >
                            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white transition group-hover:border-emerald-200 group-hover:bg-emerald-50">
                                <ArrowLeft className="h-4 w-4" />
                            </span>
                            Back to my orders
                        </Link>

                        <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-400">
                            <span className="h-2 w-2 rounded-full bg-primary" />
                            MediCheck Pharmacy
                        </span>
                    </div>

                    {/* Compact page heading */}
                    <section className="mc-enter rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
                        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
                            <div className="flex items-start gap-4">
                                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-primary">
                                    <PackageCheck className="h-6 w-6" />
                                </div>

                                <div>
                                    <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                                        Order tracking
                                    </p>

                                    <h1 className="mt-1 text-2xl font-bold tracking-tight text-secondary">
                                        Track your order
                                    </h1>

                                    <p className="mt-1 max-w-xl text-sm leading-6 text-slate-500">
                                        Follow your pharmacy orders and see the
                                        latest updates from each pharmacy.
                                    </p>
                                </div>
                            </div>

                            {data && (
                                <div className="flex shrink-0 items-center gap-2 rounded-lg border border-emerald-100 bg-emerald-50/70 px-3 py-2 text-xs font-semibold text-primary">
                                    <Activity className="h-4 w-4" />
                                    Automatic tracking
                                </div>
                            )}
                        </div>

                        {data && (
                            <div className="mt-6 grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-3">
                                <div className="min-w-0">
                                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                        Checkout reference
                                    </p>
                                    <p className="mt-1 break-all font-mono text-xs font-semibold text-slate-700">
                                        {data.checkout.checkout_reference}
                                    </p>
                                </div>

                                <div>
                                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                        Order date
                                    </p>
                                    <p className="mt-1 flex items-center gap-2 text-sm font-medium text-slate-700">
                                        <CalendarDays className="h-4 w-4 text-primary" />
                                        {formatDate(data.checkout.created_at)}
                                    </p>
                                </div>

                                <div>
                                    <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                        Tracking status
                                    </p>
                                    <p className="mt-1 flex items-center gap-2 text-sm font-medium text-primary">
                                        <span className="h-2 w-2 rounded-full bg-primary animate-pulse" />
                                        Updates enabled
                                    </p>
                                </div>
                            </div>
                        )}
                    </section>

                    {/* Loading */}
                    {state.kind === "loading" && <LoadingState />}

                    {/* Error */}
                    {state.kind === "error" && (
                        <section
                            role="alert"
                            className="mc-enter mt-6 rounded-xl border border-red-200 bg-white p-7 shadow-sm"
                        >
                            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-red-50 text-red-600">
                                <AlertCircle className="h-5 w-5" />
                            </div>

                            <h2 className="mt-4 text-lg font-bold text-secondary">
                                We couldn't load your order
                            </h2>

                            <p className="mt-2 text-sm leading-6 text-slate-500">
                                {state.message}
                            </p>

                            <button
                                type="button"
                                onClick={refresh}
                                className="mt-5 inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-green-800"
                            >
                                <RefreshCw className="h-4 w-4" />
                                Try again
                            </button>
                        </section>
                    )}

                    {/* Not found */}
                    {state.kind === "not-found" && (
                        <section className="mc-enter mt-6 rounded-xl border border-slate-200 bg-white px-6 py-12 text-center shadow-sm">
                            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-xl bg-emerald-50 text-primary">
                                <Package className="h-7 w-7" />
                            </div>

                            <h2 className="mt-4 text-lg font-bold text-secondary">
                                Order not found
                            </h2>

                            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">
                                We couldn't find this checkout in your order
                                history. Check the reference or return to your
                                previous orders.
                            </p>

                            <Link
                                href="/pharmacy/orders"
                                className="mt-5 inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-green-800"
                            >
                                View all orders
                                <ArrowRight className="h-4 w-4" />
                            </Link>
                        </section>
                    )}

                    {/* Loaded */}
                    {data && (
                        <div className="mc-enter mt-6 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">

                            {/* Main content */}
                            <div className="min-w-0 space-y-5">


                                {/* Action error */}
                                {actionError && (
                                    <div
                                        role="alert"
                                        className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4"
                                    >
                                        <AlertCircle className="h-5 w-5 shrink-0 text-red-600" />
                                        <p className="text-sm leading-6 text-red-700">
                                            {actionError}
                                        </p>
                                    </div>
                                )}

                                {/* Pharmacy order list */}
                                <div className="space-y-3">
                                    <div className="flex flex-wrap items-end justify-between gap-2 px-1">
                                        <div>
                                            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                                Order details
                                            </p>
                                            <h2 className="mt-1 text-lg font-bold text-secondary">
                                                Pharmacy orders
                                            </h2>
                                        </div>

                                        <span className="text-xs text-slate-500">
                                            {data.orders.length}{" "}
                                            {data.orders.length === 1 ? "pharmacy" : "pharmacies"}
                                        </span>
                                    </div>

                                    {data.orders.length === 0 ? (
                                        <section className="rounded-xl border border-amber-200 bg-white p-6 shadow-sm">
                                            <div className="flex items-start gap-3">
                                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                                                    <AlertCircle className="h-5 w-5" />
                                                </div>
                                                <div>
                                                    <h3 className="text-sm font-bold text-secondary">
                                                        No pharmacy orders returned
                                                    </h3>
                                                    <p className="mt-1 text-sm leading-6 text-slate-500">
                                                        Your checkout exists, but the
                                                        tracking service has not returned
                                                        any pharmacy orders yet. Refresh
                                                        in a moment.
                                                    </p>
                                                </div>
                                            </div>
                                        </section>
                                    ) : (
                                        data.orders.map((order, index) => (
                                            <section
                                                key={order.order_reference}
                                                className="mc-card-enter overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-md"
                                                style={{
                                                    animationDelay: `${Math.min(index * 90, 360)}ms`,
                                                }}
                                            >
                                                {/* Pharmacy header */}
                                                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
                                                    <div className="flex min-w-0 items-center gap-3">
                                                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-primary">
                                                            <Store className="h-5 w-5" />
                                                        </div>

                                                        <div className="min-w-0">
                                                            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                                                Pharmacy {index + 1}
                                                            </p>
                                                            <h3 className="mt-0.5 truncate text-sm font-bold text-secondary sm:text-base">
                                                                {order.pharmacy_name}
                                                            </h3>
                                                        </div>
                                                    </div>

                                                    <StatusBadge status={order.status} />
                                                </div>

                                                <div className="p-5 sm:p-6">
                                                    {/* Order information */}
                                                    <div className="grid gap-3 sm:grid-cols-2">
                                                        <div className="rounded-lg border border-slate-100 bg-[#fafcfb] p-4">
                                                            <div className="flex items-center gap-2 text-slate-400">
                                                                <Wallet className="h-4 w-4" />
                                                                <p className="text-[10px] font-semibold uppercase tracking-wider">
                                                                    Order total
                                                                </p>
                                                            </div>

                                                            <p className="mt-2 text-lg font-bold text-secondary">
                                                                {money(
                                                                    order.original_total_piastres,
                                                                    data.checkout.currency
                                                                )}
                                                            </p>
                                                        </div>

                                                        <div className="rounded-lg border border-slate-100 bg-[#fafcfb] p-4">
                                                            <div className="flex items-center gap-2 text-slate-400">
                                                                <ShoppingBag className="h-4 w-4" />
                                                                <p className="text-[10px] font-semibold uppercase tracking-wider">
                                                                    Cash on delivery
                                                                </p>
                                                            </div>

                                                            {order.cod ? (
                                                                <>
                                                                    <p className="mt-2 text-sm font-bold text-secondary">
                                                                        {order.cod.status === "collected"
                                                                            ? "Payment collected"
                                                                            : order.cod.status === "uncollected"
                                                                                ? "Payment not collected"
                                                                                : statusLabel(order.cod.status)}
                                                                    </p>

                                                                    {order.cod.amount_due_piastres != null && (
                                                                        <p className="mt-1 text-xs text-slate-500">
                                                                            Amount due:{" "}
                                                                            {money(
                                                                                order.cod.amount_due_piastres,
                                                                                data.checkout.currency
                                                                            )}
                                                                        </p>
                                                                    )}
                                                                </>
                                                            ) : (
                                                                <p className="mt-2 text-sm font-semibold text-slate-600">
                                                                    Payment details pending
                                                                </p>
                                                            )}
                                                        </div>
                                                    </div>

                                                    {/* Progress timeline */}
                                                    <Progress status={order.status} />

                                                    {/* Rejection message */}
                                                    {order.rejection_message && (
                                                        <div className="mt-4 rounded-lg border border-red-100 bg-red-50/70 p-4">
                                                            <p className="text-[10px] font-bold uppercase tracking-wider text-red-700">
                                                                Pharmacy message
                                                            </p>
                                                            <p className="mt-2 text-sm leading-6 text-red-800">
                                                                {order.rejection_message}
                                                            </p>
                                                        </div>
                                                    )}

                                                    {/* Cancellation */}
                                                    {isAwaiting(order.status) && (
                                                        <div className="mt-5 flex flex-col justify-between gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center">
                                                            <p className="text-xs leading-5 text-slate-500">
                                                                You can cancel this order
                                                                while the pharmacy is
                                                                reviewing it.
                                                            </p>

                                                            <button
                                                                type="button"
                                                                disabled={!!busy}
                                                                onClick={() =>
                                                                    void cancelOrder(order.order_reference)
                                                                }
                                                                className="inline-flex items-center justify-center rounded-lg border border-red-200 px-4 py-2.5 text-xs font-semibold text-red-600 transition hover:border-red-300 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                                                            >
                                                                {busy === order.order_reference
                                                                    ? "Cancelling..."
                                                                    : "Cancel order"}
                                                            </button>
                                                        </div>
                                                    )}
                                                </div>
                                            </section>
                                        ))
                                    )}
                                </div>
                            </div>

                            {/* Sidebar */}
                            <aside className="space-y-4 lg:sticky lg:top-6">

                                {/* Checkout summary */}
                                <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                                    <div className="border-b border-slate-100 px-5 py-4">
                                        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                            Checkout summary
                                        </p>
                                        <h2 className="mt-1 text-base font-bold text-secondary">
                                            Payment overview
                                        </h2>
                                    </div>

                                    <div className="p-5">
                                        <p className="text-xs text-slate-500">
                                            Original checkout total
                                        </p>

                                        <p className="mt-1 text-2xl font-bold tracking-tight text-secondary">
                                            {money(
                                                data.checkout.original_total_piastres,
                                                data.checkout.currency
                                            )}
                                        </p>

                                        <div className="my-5 h-px bg-slate-100" />

                                        <div className="space-y-3">
                                            <div className="flex items-center justify-between gap-3 text-sm">
                                                <span className="text-slate-500">
                                                    Pharmacy orders
                                                </span>
                                                <span className="font-semibold text-secondary">
                                                    {data.orders.length}
                                                </span>
                                            </div>

                                            <div className="flex items-center justify-between gap-3 text-sm">
                                                <span className="text-slate-500">
                                                    Completed
                                                </span>
                                                <span className="font-semibold text-emerald-600">
                                                    {completedCount}
                                                </span>
                                            </div>

                                            <div className="flex items-center justify-between gap-3 text-sm">
                                                <span className="text-slate-500">
                                                    In progress
                                                </span>
                                                <span className="font-semibold text-primary">
                                                    {remainingCount}
                                                </span>
                                            </div>

                                            <div className="flex items-center justify-between gap-3 text-sm">
                                                <span className="text-slate-500">
                                                    Rejected / cancelled
                                                </span>
                                                <span className="font-semibold text-red-500">
                                                    {rejectedCount}
                                                </span>
                                            </div>
                                        </div>

                                        <div className="mt-5 rounded-lg bg-emerald-50 p-3.5">
                                            <div className="flex items-center gap-2 text-primary">
                                                <ShieldCheck className="h-4 w-4" />
                                                <span className="text-xs font-semibold">
                                                    Secure checkout
                                                </span>
                                            </div>
                                            <p className="mt-1.5 text-[11px] leading-5 text-slate-600">
                                                Your checkout information is
                                                associated with your MediCheck
                                                account.
                                            </p>
                                        </div>
                                    </div>
                                </section>

                                {/* Live updates */}
                                <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                                    <div className="flex items-center gap-3">
                                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-primary">
                                            <RefreshCw
                                                className={`h-4 w-4 ${refreshing ? "animate-spin" : ""
                                                    }`}
                                            />
                                        </div>

                                        <div>
                                            <h3 className="text-sm font-bold text-secondary">
                                                Live order updates
                                            </h3>
                                            <p className="mt-0.5 text-[11px] text-slate-400">
                                                Automatic status checking
                                            </p>
                                        </div>
                                    </div>

                                    <p className="mt-3 text-xs leading-5 text-slate-500">
                                        We check for new pharmacy updates every
                                        30 seconds while this page is visible.
                                    </p>

                                    <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3 text-xs font-semibold text-primary">
                                        <span className="h-2 w-2 rounded-full bg-primary animate-pulse" />
                                        {refreshing
                                            ? "Checking for updates..."
                                            : "Automatic tracking active"}
                                    </div>
                                </section>

                                {/* Order history link */}
                                <Link
                                    href="/pharmacy/orders"
                                    className="group flex items-center justify-between rounded-xl border border-slate-200 bg-white px-5 py-4 text-sm font-semibold text-secondary shadow-sm transition hover:border-emerald-200 hover:text-primary hover:shadow-md"
                                >
                                    View all my orders
                                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                                </Link>
                            </aside>
                        </div>
                    )}

                    <footer className="mt-10 border-t border-slate-200 pt-5 text-center">
                        <p className="text-[10px] font-semibold tracking-wider text-slate-400">
                            MEDICHECK PHARMACY
                        </p>
                        <p className="mt-1 text-[10px] text-slate-400">
                            Connecting Healthcare. Digitizing Pharmacy Infrastructure.
                        </p>
                    </footer>
                </div>
            </main>

            <style jsx global>{`
                @keyframes mcFadeUp {
                    from {
                        opacity: 0;
                        transform: translateY(10px);
                    }
                    to {
                        opacity: 1;
                        transform: translateY(0);
                    }
                }

                .mc-enter {
                    animation: mcFadeUp 0.4s ease both;
                }

                .mc-card-enter {
                    animation: mcFadeUp 0.45s ease both;
                }

                @media (prefers-reduced-motion: reduce) {
                    .mc-enter,
                    .mc-card-enter {
                        animation: none !important;
                    }

                    *,
                    *::before,
                    *::after {
                        scroll-behavior: auto !important;
                        transition-duration: 0.01ms !important;
                    }
                }
            `}</style>
        </PharmacyShell>
    );
}
