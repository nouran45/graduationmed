
"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { LogOut } from "lucide-react"

import { Button } from "@/components/ui/button"
import { getToken } from "@/lib/auth-client"
import { pharmacyRequest, type PharmacyApplication } from "@/lib/api/pharmacy-applications"
import { useLanguage } from "@/lib/i18n"

import { OwnerProfile } from "@/components/pharmacy/owner-profile"
import { OwnerExpiry } from "@/components/pharmacy/owner-expiry"
import { OwnerAnalytics } from "@/components/pharmacy/owner-analytics"
import { OwnerOrders } from "@/components/pharmacy/owner-orders"

const API_BASE = (
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000"
).replace(/\/$/, "")

type Item = {
  id: string | number
  name?: string
  name_ar?: string
  description?: string | null
  barcode?: string
  price?: number | null
  availability?: string
  available_packs?: number | null
}

type Category = {
  category_key: string
  name?: string
  name_ar?: string
  product_count?: number
}

type Inventory = {
  total: number
  items: Item[]
}

type OrderSummary = {
  total: number
}

export function OwnerDashboard({
  application,
  preview = false,
  staffMode = false,
}: {
  application: PharmacyApplication
  preview?: boolean
  staffMode?: boolean
}) {
  const { t } = useLanguage()
  const router = useRouter()

  const [inventory, setInventory] = useState<Inventory | null>(null)
  const [orderCount, setOrderCount] = useState<number | null>(null)
  const [sync, setSync] = useState<Record<string, unknown> | null>(null)

  const [query, setQuery] = useState("")
  const [search, setSearch] = useState("")
  const [categories, setCategories] = useState<Category[]>([])
  const [category, setCategory] = useState("")
  const [categoryError, setCategoryError] = useState("")
  const [availability, setAvailability] = useState("")
  const [offset, setOffset] = useState(0)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  const [loggingOut, setLoggingOut] = useState(false)

  const [section, setSection] = useState<
    "overview" | "analytics" | "inventory" | "expiry" | "orders" | "stock" | "notifications" | "profile"
  >(staffMode ? "orders" : "overview")

  const [stockRunId, setStockRunId] = useState("")
  const [stock, setStock] = useState<{
    run_id: number
    increases: number
    decreases: number
    items: Array<Record<string, unknown>>
  } | null>(null)

  const [stockLoading, setStockLoading] = useState(false)
  const [stockError, setStockError] = useState("")

  // --------------------------------------------------
  // تسجيل الخروج
  // --------------------------------------------------

  async function handleLogout() {
    if (loggingOut) return

    setLoggingOut(true)

    const token = getToken()

    try {
      if (token) {
        await fetch(`${API_BASE}/logout`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        })
      }
    } catch (error) {
      console.error("Logout request failed:", error)
    } finally {
      localStorage.removeItem("access_token")
      localStorage.removeItem("user")
      localStorage.removeItem("isLoggedIn")

      router.replace("/")
      router.refresh()
    }
  }

  // --------------------------------------------------
  // تحميل التصنيفات
  // --------------------------------------------------

  useEffect(() => {
    if (preview || staffMode) return

    let active = true

    async function loadCategories() {
      try {
        const all: Category[] = []

        for (let offset = 0; offset <= 1000000; offset += 500) {
          const page = await pharmacyRequest<{ items: Category[] }>(
            `/api/pharmacy-portal/categories?offset=${offset}`
          )

          if (!Array.isArray(page.items)) {
            throw new Error("Invalid categories response")
          }

          all.push(...page.items)

          if (page.items.length < 500) break
        }

        if (active) {
          setCategories(all)
          setCategoryError("")
        }
      } catch {
        if (active) {
          setCategoryError(
            t("تعذر تحميل التصنيفات. يُرجى تحديث الصفحة.")
          )
        }
      }
    }

    void loadCategories()

    return () => {
      active = false
    }
  }, [preview, staffMode])

  // --------------------------------------------------
  // تغييرات المخزون
  // --------------------------------------------------

  async function loadStockChanges() {
    if (!stockRunId.trim()) {
      setStockError(t("أدخل رقم عملية المزامنة."))
      return
    }

    setStockLoading(true)
    setStockError("")
    setStock(null)

    try {
      const result = await pharmacyRequest<{
        run_id: number
        increases: number
        decreases: number
        items: Array<Record<string, unknown>>
      }>(
        `/api/pharmacy-portal/stock-changes?run_id=${encodeURIComponent(
          stockRunId.trim()
        )}`
      )

      setStock(result)
    } catch (error) {
      setStockError(
        error instanceof Error
          ? error.message
          : t("تعذر تحميل تغييرات المخزون.")
      )
    } finally {
      setStockLoading(false)
    }
  }

  // --------------------------------------------------
  // تحميل بيانات لوحة التحكم
  // --------------------------------------------------

  const load = useCallback(async () => {
    if (preview) {
      setLoading(false)
      return
    }

    setLoading(true)
    setError("")

    if (staffMode) {
      try {
        const result = await pharmacyRequest<OrderSummary>(
          "/api/pharmacy/orders?limit=1",
          {
            headers: {
              "X-Pharmacy-ID": application.pharmasync_id,
            },
          }
        )

        setOrderCount(result.total)
      } catch {
        setOrderCount(null)
        setError(t("الطلبات غير متاحة مؤقتًا. يُرجى المحاولة مرة أخرى."))
      }

      setLoading(false)
      return
    }

    const params = new URLSearchParams({
      limit: "25",
      offset: String(offset),
      q: search,
      availability,
      category_key: category,
    })

    const results = await Promise.allSettled([
      pharmacyRequest<Inventory>(
        `/api/pharmacy-portal/inventory?${params}`
      ),

      pharmacyRequest<OrderSummary>(
        "/api/pharmacy/orders?limit=1",
        {
          headers: {
            "X-Pharmacy-ID": application.pharmasync_id,
          },
        }
      ),

      pharmacyRequest<Record<string, unknown>>(
        "/api/pharmacy-portal/sync-status"
      ),
    ])

    if (results[0].status === "fulfilled") {
      setInventory(results[0].value)
    } else {
      setInventory(null)

      const reason = results[0].reason

      setError(
        reason instanceof Error
          ? t("تعذر تحميل المخزون. {message}", { message: reason.message })
          : t("تعذر تحميل المخزون. يُرجى المحاولة مرة أخرى.")
      )
    }

    if (results[1].status === "fulfilled") {
      setOrderCount(results[1].value.total)
    } else {
      setOrderCount(null)
    }

    if (results[2].status === "fulfilled") {
      setSync(results[2].value)
    } else {
      setSync(null)
    }

    setLoading(false)
  }, [
    offset,
    search,
    availability,
    category,
    preview,
    staffMode,
    application.pharmasync_id,
  ])

  useEffect(() => {
    void load()
  }, [load])

  // --------------------------------------------------
  // بيانات لوحة التحكم
  // --------------------------------------------------

  const tabs = staffMode
    ? [["orders", t("الطلبات")]] as const
    : [
      ["overview", t("نظرة عامة")],
      ["analytics", t("التحليلات")],
      ["inventory", t("المخزون")],
      ["orders", t("الطلبات")],
      ["notifications", t("الإشعارات")],
      ["profile", t("الملف الشخصي")],
    ] as const

  const syncNote =
    typeof sync?.note === "string"
      ? sync.note
      : sync
        ? t("معلومات المزامنة متاحة.")
        : t("حالة المزامنة غير متاحة.")

  const latestSync =
    sync?.latest_sync && typeof sync.latest_sync === "object"
      ? (sync.latest_sync as Record<string, unknown>)
      : null

  const syncDate =
    typeof latestSync?.completed_at === "string"
      ? new Date(latestSync.completed_at)
      : null

  const syncLabel =
    syncDate && !Number.isNaN(syncDate.getTime())
      ? new Intl.DateTimeFormat("ar-EG", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Africa/Cairo",
      }).format(syncDate)
      : t("غير متاح")

  // --------------------------------------------------
  // العرض
  // --------------------------------------------------

  return (
    <main className="min-h-screen bg-[#f6f8fb] text-secondary">

      {/* HEADER */}

      <header className="border-b border-gray-100 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-5">

          <Link href="" className="text-xl font-bold text-secondary">
            Medi<span className="text-primary">Check</span>

            <span className="ml-1 text-xs font-semibold uppercase tracking-widest text-gray-400">
              {t("إدارة الصيدلية")}
            </span>
          </Link>

          <div className="flex items-center gap-3">

            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={loggingOut}
              onClick={() => void handleLogout()}
              className="text-gray-600 transition-colors hover:bg-red-50 hover:text-red-600"
            >
              <LogOut className="mr-1.5 h-4 w-4" />
              {loggingOut ? t("جارٍ تسجيل الخروج…") : t("تسجيل الخروج")}
            </Button>

          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-5 py-10">

        {/* PREVIEW NOTICE */}

        {preview && (
          <p
            role="status"
            className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900"
          >
            {t("هذه معاينة للصفحة فقط: لم تتم الموافقة على أي حساب، ولن يتم تحميل بيانات الصيدلية.")}
          </p>
        )}

        {/* HERO */}

        <div className="relative overflow-hidden rounded-3xl bg-secondary px-6 py-8 text-white shadow-lg sm:px-10 sm:py-10">

          <div className="pointer-events-none absolute -right-10 -top-20 h-64 w-64 rounded-full bg-primary/20 blur-3xl" />

          <div className="relative flex flex-wrap items-end justify-between gap-5">

            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-green-300">
                {staffMode
                  ? t("طلبات فريق الصيدلية")
                  : t("بوابة إدارة الصيدلية")}
              </p>

              <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
                {application.pharmacy_name}
              </h1>

              <p className="mt-3 text-sm text-blue-100">
                {t("مساحة عمل الصيدلية · رقم PharmaSync:")}{" "}
                {application.pharmasync_id}
              </p>
            </div>

            <button
              onClick={() => void load()}
              disabled={loading}
              className="rounded-xl border border-white/30 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/20 disabled:opacity-50"
            >
              {loading ? t("جارٍ التحديث…") : t("تحديث البيانات")}
            </button>

          </div>
        </div>

        {/* NAVIGATION */}

        <nav
          className="mt-7 flex gap-2 overflow-x-auto rounded-2xl border border-gray-100 bg-white p-2 shadow-sm"
          aria-label={t("بوابة الصيدلية")}
        >
          {tabs.map(([key, label]) => (
            <button
              key={key}
              onClick={() => setSection(key)}
              aria-current={section === key ? "page" : undefined}
              className={`whitespace-nowrap rounded-xl px-5 py-3 text-sm font-semibold transition-colors ${section === key
                  ? "bg-accent text-primary"
                  : "text-gray-500 hover:bg-gray-50 hover:text-secondary"
                }`}
            >
              {label}
            </button>
          ))}
        </nav>

        {/* GENERAL ERROR */}

        {error && (
          <p
            role="alert"
            className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-800"
          >
            {error}
          </p>
        )}

        {/* OVERVIEW */}

        {section === "overview" && (
          <div className="mt-7 grid gap-4 md:grid-cols-3">

            <article className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
              <p className="text-sm text-slate-500">{t("المنتجات")}</p>
              <p className="mt-3 text-3xl font-semibold">
                {inventory?.total != null
                  ? inventory.total.toLocaleString("ar-EG")
                  : "—"}
              </p>
              <p className="mt-2 text-xs text-slate-500">
                {t("إجمالي سجلات المخزون الحالية")}
              </p>
            </article>

            <article className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
              <p className="text-sm text-slate-500">{t("طلبات MediCheck")}</p>
              <p className="mt-3 text-3xl font-semibold">
                {preview || orderCount == null ? "—" : orderCount.toLocaleString("ar-EG")}
              </p>
              <p className="mt-2 text-xs text-slate-500">
                {t("الطلبات المسندة إلى صيدليتك")}
              </p>
            </article>

            <article className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
              <p className="text-sm text-slate-500">{t("مزامنة البيانات")}</p>
              <p className="mt-3 text-sm leading-6 text-slate-700">
                {syncNote}
              </p>
              <p className="mt-3 text-xs text-slate-500">
                {t("آخر مزامنة مكتملة: {sync} (القاهرة)", { sync: syncLabel })}
              </p>
            </article>

          </div>
        )}

        {/* ANALYTICS */}

        {section === "analytics" && (
          <OwnerAnalytics
            preview={preview}
            pharmacyId={application.pharmasync_id}
          />
        )}

        {/* INVENTORY */}

        {section === "inventory" && (
          <section className="mt-7 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">

            <div className="flex flex-wrap items-center justify-between gap-4">

              <div>
                <h2 className="text-xl font-semibold">{t("المخزون")}</h2>
                <p className="mt-1 text-sm text-slate-500">
                  {t("بيانات للعرض فقط من صيدليتك المرتبطة بنظام PharmaSync.")}
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  setOffset(0)
                  setSearch(query.trim())
                }}
                className="flex flex-wrap gap-2"
              >

                <select
                  aria-label={t("تصفية المخزون حسب التصنيف")}
                  value={category}
                  onChange={(e) => {
                    setOffset(0)
                    setCategory(e.target.value)
                  }}
                  className="max-w-56 rounded-lg border bg-white px-3 py-2 text-sm"
                >
                  <option value="">{t("كل التصنيفات")}</option>

                  {categories.map((item) => (
                    <option
                      key={item.category_key}
                      value={item.category_key}
                    >
                      {item.name_ar || item.name || item.category_key}
                      {item.product_count != null
                        ? ` (${item.product_count})`
                        : ""}
                    </option>
                  ))}
                </select>

                <select
                  aria-label={t("تصفية المخزون حسب التوفر")}
                  value={availability}
                  onChange={(e) => {
                    setOffset(0)
                    setAvailability(e.target.value)
                  }}
                  className="rounded-lg border bg-white px-3 py-2 text-sm"
                >
                  <option value=""> {t("كل حالات التوفر")}</option>
                  <option value="in_stock">{t("متوفر")}</option>
                  <option value="out_of_stock">{t("غير متوفر")}</option>
                  <option value="stale">{t("بيانات قديمة")}</option>
                  <option value="unknown">{t("غير معروف")}</option>
                </select>

                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  aria-label={t("البحث في المخزون")}
                  placeholder={t("ابحث عن المنتجات")}
                  className="w-48 rounded-lg border px-3 py-2 text-sm"
                />

                <button className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white">
                  {t("بحث")}
                </button>

              </form>
            </div>

            {categoryError && (
              <p role="alert" className="mt-4 text-sm text-red-700">
                {categoryError}
              </p>
            )}

            <div className="mt-5 overflow-x-auto">

              <table className="w-full min-w-[600px] text-left text-sm">
                <thead className="border-b text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-3">{t("المنتج")}</th>
                    <th>{t("التوفر")}</th>
                    <th>{t("العبوات المتاحة")}</th>
                    <th>{t("السعر (جنيه)")}</th>
                  </tr>
                </thead>

                <tbody>
                  {inventory?.items?.map((item) => (
                    <tr
                      key={String(item.id)}
                      className="border-b last:border-0"
                    >
                      <td className="py-4 font-medium">
                        {[
                          item.name_ar,
                          item.name,
                          item.description,
                        ].find(
                          (value) =>
                            value &&
                            value.trim() &&
                            value.trim() !== "*"
                        ) || t("منتج بدون اسم")}
                      </td>

                      <td>
                        {item.availability
                          ? ({
                              in_stock: t("متوفر"),
                              out_of_stock: t("غير متوفر"),
                              stale: t("بيانات قديمة"),
                              unknown: t("غير معروف"),
                            }[item.availability] ||
                              item.availability.replaceAll("_", " "))
                          : t("غير معروف")}
                      </td>

                      <td>
                        {item.available_packs != null
                          ? item.available_packs.toLocaleString("ar-EG")
                          : "—"}
                      </td>

                      <td>
                        {item.price != null
                          ? item.price.toFixed(2)
                          : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

            </div>

            {loading ? (
              <p className="py-6 text-sm text-slate-500">
                {t("جارٍ تحميل المخزون…")}
              </p>
            ) : !inventory?.items?.length && !error ? (
              <p className="py-6 text-sm text-slate-500">
                {t("لم يتم العثور على منتجات.")}
              </p>
            ) : null}

            <div className="mt-4 flex gap-3">

              <button
                disabled={offset === 0 || loading}
                onClick={() => setOffset(Math.max(0, offset - 25))}
                className="rounded-lg border px-3 py-2 text-sm disabled:opacity-40"
              >
                {t("السابق")}
              </button>

              <button
                disabled={
                  loading ||
                  !inventory ||
                  offset + 25 >= inventory.total
                }
                onClick={() => setOffset(offset + 25)}
                className="rounded-lg border px-3 py-2 text-sm disabled:opacity-40"
              >
                {t("التالي")}
              </button>

            </div>
          </section>
        )}

        {/* EXPIRY */}

        {section === "expiry" && (
          <OwnerExpiry preview={preview} />
        )}

        {/* ORDERS */}

        {section === "orders" && (
          <OwnerOrders
            preview={preview}
            pharmacyId={application.pharmasync_id}
          />
        )}

        {/* STOCK CHANGES */}

        {section === "stock" && (
          <section className="mt-7 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">

            <h2 className="text-xl font-semibold">{t("تغييرات المخزون")}</h2>

            <p className="mt-2 text-sm text-slate-500">
              {t("الزيادات والنقصان في الكميات الناتجة عن عملية مزامنة واحدة للمخزون. هذه حركات مخزون وليست مبيعات مؤكدة.")}
            </p>

            {preview ? (
              <p className="mt-6 text-sm text-slate-500">
                {t("يُرجى تسجيل الدخول لعرض تغييرات المخزون.")}
              </p>
            ) : (
              <>

                <form
                  className="mt-5 flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault()
                    void loadStockChanges()
                  }}
                >
                  <input
                    inputMode="numeric"
                    pattern="[0-9]*"
                    aria-label={t("رقم عملية المزامنة")}
                    value={stockRunId}
                    onChange={(e) => setStockRunId(e.target.value)}
                    placeholder={t("رقم عملية المزامنة")}
                    className="w-48 rounded-lg border px-3 py-2 text-sm"
                  />

                  <button
                    disabled={stockLoading}
                    className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    {stockLoading ? t("جارٍ التحميل…") : t("تحميل التغييرات")}
                  </button>
                </form>

                {stockError && (
                  <p
                    role="alert"
                    className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800"
                  >
                    {stockError}
                  </p>
                )}

                {stockLoading ? (
                  <p className="mt-5 text-sm text-slate-500">
                    {t("جارٍ تحميل تغييرات المخزون…")}
                  </p>
                ) : stock ? (
                  <>
                    <p className="mt-5 text-sm text-slate-600">
                      {t("{increases} زيادة · {decreases} نقصان", { increases: stock.increases.toLocaleString("ar-EG"), decreases: stock.decreases.toLocaleString("ar-EG") })}
                    </p>

                    {stock.items.length ? (
                      <div className="mt-4 overflow-x-auto">
                        <table className="w-full min-w-[700px] text-left text-sm">
                          <thead className="border-b text-xs uppercase text-slate-500">
                            <tr>
                              <th className="py-3">{t("المنتج")}</th>
                              <th>{t("التغيير")}</th>
                              <th>{t("الكمية السابقة")}</th>
                              <th>{t("الكمية الحالية")}</th>
                              <th>{t("تاريخ التسجيل")}</th>
                            </tr>
                          </thead>

                          <tbody>
                            {stock.items.map((item, index) => (
                              <tr
                                key={String(item.id ?? index)}
                                className="border-b"
                              >
                                <td className="py-4">
                                  {String(
                                    item.product_name || t("منتج بدون اسم")
                                  )}
                                </td>

                                <td>
                                  {String(
                                    item.movement_type === "increase"
                                      ? t("زيادة")
                                      : item.movement_type === "decrease"
                                        ? t("نقصان")
                                        : item.movement_type || t("غير معروف")
                                  )} (
                                  {String(item.quantity_delta ?? "—")})
                                </td>

                                <td>
                                  {String(
                                    item.previous_quantity_packs ?? "—"
                                  )}
                                </td>

                                <td>
                                  {String(
                                    item.current_quantity_packs ?? "—"
                                  )}
                                </td>

                                <td>
                                  {typeof item.recorded_at === "string"
                                    ? new Date(
                                      item.recorded_at
                                    ).toLocaleString("ar-EG", {
                                      timeZone: "Africa/Cairo",
                                    })
                                    : "—"}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="mt-5 text-sm text-slate-500">
                        {t("لم يتم تسجيل أي تغييرات في المخزون لهذه العملية ولهذه الصيدلية.")}
                      </p>
                    )}
                  </>
                ) : null}

              </>
            )}
          </section>
        )}

        {/* NOTIFICATIONS */}

        {section === "notifications" && (
          <section className="mt-7 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">

            <h2 className="text-xl font-semibold">{t("الإشعارات")}</h2>

            <p className="mt-2 text-sm text-slate-500">
              {t("تتحقق صفحة الطلبات من وجود طلبات جديدة من MediCheck كل 10 ثوانٍ أثناء فتحها، وتعرض إشعارًا داخل الصفحة عند وصول طلب جديد.")}
            </p>

          </section>
        )}

        {/* PROFILE */}

        {section === "profile" &&
          (preview ? (
            <section className="mt-7 rounded-2xl border bg-white p-6">
              <h2 className="text-xl font-semibold">
                {t("الملف الشخصي للصيدلية")}
              </h2>

              <p className="mt-2 text-sm text-slate-500">
                {t("بعد الموافقة على الحساب، ستتيح هذه الصفحة لمالك الصيدلية إدارة بيانات التواصل وساعات العمل وإعدادات التوصيل.")}
              </p>
            </section>
          ) : (
            <OwnerProfile />
          ))}

      </div>
    </main>
  )
}

