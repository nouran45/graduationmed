"use client"

import Link from "next/link"
import { useCallback, useEffect, useState } from "react"
import { pharmacyRequest, type PharmacyApplication } from "@/lib/api/pharmacy-applications"

export default function PharmacyApplications() {
  const [items, setItems] = useState<PharmacyApplication[]>([])
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState("")
  const load = useCallback(async () => {
    try { setItems(await pharmacyRequest<PharmacyApplication[]>("/api/pharmacy-applications/pending")); setError("") }
    catch (err) { setError(err instanceof Error ? err.message : "Could not load applications") }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { void load() }, [load])
  async function decide(id: string, action: "approve" | "reject") {
    if (!window.confirm(action === "approve" ? "Have you verified this applicant owns this PharmaSync pharmacy?" : "Reject this application?")) return
    setBusy(id); setError("")
    try { await pharmacyRequest(`/api/pharmacy-applications/${encodeURIComponent(id)}/${action}`, { method: "POST" }); await load() }
    catch (err) { setError(err instanceof Error ? err.message : "Could not review application") }
    finally { setBusy("") }
  }
  return <main className="mx-auto max-w-5xl px-5 py-10 text-slate-900"><Link href="/admin" className="text-sm font-medium text-emerald-800">← Admin dashboard</Link><h1 className="mt-6 text-3xl font-semibold">Pharmacy applications</h1><p className="mt-2 max-w-2xl text-slate-600">Verify the applicant’s identity, licence and ownership of the PharmaSync pharmacy before approving.</p>{error && <p role="alert" className="mt-6 rounded-lg bg-red-50 p-4 text-red-800">{error}</p>}{loading ? <p className="mt-8">Loading applications…</p> : !items.length && !error ? <p className="mt-8 rounded-xl border p-6 text-slate-600">No applications are waiting for review.</p> : <div className="mt-8 space-y-4">{items.map(item => <article key={item.application_id} className="rounded-xl border bg-white p-6 shadow-sm"><div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="text-xl font-semibold">{item.pharmacy_name}</h2><p className="mt-1 text-sm text-slate-500">{item.email}</p></div><span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">Pending review</span></div><dl className="mt-5 grid gap-4 text-sm sm:grid-cols-3"><div><dt className="text-slate-500">PharmaSync ID</dt><dd className="mt-1 font-medium">{item.pharmasync_id}</dd></div><div><dt className="text-slate-500">Licence number</dt><dd className="mt-1 font-medium">{item.license_number}</dd></div><div><dt className="text-slate-500">Phone</dt><dd className="mt-1 font-medium">{item.phone}</dd></div></dl><div className="mt-6 flex gap-3"><button disabled={!!busy} onClick={() => void decide(item.application_id, "approve")} className="rounded-lg bg-emerald-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Approve</button><button disabled={!!busy} onClick={() => void decide(item.application_id, "reject")} className="rounded-lg border px-4 py-2 text-sm font-semibold disabled:opacity-50">Reject</button></div></article>)}</div>}</main>
}
