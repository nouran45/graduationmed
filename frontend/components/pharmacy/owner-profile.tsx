"use client"

import { useEffect, useState } from "react"
import { pharmacyRequest } from "@/lib/api/pharmacy-applications"

type Profile = { pharmacy_name: string; pharmasync_id: string; license_number: string; email: string; phone: string; address: string; working_hours: string; delivery_available: boolean; delivery_area: string; delivery_fee_piasters: number | null; pickup_enabled: boolean; pickup_fee_piastres: number | null }
type Audit = { action: string; actor: string; at: string; fields: string[] }
const inputClass = "mt-2 w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-secondary focus:outline-none focus:ring-2 focus:ring-primary"

export function OwnerProfile() {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [audit, setAudit] = useState<Audit[]>([])
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [fee, setFee] = useState("")
  const [pickupFee, setPickupFee] = useState("")

  useEffect(() => {
    let active = true
    Promise.all([pharmacyRequest<Profile>("/api/pharmacy-portal/profile"), pharmacyRequest<Audit[]>("/api/pharmacy-portal/profile/audit")])
      .then(([data, events]) => { if (active) { setProfile(data); setAudit(events); setFee(data.delivery_fee_piasters == null ? "" : (data.delivery_fee_piasters / 100).toFixed(2)); setPickupFee(data.pickup_fee_piastres == null ? "" : (data.pickup_fee_piastres / 100).toFixed(2)) } })
      .catch(err => { if (active) setError(err instanceof Error ? err.message : "Unable to load profile.") })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  async function save(event: React.FormEvent) {
    event.preventDefault()
    if (!profile) return
    setBusy(true); setError(""); setSuccess("")
    try {
      const { phone, address, working_hours, delivery_available, delivery_area } = profile
      if (fee && (!/^\d{1,6}(\.\d{1,2})?$/.test(fee) || Number(fee) > 100000)) throw new Error("Enter a delivery fee from 0 to 100,000 EGP with up to two decimal places.")
      if (pickupFee && (!/^\d{1,6}(\.\d{1,2})?$/.test(pickupFee) || Number(pickupFee) > 100000)) throw new Error("Enter a pickup fee from 0 to 100,000 EGP with up to two decimal places.")
      if (profile.pickup_enabled && !pickupFee) throw new Error("Set a pickup fee before enabling pickup orders.")
      const delivery_fee_piasters = fee ? Math.round(Number(fee) * 100) : null
      const pickup_fee_piastres = pickupFee ? Math.round(Number(pickupFee) * 100) : null
      const updated = await pharmacyRequest<Profile>("/api/pharmacy-portal/profile", { method: "PATCH", body: JSON.stringify({ phone, address, working_hours, delivery_available, delivery_area, delivery_fee_piasters, pickup_enabled: profile.pickup_enabled, pickup_fee_piastres }) })
      setProfile(updated); setSuccess("Your pharmacy profile has been updated.")
      setPickupFee(updated.pickup_fee_piastres == null ? "" : (updated.pickup_fee_piastres / 100).toFixed(2))
      try { setAudit(await pharmacyRequest<Audit[]>("/api/pharmacy-portal/profile/audit")) } catch { /* The profile was saved; history can be refreshed later. */ }
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to save profile.") }
    finally { setBusy(false) }
  }

  return <section className="mt-7 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm sm:p-8">
    <h2 className="text-xl font-semibold">Pharmacy profile</h2><p className="mt-1 text-sm text-slate-500">Keep your contact and delivery details up to date.</p>
    {error && <p role="alert" className="mt-5 rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}{success && <p role="status" className="mt-5 rounded-lg bg-green-50 p-3 text-sm text-green-800">{success}</p>}
    {loading ? <p className="mt-6 text-sm text-slate-500">Loading your profile…</p> : profile && <>
      <dl className="mt-6 grid gap-5 rounded-xl bg-gray-50 p-5 sm:grid-cols-2">{([["Pharmacy name", profile.pharmacy_name], ["PharmaSync ID", profile.pharmasync_id], ["Licence number", profile.license_number], ["Account email", profile.email]] as const).map(([label, value]) => <div key={label}><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</dt><dd className="mt-1 break-words text-sm font-medium">{value || "—"}</dd></div>)}</dl>
      <form onSubmit={save} className="mt-6 grid gap-5 sm:grid-cols-2">
        <label className="text-sm font-medium">Contact phone<input className={inputClass} required minLength={5} maxLength={30} value={profile.phone} onChange={e => setProfile({ ...profile, phone: e.target.value })} /></label>
        <label className="text-sm font-medium">Address<input className={inputClass} maxLength={300} value={profile.address} onChange={e => setProfile({ ...profile, address: e.target.value })} /></label>
        <label className="text-sm font-medium sm:col-span-2">Working hours<textarea className={inputClass} maxLength={500} rows={2} value={profile.working_hours} onChange={e => setProfile({ ...profile, working_hours: e.target.value })} placeholder="For example: Saturday–Thursday, 9 am–10 pm" /></label>
        <label className="flex items-center gap-3 text-sm font-medium sm:col-span-2"><input type="checkbox" checked={profile.delivery_available} onChange={e => setProfile({ ...profile, delivery_available: e.target.checked })} className="h-4 w-4 accent-primary" /> Delivery available</label>
        <label className="text-sm font-medium sm:col-span-2">Delivery area<input className={inputClass} maxLength={300} value={profile.delivery_area} onChange={e => setProfile({ ...profile, delivery_area: e.target.value })} /></label>
        <label className="text-sm font-medium">Delivery fee (EGP)<input className={inputClass} type="text" inputMode="decimal" value={fee} onChange={e => setFee(e.target.value)} placeholder="Not set" /><span className="mt-1 block text-xs font-normal text-slate-500">Leave blank if the fee has not been set.</span></label>
        <label className="flex items-center gap-3 text-sm font-medium sm:col-span-2"><input type="checkbox" checked={profile.pickup_enabled} onChange={e => setProfile({ ...profile, pickup_enabled: e.target.checked })} className="h-4 w-4 accent-primary" /> Accept pickup orders</label>
        <label className="text-sm font-medium">Pickup fee (EGP)<input className={inputClass} type="text" inputMode="decimal" value={pickupFee} onChange={e => setPickupFee(e.target.value)} placeholder="Set a fee, use 0 for free pickup" /><span className="mt-1 block text-xs font-normal text-slate-500">A fee must be explicitly set before checkout can offer pickup.</span></label>
        <div className="sm:col-span-2"><button disabled={busy} className="rounded-lg bg-primary px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Saving…" : "Save changes"}</button><p className="mt-2 text-xs text-slate-500">Changes are saved to your MediCheck pharmacy profile.</p></div>
      </form>
      <div className="mt-8 border-t pt-6"><h3 className="font-semibold">Recent profile activity</h3>{audit.length ? <ul className="mt-3 space-y-2 text-sm text-slate-600">{audit.slice(0, 10).map((entry, index) => <li key={`${entry.at}-${index}`}>Profile updated · {new Date(entry.at).toLocaleString("en-EG", { timeZone: "Africa/Cairo" })} Cairo · {entry.actor}</li>)}</ul> : <p className="mt-3 text-sm text-slate-500">No profile updates yet.</p>}</div>
    </>}
    <button onClick={() => { localStorage.removeItem("access_token"); localStorage.removeItem("user"); localStorage.removeItem("isLoggedIn"); window.location.assign("/login") }} className="mt-8 rounded-lg border px-4 py-2 text-sm font-semibold text-slate-700">Sign out</button>
  </section>
}
