"use client"

import React, { useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { ArrowLeft, CheckCircle2, CircleAlert, CircleHelp, Loader2, RefreshCw, XCircle } from "lucide-react"
import { postJson, useAdminQuery } from "@/lib/lib/admin-api"
import {
  Btn,
  Empty,
  ErrorBox,
  KeyValue,
  Loading,
  PageHeader,
  Panel,
  ReasonDialog,
  StatusBadge,
  formatDate,
  humanize,
  inputClass,
  useNotify,
} from "@/components/admin/ui"

function Check({ state, label, detail }: { state: "ok" | "fail" | "warn" | "unknown"; label: string; detail?: string }) {
  const icon = {
    ok: <CheckCircle2 className="h-5 w-5 text-emerald-600" />,
    fail: <XCircle className="h-5 w-5 text-red-600" />,
    warn: <CircleAlert className="h-5 w-5 text-amber-500" />,
    unknown: <CircleHelp className="h-5 w-5 text-slate-400" />,
  }[state]
  return (
    <li className="flex items-start gap-3 py-2.5">
      <span className="mt-0.5">{icon}</span>
      <div>
        <p className="text-sm font-medium text-slate-800">{label}</p>
        {detail && <p className="text-xs text-slate-500">{detail}</p>}
      </div>
    </li>
  )
}

export default function ApplicationDetailPage() {
  const { id } = useParams<{ id: string }>()
  const notify = useNotify()
  const app = useAdminQuery<any>(`/admin/applications/${id}`)
  const ver = useAdminQuery<any>(`/admin/applications/${id}/verify`)
  const [note, setNote] = useState("")
  const [busy, setBusy] = useState(false)
  const [dialog, setDialog] = useState<null | "reject" | "request_info">(null)
  const [override, setOverride] = useState(false)

  const a = app.data
  const v = ver.data
  const closed = a && ["approved", "rejected"].includes(a.status)

  async function act(action: string, extra: Record<string, any> = {}) {
    setBusy(true)
    try {
      await postJson(`/admin/applications/${id}/action`, { action, note: note.trim() || undefined, ...extra })
      notify.ok("Application updated", humanize(action))
      setNote("")
      setDialog(null)
      app.reload()
      ver.reload()
    } catch (e: any) {
      notify.fail(e.message)
    } finally {
      setBusy(false)
    }
  }

  if (app.loading && !a) return <Loading />
  if (app.error && !a) return <ErrorBox message={app.error} onRetry={app.reload} />
  if (!a) return null

  const ps = v?.pharmasync
  const psState = !ps ? "unknown" : ps.status === "verified" ? "ok" : ps.status === "not_found" ? "fail" : "warn"

  return (
    <>
      <Link href="/admin/approvals" className="mb-3 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" /> Back to applications
      </Link>
      <PageHeader
        title={a.pharmacy_name || "Pharmacy application"}
        description={`Submitted ${formatDate(a.submitted_at, true)}`}
        actions={<StatusBadge status={a.status} />}
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Panel title="Pharmacy information">
            <KeyValue
              items={[
                { label: "Pharmacy name", value: a.pharmacy_name },
                { label: "Pharmacy email", value: a.pharmacy_email },
                { label: "Phone", value: a.pharmacy_phone },
                { label: "Address", value: a.pharmacy_address },
                { label: "Pharmacy license number", value: a.pharmacy_license_number },
                { label: "PharmaSync pharmacy ID", value: a.pharmasync_pharmacy_id },
                { label: "PharmaSync store ID", value: a.pharmasync_store_id },
              ]}
            />
          </Panel>

          <Panel title="Pharmacist information" description="Pharmacist ID is an identity reference, not a credential.">
            <KeyValue
              items={[
                { label: "Full name", value: a.pharmacist_name },
                { label: "Pharmacist ID", value: a.pharmacist_id },
                { label: "Professional registration", value: a.professional_registration },
                { label: "Contact phone", value: a.pharmacist_phone },
                { label: "Account email", value: a.account_email },
              ]}
            />
          </Panel>

          <Panel title="Review history" padded={false}>
            {a.review_history.length === 0 ? (
              <Empty message="No review activity yet." />
            ) : (
              <ul className="divide-y divide-slate-100">
                {[...a.review_history].reverse().map((h: any, i: number) => (
                  <li key={i} className="px-5 py-3">
                    <p className="text-sm font-medium text-slate-800">{humanize(h.action)}</p>
                    {(h.reason || h.note) && <p className="mt-0.5 text-sm text-slate-600">{h.reason || h.note}</p>}
                    <p className="mt-0.5 text-xs text-slate-400">
                      {h.by} · {formatDate(h.at, true)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
            {a.rejection_reason && (
              <p className="border-t border-slate-100 bg-red-50 px-5 py-3 text-sm text-red-800">
                <strong>Rejection reason:</strong> {a.rejection_reason}
              </p>
            )}
          </Panel>
        </div>

        <div className="space-y-6">
          <Panel
            title="PharmaSync verification"
            actions={
              <Btn size="sm" variant="outline" onClick={ver.reload} disabled={ver.loading}>
                <RefreshCw className={`h-3.5 w-3.5 ${ver.loading ? "animate-spin" : ""}`} /> Re-check
              </Btn>
            }
          >
            {ver.loading && !v ? (
              <Loading label="Checking PharmaSync…" />
            ) : ver.error && !v ? (
              <ErrorBox message={ver.error} onRetry={ver.reload} />
            ) : v ? (
              <>
                <ul className="divide-y divide-slate-100">
                  <Check state={psState} label="Pharmacy exists in PharmaSync" detail={ps?.message} />
                  <Check
                    state={v.store_match === null ? "unknown" : v.store_match ? "ok" : "fail"}
                    label="Store ID matches"
                    detail={v.store_match === null ? "PharmaSync did not return a store ID to compare." : undefined}
                  />
                  <Check
                    state={v.pharmacist_id_present ? "ok" : "fail"}
                    label="Pharmacist ID submitted"
                    detail={v.pharmacist_id_present ? "Review the professional registration manually." : "Missing pharmacist ID."}
                  />
                  <Check
                    state={v.duplicate_pharmacy_applications.length ? "fail" : "ok"}
                    label="No duplicate pharmacy registration"
                    detail={v.duplicate_pharmacy_applications.length ? `${v.duplicate_pharmacy_applications.length} other application(s) use this PharmaSync ID.` : undefined}
                  />
                  <Check
                    state={v.duplicate_pharmacist_applications.length ? "fail" : "ok"}
                    label="No duplicate pharmacist ID"
                    detail={v.duplicate_pharmacist_applications.length ? `${v.duplicate_pharmacist_applications.length} other application(s) use this pharmacist ID.` : undefined}
                  />
                </ul>
                <p className="mt-3 text-xs text-slate-400">Checked {formatDate(v.checked_at, true)}</p>
              </>
            ) : null}
          </Panel>

          <Panel title="Review actions">
            {closed ? (
              <p className="text-sm text-slate-500">
                This application is {a.status}. {a.status === "approved" ? "Manage the pharmacy from Pharmacy Management." : ""}
              </p>
            ) : (
              <div className="space-y-3">
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={3}
                  placeholder="Internal admin note (optional)"
                  className={inputClass}
                />
                <Btn variant="outline" className="w-full" disabled={busy || !note.trim()} onClick={() => act("note")}>
                  Save note only
                </Btn>

                {v?.needs_override && (
                  <label className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
                    <input type="checkbox" className="mt-0.5" checked={override} onChange={(e) => setOverride(e.target.checked)} />
                    PharmaSync verification is unavailable. I confirm I verified this pharmacy by other means.
                  </label>
                )}

                <Btn
                  variant="success"
                  className="w-full"
                  disabled={busy || !v || (!v.can_approve && !(v.needs_override && override))}
                  onClick={() => act("approve", { override_unavailable: override })}
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />} Approve pharmacy
                </Btn>
                {v && v.blockers.length > 0 && (
                  <ul className="list-disc space-y-0.5 pl-5 text-xs text-red-700">
                    {v.blockers.map((b: string) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <Btn variant="outline" disabled={busy || a.status === "under_review"} onClick={() => act("under_review")}>
                    Mark under review
                  </Btn>
                  <Btn variant="outline" disabled={busy} onClick={() => setDialog("request_info")}>
                    Request info
                  </Btn>
                </div>
                <Btn variant="danger" className="w-full" disabled={busy} onClick={() => setDialog("reject")}>
                  Reject application
                </Btn>
              </div>
            )}
          </Panel>
        </div>
      </div>

      <ReasonDialog
        open={dialog === "reject"}
        danger
        busy={busy}
        title="Reject application"
        description="The applicant's account stays inactive. The reason is recorded in the audit log."
        confirmLabel="Reject"
        onCancel={() => setDialog(null)}
        onConfirm={(reason) => act("reject", { reason })}
      />
      <ReasonDialog
        open={dialog === "request_info"}
        busy={busy}
        title="Request more information"
        description="Describe what the applicant needs to provide."
        confirmLabel="Send request"
        onCancel={() => setDialog(null)}
        onConfirm={(reason) => act("request_info", { reason })}
      />
    </>
  )
}