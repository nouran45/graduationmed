"use client"

import React, { useState } from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import { ArrowLeft } from "lucide-react"
import { postJson, useAdminQuery } from "@/lib/lib/admin-api"
import {
  Btn,
  Empty,
  KeyValue,
  PageHeader,
  Panel,
  QueryState,
  ReasonDialog,
  StatusBadge,
  formatDate,
  humanize,
  useNotify,
} from "@/components/admin/ui"

export default function PharmacyDetailPage() {
  const { id } = useParams<{ id: string }>()
  const notify = useNotify()
  const { data, error, loading, reload } = useAdminQuery<any>(`/admin/pharmacies/${id}`)
  const [dialog, setDialog] = useState(false)
  const [busy, setBusy] = useState(false)
  const p = data?.pharmacy

  async function change(action: "suspend" | "reactivate", reason?: string) {
    setBusy(true)
    try {
      await postJson(`/admin/pharmacies/${id}/status`, { action, reason })
      notify.ok(action === "suspend" ? "Pharmacy suspended" : "Pharmacy reactivated")
      setDialog(false)
      reload()
    } catch (e: any) {
      notify.fail(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Link href="/admin/pharmacies" className="mb-3 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" /> Back to pharmacies
      </Link>

      <QueryState loading={loading} error={error} data={data} reload={reload}>
        {p && (
          <>
            <PageHeader
              title={p.pharmacy_name || "Pharmacy"}
              description={p.account_email}
              actions={
                <>
                  <StatusBadge status={p.status} />
                  {p.status === "active" ? (
                    <Btn variant="danger" onClick={() => setDialog(true)}>
                      Suspend
                    </Btn>
                  ) : (
                    <Btn variant="success" disabled={busy} onClick={() => change("reactivate")}>
                      Reactivate
                    </Btn>
                  )}
                </>
              }
            />

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
              <div className="space-y-6 xl:col-span-2">
                <Panel title="Pharmacy & pharmacist">
                  <KeyValue
                    items={[
                      { label: "Pharmacy name", value: p.pharmacy_name },
                      { label: "Account email", value: p.account_email },
                      { label: "Pharmacist", value: p.pharmacist_name },
                      { label: "Pharmacist ID", value: p.pharmacist_id },
                      { label: "PharmaSync pharmacy ID", value: p.pharmasync_pharmacy_id },
                      { label: "PharmaSync store ID", value: p.pharmasync_store_id },
                      { label: "Approved", value: formatDate(p.approved_at, true) },
                    ]}
                  />
                </Panel>

                <Panel title="Account history" padded={false}>
                  {data.history.length === 0 ? (
                    <Empty message="No administrative events for this pharmacy." />
                  ) : (
                    <ul className="divide-y divide-slate-100">
                      {data.history.map((h: any) => (
                        <li key={h.id} className="px-5 py-3">
                          <p className="text-sm font-medium text-slate-800">
                            {humanize(h.action)}
                            {h.previous && h.new ? <span className="font-normal text-slate-500"> · {h.previous} → {h.new}</span> : null}
                          </p>
                          {h.reason && <p className="text-sm text-slate-600">{h.reason}</p>}
                          <p className="text-xs text-slate-400">
                            {h.actor_email} · {formatDate(h.created_at, true)}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </Panel>
              </div>

              <div className="space-y-6">
                <Panel title="Integration status" description="Read-only view of the PharmaSync connection">
                  <div className="space-y-3 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Connection</span>
                      <StatusBadge status={p.connection_status} />
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Last sync</span>
                      <span className="text-slate-800">{formatDate(p.last_sync_at, true)}</span>
                    </div>
                    {p.last_error && (
                      <p className="rounded-lg bg-red-50 p-3 text-xs text-red-700">Last error: {p.last_error}</p>
                    )}
                  </div>
                </Panel>

                <Panel title="Recent sync events" padded={false}>
                  {data.sync_events.length === 0 ? (
                    <Empty message="No sync events recorded." />
                  ) : (
                    <ul className="divide-y divide-slate-100">
                      {data.sync_events.map((e: any) => (
                        <li key={e.id} className="flex items-start justify-between gap-3 px-5 py-3 text-sm">
                          <span className="text-slate-700">{e.message || (e.ok ? "Sync succeeded" : "Sync failed")}</span>
                          <StatusBadge status={e.ok ? "ok" : "failed"} />
                        </li>
                      ))}
                    </ul>
                  )}
                </Panel>
              </div>
            </div>

            <ReasonDialog
              open={dialog}
              danger
              busy={busy}
              title="Suspend pharmacy"
              description="The pharmacist will lose access to the pharmacy dashboard until reactivated."
              confirmLabel="Suspend"
              onCancel={() => setDialog(false)}
              onConfirm={(reason) => change("suspend", reason)}
            />
          </>
        )}
      </QueryState>
    </>
  )
}
