"use client"

import Link from "next/link"
import { useState } from "react"
import { postJson, useAdminQuery } from "@/lib/lib/admin-api"

type Application = {
  id: string
  status: string
  pharmacy_name?: string
  pharmacy_email?: string
  pharmacy_phone?: string
  pharmacy_license_number?: string
  pharmasync_pharmacy_id?: string
}

const OPEN = ["pending", "under_review", "more_info"]
const LABELS: Record<string, string> = { pending: "Pending review", under_review: "Under review", more_info: "More info requested" }

function ApplicationCard({ item, onDone }: { item: Application; onDone: () => void }) {
  const { data: check, error: checkError, loading, reload } = useAdminQuery<any>(`/admin/applications/${item.id}/verify`)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const canApprove = !loading && !!check && (check.can_approve || check.needs_override)

  async function send(body: Record<string, unknown>) {
    setBusy(true)
    setError("")
    try {
      await postJson(`/admin/applications/${item.id}/action`, body)
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not review application")
    } finally {
      setBusy(false)
    }
  }

  function approve() {
    const question = check.needs_override
      ? "PharmaSync could NOT verify this pharmacy. Have you verified ownership another way and want to approve anyway?"
      : "Have you verified this applicant owns this PharmaSync pharmacy?"
    if (window.confirm(question)) void send({ action: "approve", override_unavailable: check.needs_override })
  }

  function reject() {
    const reason = window.prompt("Reason for rejection (required)")?.trim()
    if (reason) void send({ action: "reject", reason })
  }

  const details = [
    ["PharmaSync ID", item.pharmasync_pharmacy_id],
    ["Licence number", item.pharmacy_license_number],
    ["Phone", item.pharmacy_phone],
  ]

  return (
    <article className="rounded-xl border bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold">{item.pharmacy_name}</h2>
          <p className="mt-1 text-sm text-slate-500">{item.pharmacy_email}</p>
        </div>
        <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">{LABELS[item.status]}</span>
      </div>

      <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-3">
        {details.map(([label, value]) => (
          <div key={label}>
            <dt className="text-slate-500">{label}</dt>
            <dd className="mt-1 font-medium">{value || "—"}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-5 text-sm">
        {loading ? <p className="text-slate-500">Checking PharmaSync…</p> : <p className="text-slate-600">{checkError || check?.pharmasync?.message}</p>}
        {check?.blockers?.map((b: string) => <p key={b} className="text-red-700">{b}</p>)}
        {error && <p role="alert" className="mt-2 rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}
      </div>

      <div className="mt-6 flex flex-wrap gap-3">
        <button disabled={busy || !canApprove} onClick={approve} className="rounded-lg bg-emerald-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          {busy ? "Working…" : "Approve"}
        </button>
        <button disabled={busy} onClick={reject} className="rounded-lg border px-4 py-2 text-sm font-semibold disabled:opacity-50">Reject</button>
        <button disabled={busy || loading} onClick={reload} className="rounded-lg border px-4 py-2 text-sm font-semibold disabled:opacity-50">Re-check</button>
      </div>
    </article>
  )
}

export default function PharmacyApplications() {
  const { data, error, loading, reload } = useAdminQuery<any>("/admin/applications?status=all")
  const items: Application[] = (data?.items || []).filter((a: Application) => OPEN.includes(a.status))

  return (
    <main className="mx-auto max-w-5xl px-5 py-10 text-slate-900">
      <Link href="/admin" className="text-sm font-medium text-emerald-800">← Admin dashboard</Link>
      <h1 className="mt-6 text-3xl font-semibold">Pharmacy applications</h1>
      <p className="mt-2 max-w-2xl text-slate-600">Verify the applicant’s identity, licence and ownership of the PharmaSync pharmacy before approving.</p>
      {error && <p role="alert" className="mt-6 rounded-lg bg-red-50 p-4 text-red-800">{error}</p>}
      {loading && !data ? (
        <p className="mt-8">Loading applications…</p>
      ) : !items.length && !error ? (
        <p className="mt-8 rounded-xl border p-6 text-slate-600">No applications are waiting for review.</p>
      ) : (
        <div className="mt-8 space-y-4">
          {items.map((item) => <ApplicationCard key={item.id} item={item} onDone={reload} />)}
        </div>
      )}
    </main>
  )
}