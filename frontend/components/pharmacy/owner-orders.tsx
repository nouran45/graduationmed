"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { ApiError, apiJson } from "@/lib/auth-client"
import { useLanguage } from "@/lib/i18n"

type Line = {
  product_id: string
  product_name: string
  quantity: number
  unit_price_piastres: number | null
}
type Order = {
  order_reference: string
  created_at: string
  status: string
  fulfilment_status: string
  fulfilment_method: string
  payment_method: string
  payment_status: string
  total_piastres: number
  currency: string
  customer: { name: string; email: string | null; contact_phone: string | null }
  lines: Line[]
  status_history: Array<{ status: string; at: string; actor_type: string | null }>
  rejection_message: string | null
  cod?: { status?: string; receipt_reference?: string } | null
}
type OrderPage = {
  orders: Order[]
  total: number
  counts: Record<string, number>
  latest_order_reference: string | null
}

const filters = [
  ["all", "كل الطلبات"],
  ["pending_pharmacy", "بانتظار المراجعة"],
  ["accepted", "مقبول"],
  ["preparing", "قيد التجهيز"],
  ["ready", "جاهز"],
  ["out_for_delivery", "في الطريق للتوصيل"],
  ["completed", "مكتمل"],
  ["rejected", "مرفوض"],
  ["cancelled", "ملغي"],
] as const

const rejectionReasons = [
  ["unavailable", "صنف أو أكثر غير متوفر"],
  ["cannot_fulfill", "لا تستطيع الصيدلية تنفيذ هذا الطلب"],
  ["contact_pharmacy", "يرجى التواصل مع الصيدلية"],
] as const

// Display-only labels. Unknown values fall back to the original text.
const statusLabels: Record<string, string> = Object.fromEntries(filters.slice(1))
const methodLabels: Record<string, string> = { pickup: "استلام من الصيدلية", delivery: "توصيل" }
const paymentStatusLabels: Record<string, string> = {
  pending: "قيد الانتظار",
  paid: "تم الدفع",
  collected: "تم التحصيل",
  failed: "فشل",
  refunded: "تم الاسترداد",
}
const statusText = (value: string) => statusLabels[value] ?? value.replaceAll("_", " ")
const methodText = (value: string) => methodLabels[value] ?? value
const paymentStatusText = (value: string) => paymentStatusLabels[value] ?? value

export function OwnerOrders({ preview = false, pharmacyId }: { preview?: boolean; pharmacyId: string }) {
  const { t } = useLanguage()
  const [page, setPage] = useState<OrderPage | null>(null)
  const [status, setStatus] = useState<string>("all")
  const [query, setQuery] = useState("")
  const [search, setSearch] = useState("")
  const [offset, setOffset] = useState(0)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)
  const [busyReference, setBusyReference] = useState("")
  const [rejectReason, setRejectReason] = useState<Record<string, string>>({})
  const [expiryReviewed, setExpiryReviewed] = useState<Record<string, boolean>>({})
  const [prescriptionReviewed, setPrescriptionReviewed] = useState<Record<string, boolean>>({})
  const [expanded, setExpanded] = useState<string | null>(null)
  const [newOrder, setNewOrder] = useState(false)
  const previousLatestReference = useRef<string | null>(null)
  const hasLoadedLatestReference = useRef(false)

  const load = useCallback(async (silent = false) => {
    if (preview) return
    if (!silent) setLoading(true)
    setError("")
    const params = new URLSearchParams({
      status,
      q: search,
      limit: "50",
      offset: String(offset),
    })
    try {
      const result = await apiJson<OrderPage>(`/api/pharmacy/orders?${params}`, {
        cache: "no-store",
        headers: { "X-Pharmacy-ID": pharmacyId },
      })
      if (!hasLoadedLatestReference.current) {
        hasLoadedLatestReference.current = true
        previousLatestReference.current = result.latest_order_reference
      } else if (
        result.latest_order_reference
        && result.latest_order_reference !== previousLatestReference.current
      ) {
        setNewOrder(true)
      }
      previousLatestReference.current = result.latest_order_reference
      setPage(result)
    } catch (e) {
      setError(e instanceof ApiError && e.status === 403
        ? t("حسابك غير مصرح له بالوصول إلى صندوق طلبات صيدلية معتمدة. اطلب من المسؤول التحقق من صلاحية وصولك إلى الصيدلية.")
        : e instanceof Error ? e.message : t("تعذر تحميل الطلبات."))
    } finally {
      if (!silent) setLoading(false)
    }
  }, [offset, pharmacyId, preview, search, status])

  useEffect(() => {
    void load()
    if (preview) return
    const timer = window.setInterval(() => { void load(true) }, 10000)
    return () => window.clearInterval(timer)
  }, [load, preview])

  async function act(orderReference: string, action: string, body?: object) {
    setBusyReference(orderReference)
    setError("")
    try {
      await apiJson(`/api/pharmacy/orders/${orderReference}/${action}`, {
        method: "POST",
        headers: { "X-Pharmacy-ID": pharmacyId },
        ...(body ? { body: JSON.stringify(body) } : {}),
      })
      await load(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : t("تعذر حفظ إجراء الطلب."))
    } finally {
      setBusyReference("")
    }
  }

  const counts = page?.counts ?? {}
  return <section className="mt-7 rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h2 className="text-xl font-semibold">{t("طلبات MediCheck")}</h2>
        <p className="mt-1 text-sm text-slate-500">{t("الطلبات خاصة بصيدليتك المعتمدة وتتحدث تلقائيًا كل 10 ثوانٍ.")}</p>
      </div>
      <button type="button" onClick={() => void load()} disabled={preview || loading} className="rounded-lg border px-4 py-2 text-sm font-semibold disabled:opacity-50">{loading ? t("جارٍ التحميل…") : t("تحديث الطلبات")}</button>
    </div>
    {preview ? (
      <p className="mt-5 text-sm text-slate-500">{t("سجّل الدخول بحساب صيدلية معتمد لعرض الطلبات.")}</p>
    ) : <>
      {newOrder && <div role="status" className="mt-5 flex items-center justify-between gap-3 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-900"><span>{t("يوجد طلب جديد على MediCheck.")}</span><button type="button" onClick={() => setNewOrder(false)} className="font-semibold underline">{t("إغلاق")}</button></div>}
      {error && <p role="alert" className="mt-5 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <div className="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {filters.slice(1).map(([key, label]) => <button key={key} type="button" onClick={() => { setOffset(0); setStatus(key) }} aria-pressed={status === key} className={`rounded-lg border px-3 py-2 text-left text-xs ${status === key ? "border-primary bg-green-50 text-primary" : "text-slate-600"}`}>
          {label}<span className="ml-2 font-bold">{counts[key] ?? "—"}</span>
        </button>)}
      </div>
      <form className="mt-5 flex flex-wrap gap-2" onSubmit={event => { event.preventDefault(); setOffset(0); setSearch(query.trim()) }}>
        <select aria-label={t("تصفية الطلبات حسب الحالة")} value={status} onChange={event => { setOffset(0); setStatus(event.target.value) }} className="rounded-lg border bg-white px-3 py-2 text-sm">
          {filters.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        <input aria-label={t("البحث في الطلبات")} value={query} onChange={event => setQuery(event.target.value)} placeholder={t("رقم الطلب أو العميل أو المنتج")} className="min-w-56 flex-1 rounded-lg border px-3 py-2 text-sm" />
        <button className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white">{t("بحث")}</button>
      </form>
      {loading && !page ? <p role="status" className="mt-5 text-sm text-slate-500">{t("جارٍ تحميل الطلبات…")}</p>
        : page?.orders.length === 0 ? <p className="mt-5 text-sm text-slate-500">{t("لا توجد طلبات تطابق هذا التصفية.")}</p>
          : <div className="mt-5 space-y-4">
            {page?.orders.map(order => {
              const busy = busyReference === order.order_reference
              const isLocal = order.fulfilment_status === "local"
              const canReview = order.status === "pending_pharmacy" && isLocal
              return <article key={order.order_reference} className="rounded-xl border border-slate-200 p-4">
                <div className="flex flex-wrap justify-between gap-2">
                  <div>
                    <p className="font-semibold">{order.order_reference}</p>
                    <p className="mt-1 text-xs text-slate-500">{new Date(order.created_at).toLocaleString("ar-EG", { timeZone: "Africa/Cairo" })} · {methodText(order.fulfilment_method)}</p>
                  </div>
                  <span className="h-fit rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">{statusText(order.status)}</span>
                </div>
                <div className="mt-4 grid gap-1 text-sm text-slate-700 sm:grid-cols-2">
                  <p>{t("العميل:")} {order.customer.name}</p>
                  <p>{t("الهاتف:")} {order.customer.contact_phone || t("غير متوفر")}</p>
                  <p>{t("البريد الإلكتروني:")} {order.customer.email || t("غير متوفر")}</p>
                  <p>{t("الدفع:")} {order.payment_method.toUpperCase()} · {paymentStatusText(order.payment_status)}</p>
                </div>
                <ul className="mt-4 space-y-1 text-sm text-slate-700">
                  {order.lines.map(line => <li key={line.product_id}>{line.product_name} × {line.quantity} {line.unit_price_piastres !== null && `· ${(line.unit_price_piastres / 100).toFixed(2)} جنيه للوحدة`}</li>)}
                </ul>
                <p className="mt-4 text-sm font-semibold">{t("الإجمالي: {total} جنيه مصري", { total: (order.total_piastres / 100).toFixed(2) })}</p>
                {order.status === "pending_pharmacy" &&
                  order.fulfilment_status !== "local" && (
                    <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                      {t("هذا طلب قديم ويحتاج إلى تسوية من الإدارة.")}
                    </p>
                  )}
                {order.rejection_message && <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{t("رسالة للعميل:")} {order.rejection_message}</p>}
                <button type="button" aria-expanded={expanded === order.order_reference} onClick={() => setExpanded(current => current === order.order_reference ? null : order.order_reference)} className="mt-4 text-sm font-semibold text-primary underline">{expanded === order.order_reference ? t("إخفاء التفاصيل") : t("تفاصيل الطلب والسجل")}</button>
                {expanded === order.order_reference && <ol className="mt-3 space-y-2 border-l-2 border-slate-200 pl-4 text-xs text-slate-600">{order.status_history.map((entry, index) => <li key={`${entry.status}-${entry.at}-${index}`}><strong className="capitalize">{statusText(entry.status)}</strong> · {new Date(entry.at).toLocaleString("ar-EG", { timeZone: "Africa/Cairo" })}</li>)}</ol>}
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {canReview && <>
                    <fieldset className="basis-full space-y-2 rounded-lg bg-slate-50 p-3 text-sm">
                      <legend className="font-semibold">{t("مراجعة مطلوبة قبل القبول")}</legend>
                      <label className="flex items-start gap-2">
                        <input type="checkbox" checked={expiryReviewed[order.order_reference] === true} onChange={event => setExpiryReviewed(current => ({ ...current, [order.order_reference]: event.target.checked }))} />
                        <span>{t("راجعت بيانات تاريخ الصلاحية وتأكدت من أن المنتجات غير منتهية الصلاحية.")}</span>
                      </label>
                      <label className="flex items-start gap-2">
                        <input type="checkbox" checked={prescriptionReviewed[order.order_reference] === true} onChange={event => setPrescriptionReviewed(current => ({ ...current, [order.order_reference]: event.target.checked }))} />
                        <span>{t("تأكدت من استيفاء متطلبات الوصفة الطبية، مع استخدام إجراء المراجعة المعتمد عند اللزوم.")}</span>
                      </label>
                      <p className="text-xs text-slate-600">{t("لا ترتبط الطلبات حاليًا بمرفقات وصفات طبية؛ تحقق من أي وصفة مطلوبة عبر إجراءات الصيدلية المعتمدة لديك.")}</p>
                    </fieldset>
                    <button type="button" disabled={busy || expiryReviewed[order.order_reference] !== true || prescriptionReviewed[order.order_reference] !== true} onClick={() => void act(order.order_reference, "decision", { decision: "accept", expiry_reviewed: true, prescription_reviewed: true })} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{t("قبول")}</button>
                    <select aria-label={`سبب رفض الطلب ${order.order_reference}`} value={rejectReason[order.order_reference] || rejectionReasons[1][0]} onChange={event => setRejectReason(current => ({ ...current, [order.order_reference]: event.target.value }))} className="rounded-lg border px-2 py-2 text-sm">{rejectionReasons.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
                    <button type="button" disabled={busy} onClick={() => void act(order.order_reference, "decision", { decision: "reject", reason: rejectReason[order.order_reference] || "cannot_fulfill" })} className="rounded-lg border border-red-300 px-4 py-2 text-sm font-semibold text-red-700 disabled:opacity-50">{t("رفض")}</button>
                  </>}
                  {isLocal && order.status === "accepted" && <button type="button" disabled={busy} onClick={() => void act(order.order_reference, "prepare")} className="rounded-lg border px-4 py-2 text-sm font-semibold disabled:opacity-50">{t("بدء التجهيز")}</button>}
                  {isLocal && order.status === "preparing" && <button type="button" disabled={busy} onClick={() => void act(order.order_reference, "ready")} className="rounded-lg border px-4 py-2 text-sm font-semibold disabled:opacity-50">{t("تحديد كجاهز")}</button>}
                  {isLocal && order.fulfilment_method === "pickup" && order.status === "ready" && <button type="button" disabled={busy} onClick={() => void act(order.order_reference, "complete")} className="rounded-lg border px-4 py-2 text-sm font-semibold disabled:opacity-50">{t("تأكيد اكتمال الاستلام")}</button>}
                  {isLocal && order.fulfilment_method === "delivery" && order.status === "ready" && <button type="button" disabled={busy} onClick={() => void act(order.order_reference, "out-for-delivery")} className="rounded-lg border px-4 py-2 text-sm font-semibold disabled:opacity-50">{t("خرج للتوصيل")}</button>}
                  {isLocal && order.status === "out_for_delivery" && <button type="button" disabled={busy} onClick={() => void act(order.order_reference, "complete")} className="rounded-lg border px-4 py-2 text-sm font-semibold disabled:opacity-50">{t("تأكيد التسليم")}</button>}
                  {isLocal && order.status === "completed" && order.fulfilment_method === "pickup" && order.payment_method === "cod" && order.cod?.status !== "collected" && <button type="button" disabled={busy} onClick={() => void act(order.order_reference, "cash-collection")} className="rounded-lg border px-4 py-2 text-sm font-semibold disabled:opacity-50">{t("تسجيل تحصيل الدفع عند الاستلام")}</button>}
                  {order.cod?.status === "collected" && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{t("تم تحصيل الدفع عند الاستلام · الإيصال {receipt}", { receipt: order.cod.receipt_reference || t("مسجل") })}</p>}
                </div>
              </article>
            })}
          </div>}
      <div className="mt-5 flex items-center justify-between text-sm text-slate-600">
        <span>{page ? `${Math.min(offset + 1, page.total)}–${Math.min(offset + 50, page.total)} من ${page.total}` : ""}</span>
        <div className="flex gap-2"><button type="button" disabled={offset === 0 || loading} onClick={() => setOffset(Math.max(0, offset - 50))} className="rounded-lg border px-3 py-2 disabled:opacity-40">{t("السابق")}</button><button type="button" disabled={!page || offset + 50 >= page.total || loading} onClick={() => setOffset(offset + 50)} className="rounded-lg border px-3 py-2 disabled:opacity-40">{t("التالي")}</button></div>
      </div>
    </>}
  </section>
}