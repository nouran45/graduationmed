"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { ArrowRight, ClipboardList, ShieldCheck, Store } from "lucide-react"
import { pharmacyRequest, PharmacySessionRequiredError, type PharmacyApplication } from "@/lib/api/pharmacy-applications"
import { OwnerDashboard } from "@/components/pharmacy/owner-dashboard"

const input = "mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"

// Drops a rejected session so the login page does not redirect straight back.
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
          setError("Please sign in to continue. Your MediCheck session is missing or has expired.")
        } else if (active) {
          setError(err instanceof Error ? err.message : "Could not load your application.")
        }
      } finally { if (active) setLoading(false) }
    }
    void loadApplication()
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void loadApplication() }, 30000)
    const onFocus = () => { if (document.visibilityState === "visible") void loadApplication() }
    document.addEventListener("visibilitychange", onFocus)
    return () => { active = false; window.clearInterval(timer); document.removeEventListener("visibilitychange", onFocus) }
  }, [])

  // Approval changes the account role, so refresh the stored user.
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
        setError("Please sign in to continue. Your MediCheck session is missing or has expired.")
        setRefreshError("")
      } else {
        setRefreshError(err instanceof Error ? err.message : "Could not refresh your application.")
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
        setError("Please sign in to continue. Your MediCheck session is missing or has expired.")
      } else {
        setError(err instanceof Error ? err.message : "Something went wrong.")
      }
    }
    finally { setBusy(false) }
  }

  if (application?.status === "approved") return <OwnerDashboard application={application} />
  const selectedStaffApplication = staffApplications.find(item => item.pharmasync_id === selectedStaffPharmacy)
  if (selectedStaffApplication) return <OwnerDashboard application={selectedStaffApplication} staffMode />
  if (staffApplications.length > 0) return <main className="min-h-screen bg-[#f6f8fb] px-5 py-16 text-secondary"><section className="mx-auto max-w-2xl rounded-2xl border bg-white p-8 shadow-sm"><h1 className="text-2xl font-semibold">Choose a pharmacy</h1><p className="mt-2 text-slate-600">Select an approved pharmacy where your staff account is active.</p><div className="mt-6 space-y-3">{staffApplications.map(item => <button key={item.pharmasync_id} onClick={() => setSelectedStaffPharmacy(item.pharmasync_id)} className="flex w-full items-center justify-between rounded-xl border p-4 text-left hover:border-primary"><span><span className="block font-semibold">{item.pharmacy_name}</span><span className="mt-1 block text-sm text-slate-500">PharmaSync ID: {item.pharmasync_id}</span></span><ArrowRight size={18} /></button>)}</div></section></main>

  return <main className="min-h-screen bg-[#f6f8fb] text-secondary">
    <header className="border-b bg-white"><div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5"><Link href="/" className="text-xl font-bold text-secondary">Medi<span className="text-primary">Check</span> <span className="ml-1 text-xs font-semibold uppercase tracking-widest text-gray-400">Pharmacy admin</span></Link><Link href="/pharmacy" className="text-sm font-medium text-primary">Visit marketplace →</Link></div></header>
    <div className="mx-auto max-w-6xl px-5 py-10 md:py-16"><div className="grid gap-10 lg:grid-cols-[1fr_1.05fr]">
      <section className="rounded-3xl bg-secondary p-8 text-white shadow-lg md:p-10"><div className="mb-5 inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-primary"><Store size={14} /> Pharmacy partners</div><h1 className="max-w-lg text-4xl font-semibold tracking-tight md:text-5xl">Your pharmacy, connected to better care.</h1><p className="mt-5 max-w-lg text-lg leading-8 text-blue-100">Link your PharmaSync pharmacy to MediCheck to get started with your partner account.</p><div className="mt-9 space-y-5 text-sm text-blue-100"><p className="flex gap-3"><ClipboardList className="shrink-0 text-primary" size={20} /> Submit your pharmacy details and PharmaSync ID.</p><p className="flex gap-3"><ShieldCheck className="shrink-0 text-primary" size={20} /> An administrator reviews your ownership before access is enabled.</p></div></section>
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm md:p-8" aria-live="polite">
        {loading ? <p className="text-slate-600">Loading your application…</p> : error && !application && error.includes("sign in") ? <div><h2 className="text-2xl font-semibold">Sign in to get started</h2><p className="mt-3 text-slate-600">Create a MediCheck account or sign in before linking your pharmacy.</p><div className="mt-6 flex gap-4"><Link className="rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-white" href="/login?next=/pharmacy/portal" onClick={clearSession}>Sign in</Link><Link className="rounded-lg border px-4 py-3 text-sm font-semibold" href="/signup?role=pharmacy">Sign up as a pharmacy</Link></div><p className="mt-5 text-sm text-slate-500">After signing in, return to this page.</p></div> : application ? <div><p className="text-xs font-semibold uppercase tracking-widest text-primary">Application {application.status}</p><h2 className="mt-3 text-2xl font-semibold">{application.pharmacy_name}</h2><p className="mt-3 text-slate-600">{application.status === "pending" ? "Your application is awaiting administrator review. Entering a pharmacy ID does not automatically grant access." : application.status === "rejected" ? "Your application was rejected. Please contact the MediCheck team for more information." : "Your application status is being reviewed. Please contact the MediCheck team if you need assistance."}</p>{(refreshError || error) && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">Could not update the status: {refreshError || error}. The displayed status may be out of date.</p>}<button type="button" onClick={() => void refreshApplication()} disabled={refreshing} className="mt-5 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50">{refreshing ? "Checking…" : "Refresh status"}</button><p className="mt-6 text-sm text-slate-500">PharmaSync ID: <strong className="text-slate-700">{application.pharmasync_id}</strong></p>{application.status === "approved" && <Link href="/pharmacy" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-primary">Open marketplace <ArrowRight size={16} /></Link>}</div> : <><h2 className="text-2xl font-semibold">Link your pharmacy</h2><p className="mt-2 text-sm leading-6 text-slate-600">Use the pharmacy ID registered in PharmaSync. Your request will be reviewed before access is granted.</p>{error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}<form onSubmit={submit} className="mt-6 space-y-4">{([["pharmacy_name", "Pharmacy name"], ["pharmasync_id", "PharmaSync pharmacy ID"], ["license_number", "Pharmacy licence number"], ["phone", "Contact phone"]] as const).map(([key, label]) => <label key={key} className="block text-sm font-medium text-slate-700">{label}<input className={input} required value={form[key]} onChange={e => setForm({ ...form, [key]: e.target.value })} />{key === "pharmasync_id" && <><span className="mt-2 block text-xs font-normal text-slate-500">Enter your PharmaSync pharmacy ID and check the ID shown after submitting. Ownership is reviewed by an administrator.</span></>}</label>)}<button disabled={busy} className="w-full rounded-lg bg-primary px-4 py-3 font-semibold text-white hover:bg-green-800 disabled:opacity-50">{busy ? "Submitting…" : "Submit for review"}</button></form></>}
      </section></div></div>
  </main>
}