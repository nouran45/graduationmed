

"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { ArrowRight, ClipboardList, ShieldCheck, Store } from "lucide-react"
import { pharmacyRequest, PharmacySessionRequiredError, type PharmacyApplication } from "@/lib/api/pharmacy-applications"
import { OwnerDashboard } from "@/components/pharmacy/owner-dashboard"

const input = "mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"

// مسح الجلسة المرفوضة حتى لا تعيد صفحة تسجيل الدخول توجيه المستخدم إلى البوابة مباشرةً.
function clearSession() {
  for (const key of ["access_token", "user", "isLoggedIn"]) localStorage.removeItem(key)
}

export default function PharmacyPortal() {
  const [application, setApplication] = useState<PharmacyApplication | null>(null)
  const [staffApplications, setStaffApplications] = useState<PharmacyApplication[]>([])
  const [selectedStaffPharmacy, setSelectedStaffPharmacy] = useState("")
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [refreshError, setRefreshError] = useState("")
  const [error, setError] = useState("")
  const [form, setForm] = useState({ pharmacy_name: "", pharmasync_id: "", license_number: "", phone: "" })

  useEffect(() => {
    let active = true
    async function loadApplication() {
      try {
        const result = await pharmacyRequest<PharmacyApplication | null>("/api/pharmacy-applications/me")
        if (result) {
          if (active) { setApplication(result); setStaffApplications([]); setError(""); setRefreshError("") }
        } else {
          const accessible = await pharmacyRequest<PharmacyApplication[]>("/api/pharmacy-applications/accessible")
          if (active) {
            setApplication(null)
            setStaffApplications(accessible)
            setSelectedStaffPharmacy(current =>
              accessible.some(item => item.pharmasync_id === current)
                ? current
                : accessible.length === 1 ? accessible[0].pharmasync_id : "",
            )
            setError("")
            setRefreshError("")
          }
        }
      } catch (err) {
        if (active && err instanceof PharmacySessionRequiredError) {
          setApplication(null)
          setStaffApplications([])
          setSelectedStaffPharmacy("")
          setError("يُرجى تسجيل الدخول للمتابعة. جلسة MediCheck غير موجودة أو انتهت صلاحيتها.")
        } else if (active) {
          setError(err instanceof Error ? err.message : "تعذر تحميل طلبك.")
        }
      } finally { if (active) setLoading(false) }
    }
    void loadApplication()
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void loadApplication() }, 30000)
    const onFocus = () => { if (document.visibilityState === "visible") void loadApplication() }
    document.addEventListener("visibilitychange", onFocus)
    return () => { active = false; window.clearInterval(timer); document.removeEventListener("visibilitychange", onFocus) }
  }, [])

  // تؤدي الموافقة إلى تغيير دور الحساب، لذلك نحدّث بيانات المستخدم المخزنة.
  useEffect(() => {
    if (application?.status !== "approved") return
    pharmacyRequest<Record<string, unknown>>("/users/me")
      .then(user => localStorage.setItem("user", JSON.stringify(user)))
      .catch(err => console.error("Could not refresh the user:", err))
  }, [application?.status])

  async function refreshApplication() {
    setRefreshing(true); setRefreshError("")
    try {
      const result = await pharmacyRequest<PharmacyApplication | null>("/api/pharmacy-applications/me")
      if (result) {
        setApplication(result)
        setStaffApplications([])
      } else {
        const accessible = await pharmacyRequest<PharmacyApplication[]>("/api/pharmacy-applications/accessible")
        setApplication(null)
        setStaffApplications(accessible)
        setSelectedStaffPharmacy(current =>
          accessible.some(item => item.pharmasync_id === current)
            ? current
            : accessible.length === 1 ? accessible[0].pharmasync_id : "",
        )
      }
      setError("")
    }
    catch (err) {
      if (err instanceof PharmacySessionRequiredError) {
        setApplication(null)
        setStaffApplications([])
        setSelectedStaffPharmacy("")
        setError("يُرجى تسجيل الدخول للمتابعة. جلسة MediCheck غير موجودة أو انتهت صلاحيتها.")
        setRefreshError("")
      } else {
        setRefreshError(err instanceof Error ? err.message : "تعذر تحديث طلبك.")
      }
    }
    finally { setRefreshing(false) }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault(); setError(""); setBusy(true)
    try {
      setApplication(await pharmacyRequest<PharmacyApplication>("/api/pharmacy-applications", { method: "POST", body: JSON.stringify(form) }))
      setStaffApplications([])
    } catch (err) {
      if (err instanceof PharmacySessionRequiredError) {
        setApplication(null)
        setStaffApplications([])
        setSelectedStaffPharmacy("")
        setError("يُرجى تسجيل الدخول للمتابعة. جلسة MediCheck غير موجودة أو انتهت صلاحيتها.")
      } else {
        setError(err instanceof Error ? err.message : "حدث خطأ ما.")
      }
    }
    finally { setBusy(false) }
  }

  if (application?.status === "approved") return <OwnerDashboard application={application} />
  const selectedStaffApplication = staffApplications.find(item => item.pharmasync_id === selectedStaffPharmacy)
  if (selectedStaffApplication) return <OwnerDashboard application={selectedStaffApplication} staffMode />
  if (staffApplications.length > 0) return <main className="min-h-screen bg-[#f6f8fb] px-5 py-16 text-secondary"><section className="mx-auto max-w-2xl rounded-2xl border bg-white p-8 shadow-sm"><h1 className="text-2xl font-semibold">اختر صيدلية</h1><p className="mt-2 text-slate-600">اختر صيدلية معتمدة وحسابك الوظيفي مفعّل لديها.</p><div className="mt-6 space-y-3">{staffApplications.map(item => <button key={item.pharmasync_id} onClick={() => setSelectedStaffPharmacy(item.pharmasync_id)} className="flex w-full items-center justify-between rounded-xl border p-4 text-left hover:border-primary"><span><span className="block font-semibold">{item.pharmacy_name}</span><span className="mt-1 block text-sm text-slate-500">معرّف PharmaSync: {item.pharmasync_id}</span></span><ArrowRight size={18} /></button>)}</div></section></main>

  return <main className="min-h-screen bg-[#f6f8fb] text-secondary">
    <header className="border-b bg-white"><div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5"><Link href="/" className="text-xl font-bold text-secondary">Medi<span className="text-primary">Check</span> <span className="ml-1 text-xs font-semibold uppercase tracking-widest text-gray-400">إدارة الصيدلية</span></Link><Link href="/pharmacy" className="text-sm font-medium text-primary">زيارة المتجر ←</Link></div></header>
    <div className="mx-auto max-w-6xl px-5 py-10 md:py-16"><div className="grid gap-10 lg:grid-cols-[1fr_1.05fr]">
      <section className="rounded-3xl bg-secondary p-8 text-white shadow-lg md:p-10"><div className="mb-5 inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-primary"><Store size={14} /> شركاء الصيدليات</div><h1 className="max-w-lg text-4xl font-semibold tracking-tight md:text-5xl">اربط صيدليتك برعاية صحية أفضل.</h1><p className="mt-5 max-w-lg text-lg leading-8 text-blue-100">اربط صيدليتك المسجلة على PharmaSync بمنصة MediCheck لبدء استخدام حساب الشريك الخاص بك.</p><div className="mt-9 space-y-5 text-sm text-blue-100"><p className="flex gap-3"><ClipboardList className="shrink-0 text-primary" size={20} /> أرسل بيانات الصيدلية ومعرّف PharmaSync الخاص بها.</p><p className="flex gap-3"><ShieldCheck className="shrink-0 text-primary" size={20} /> يراجع المسؤول بيانات الملكية قبل تفعيل صلاحية الوصول.</p></div></section>
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm md:p-8" aria-live="polite">
        {loading ? <p className="text-slate-600">جارٍ تحميل طلبك...</p> : error && !application && error.includes("تسجيل الدخول") ? <div><h2 className="text-2xl font-semibold">سجّل الدخول للبدء</h2><p className="mt-3 text-slate-600">أنشئ حسابًا على MediCheck أو سجّل الدخول قبل ربط صيدليتك.</p><div className="mt-6 flex gap-4"><Link className="rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-white" href="/login?next=/pharmacy/portal" onClick={clearSession}>تسجيل الدخول</Link><Link className="rounded-lg border px-4 py-3 text-sm font-semibold" href="/signup?role=pharmacy">التسجيل كصيدلية</Link></div><p className="mt-5 text-sm text-slate-500">بعد تسجيل الدخول، عُد إلى هذه الصفحة.</p></div> : application ? <div><p className="text-xs font-semibold uppercase tracking-widest text-primary">حالة الطلب: {application.status === "pending" ? "قيد المراجعة" : application.status === "rejected" ? "مرفوض" : application.status === "approved" ? "تمت الموافقة" : application.status}</p><h2 className="mt-3 text-2xl font-semibold">{application.pharmacy_name}</h2><p className="mt-3 text-slate-600">{application.status === "pending" ? "طلبك في انتظار مراجعة المسؤول. إدخال معرّف الصيدلية لا يمنح صلاحية الوصول تلقائيًا." : application.status === "rejected" ? "تم رفض طلبك. يُرجى التواصل مع فريق MediCheck للحصول على مزيد من المعلومات." : "حالة طلبك قيد المراجعة. يُرجى التواصل مع فريق MediCheck إذا كنت بحاجة إلى المساعدة."}</p>{(refreshError || error) && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">تعذر تحديث الحالة: {refreshError || error}. قد تكون الحالة المعروضة غير محدّثة.</p>}<button type="button" onClick={() => void refreshApplication()} disabled={refreshing} className="mt-5 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50">{refreshing ? "جارٍ التحقق..." : "تحديث الحالة"}</button><p className="mt-6 text-sm text-slate-500">معرّف PharmaSync: <strong className="text-slate-700">{application.pharmasync_id}</strong></p>{application.status === "approved" && <Link href="/pharmacy" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-primary">فتح المتجر <ArrowRight size={16} /></Link>}</div> : <><h2 className="text-2xl font-semibold">ربط صيدليتك</h2><p className="mt-2 text-sm leading-6 text-slate-600">استخدم معرّف الصيدلية المسجل في PharmaSync. ستتم مراجعة طلبك قبل منحك صلاحية الوصول.</p>{error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}<form onSubmit={submit} className="mt-6 space-y-4">{([["pharmacy_name", "اسم الصيدلية"], ["pharmasync_id", "معرّف الصيدلية على PharmaSync"], ["license_number", "رقم ترخيص الصيدلية"], ["phone", "رقم هاتف التواصل"]] as const).map(([key, label]) => <label key={key} className="block text-sm font-medium text-slate-700">{label}<input className={input} required value={form[key]} onChange={e => setForm({ ...form, [key]: e.target.value })} />{key === "pharmasync_id" && <><span className="mt-2 block text-xs font-normal text-slate-500">أدخل معرّف الصيدلية على PharmaSync، ثم تحقق من المعرّف الظاهر بعد الإرسال. سيتولى المسؤول مراجعة بيانات الملكية.</span></>}</label>)}<button disabled={busy} className="w-full rounded-lg bg-primary px-4 py-3 font-semibold text-white hover:bg-green-800 disabled:opacity-50">{busy ? "جارٍ إرسال الطلب..." : "إرسال للمراجعة"}</button></form></>}
      </section></div></div>
  </main>
}

