"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { LogOut } from "lucide-react"

import { Button } from "@/components/ui/button"
import { LanguageSwitcher, useLanguage } from "@/lib/i18n"
import { getToken } from "@/lib/auth-client"
import { pharmacyRequest, type PharmacyApplication } from "@/lib/api/pharmacy-applications"

import { OwnerProfile } from "@/components/pharmacy/owner-profile"
import { OwnerExpiry } from "@/components/pharmacy/owner-expiry"
import { OverviewCharts, type ChartOrder } from "@/components/pharmacy/overview-charts"
import { ExpiryAlerts } from "@/components/pharmacy/expiry-alerts"
import type { ExpiryFilter } from "@/lib/pharmacy-expiry"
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

export function OwnerDashboard({
  application,
  preview = false,
  staffMode = false,
}: {
  application: PharmacyApplication
  preview?: boolean
  staffMode?: boolean
}) {
  const router = useRouter()
  const { t } = useLanguage()
  const locale = t("متوفر") === "متوفر" ? "ar-EG" : "en-GB"

  const [inventory, setInventory] = useState<Inventory | null>(null)
  const [orderCount, setOrderCount] = useState<number | null>(null)
  const [recentOrders, setRecentOrders] = useState<ChartOrder[] | null>(null)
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
    "overview" | "analytics" | "inventory" | "expiry" | "orders" | "notifications" | "profile"
  >(staffMode ? "orders" : "overview")

  const [expiryFilter, setExpiryFilter] = useState<ExpiryFilter>("month")
  const [refreshKey, setRefreshKey] = useState(0)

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
  // تحميل بيانات لوحة التحكم
  // --------------------------------------------------

  // Orders and sync status do not depend on the inventory filters, so paging does not refetch them.
  useEffect(() => {
    if (preview) return
    let active = true

    pharmacyRequest<{ total: number; orders?: ChartOrder[] }>(
      "/api/pharmacy/orders?limit=100",
      { headers: { "X-Pharmacy-ID": application.pharmasync_id } }
    )
      .then((result) => {
        if (!active) return
        setOrderCount(result.total)
        setRecentOrders(result.orders ?? [])
      })
      .catch(() => {
        if (active && staffMode) setError(t("الطلبات غير متاحة مؤقتًا. يُرجى المحاولة مرة أخرى."))
      })

    if (!staffMode) {
      pharmacyRequest<Record<string, unknown>>("/api/pharmacy-portal/sync-status")
        .then((result) => { if (active) setSync(result) })
        .catch(() => { /* keep the last known status */ })
    }

    return () => { active = false }
  }, [preview, staffMode, application.pharmasync_id, refreshKey])

  const load = useCallback(async () => {
    if (preview || staffMode) {
      setLoading(false)
      return
    }

    setLoading(true)
    setError("")

    const params = new URLSearchParams({
      limit: "25",
      offset: String(offset),
      q: search,
      availability,
      category_key: category,
    })

    try {
      setInventory(await pharmacyRequest<Inventory>(`/api/pharmacy-portal/inventory?${params}`))
    } catch (reason) {
      setError(
        reason instanceof Error
          ? `${t("تعذر تحديث المخزون، وقد تكون البيانات المعروضة قديمة.")} ${reason.message}`
          : t("تعذر تحديث المخزون، وقد تكون البيانات المعروضة قديمة.")
      )
    }

    setLoading(false)
  }, [offset, search, availability, category, preview, staffMode])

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
      ["expiry", t("الصلاحية")],
      ["orders", t("الطلبات")],
      ["notifications", t("الإشعارات")],
      ["profile", t("الملف الشخصي")],
    ] as const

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
      ? new Intl.DateTimeFormat(locale, {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Africa/Cairo",
      }).format(syncDate)
      : t("غير متاح")

  const syncAgeDays =
    syncDate && !Number.isNaN(syncDate.getTime())
      ? Math.floor((Date.now() - syncDate.getTime()) / 86_400_000)
      : null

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

            <span className="ms-1 text-xs font-semibold uppercase tracking-widest text-gray-400">
              {t("إدارة الصيدلية")}
            </span>
          </Link>

          <div className="flex items-center gap-3">
            <LanguageSwitcher />

            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={loggingOut}
              onClick={() => void handleLogout()}
              className="text-gray-600 transition-colors hover:bg-red-50 hover:text-red-600"
            >
              <LogOut className="me-1.5 h-4 w-4" />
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

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-secondary px-6 py-5 text-white">
          <div>
            <h1 className="text-2xl font-bold">{application.pharmacy_name}</h1>
            <p className="mt-1 text-sm text-blue-100">
              {staffMode ? t("طلبات فريق الصيدلية") : t("بوابة إدارة الصيدلية")} · {t("رقم PharmaSync:")}{" "}
              <bdi>{application.pharmasync_id}</bdi>
            </p>
          </div>

          <button
            onClick={() => { setRefreshKey(n => n + 1); void load() }}
            disabled={loading}
            className="rounded-xl border border-white/30 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/20 disabled:opacity-50"
          >
            {loading ? t("جارٍ التحديث…") : t("تحديث البيانات")}
          </button>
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
          <>
            <div className="mt-6 grid gap-4 md:grid-cols-3">
              {[
                {
                  label: t("المنتجات"),
                  value: inventory?.total != null ? inventory.total.toLocaleString(locale) : "—",
                  note: t("إجمالي سجلات المخزون الحالية"),
                },
                {
                  label: t("طلبات MediCheck"),
                  value: preview || orderCount == null ? "—" : orderCount.toLocaleString(locale),
                  note: t("الطلبات المسندة إلى صيدليتك"),
                },
                {
                  label: t("آخر مزامنة مكتملة"),
                  value: syncLabel,
                  note:
                    syncAgeDays != null && syncAgeDays >= 2
                      ? t("منذ {days} يومًا. البيانات قد تكون قديمة.", { days: syncAgeDays.toLocaleString(locale) })
                      : t("بتوقيت القاهرة"),
                  warn: syncAgeDays != null && syncAgeDays >= 2,
                },
              ].map((card) => (
                <article
                  key={card.label}
                  className={`rounded-2xl border p-5 ${card.warn ? "border-amber-300 bg-amber-50" : "border-slate-200 bg-white"}`}
                >
                  <p className="text-sm text-slate-600">{card.label}</p>
                  <p className="mt-2 text-2xl font-bold">{card.value}</p>
                  <p className="mt-1 text-xs text-slate-600">{card.note}</p>
                </article>
              ))}
            </div>

            <ExpiryAlerts
              preview={preview}
              refreshKey={refreshKey}
              onSelect={(filter) => {
                setExpiryFilter(filter)
                setSection("expiry")
              }}
            />

            <OverviewCharts
              preview={preview}
              refreshKey={refreshKey}
              categories={categories}
              orders={recentOrders}
            />
          </>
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
                  <option value="">{t("كل حالات التوفر")}</option>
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

              <table className="w-full min-w-[600px] text-start text-sm">
                <thead className="border-b text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-3 text-start">{t("المنتج")}</th>
                    <th className="text-start">{t("التوفر")}</th>
                    <th className="text-start">{t("العبوات المتاحة")}</th>
                    <th className="text-start">{t("السعر (جنيه)")}</th>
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
                          ? item.available_packs.toLocaleString(locale)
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
          <OwnerExpiry preview={preview} initialFilter={expiryFilter} refreshKey={refreshKey} />
        )}

        {/* ORDERS */}

        {section === "orders" && (
          <OwnerOrders
            preview={preview}
            pharmacyId={application.pharmasync_id}
          />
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