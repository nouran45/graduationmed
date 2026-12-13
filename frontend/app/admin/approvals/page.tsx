"use client"

import React, { useState } from "react"
import { useRouter } from "next/navigation"
import { RefreshCw } from "lucide-react"
import { postJson, useAdminQuery } from "@/lib/lib/admin-api"
import { Btn, DataTable, PageHeader, Panel, QueryState, SearchBox, StatusBadge, Tabs, formatDate, useNotify } from "@/components/admin/ui"

export default function ApprovalsPage() {
  const router = useRouter()
  const [status, setStatus] = useState("pending")
  const [q, setQ] = useState("")
  const params = new URLSearchParams({ status })
  if (q.trim()) params.set("q", q.trim())
  const { data, error, loading, reload } = useAdminQuery<any>(`/admin/applications?${params.toString()}`)
  const c = data?.counts || {}
  const pharmacies = useAdminQuery<any>("/admin/pharmacies?status=all")
  const notify = useNotify()
  const [busy, setBusy] = useState("")

  const findPharmacy = (r: any) =>
    pharmacies.data?.items?.find((p: any) => p.pharmasync_pharmacy_id === r.pharmasync_pharmacy_id?.trim())

  async function remove(pharmacy: any) {
    const typed = window.prompt(`This cannot be undone. Type the pharmacy name to delete it:\n${pharmacy.pharmacy_name}`)
    if (typed === null) return
    if (typed.trim() !== (pharmacy.pharmacy_name || "").trim()) return notify.fail("The name does not match.")
    const reason = window.prompt("Reason for deleting (required)")?.trim()
    if (!reason) return

    setBusy(pharmacy.id)
    try {
      // The server only deletes suspended pharmacies.
      if (pharmacy.status !== "suspended") {
        await postJson(`/admin/pharmacies/${pharmacy.id}/status`, { action: "suspend", reason })
      }
      await postJson(`/admin/pharmacies/${pharmacy.id}/delete`, { confirm_name: typed, reason })
      notify.ok("Pharmacy deleted")
    } catch (e: any) {
      notify.fail(e.message)
    } finally {
      setBusy("")
      reload()
      pharmacies.reload()
    }
  }

  return (
    <>
      <PageHeader
        title="Pharmacy Approvals"
        description="Review pharmacy applications, verify them against PharmaSync, then approve or reject."
        actions={
          <Btn variant="outline" onClick={reload}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Btn>
        }
      />

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs
          value={status}
          onChange={setStatus}
          tabs={[
            { value: "pending", label: "Pending", count: c.pending },
            { value: "under_review", label: "Under Review", count: c.under_review },
            { value: "more_info", label: "More Info", count: c.more_info },
            { value: "approved", label: "Approved", count: c.approved },
            { value: "rejected", label: "Rejected", count: c.rejected },
            { value: "all", label: "All", count: c.all },
          ]}
        />
        <SearchBox value={q} onChange={setQ} placeholder="Search pharmacy, email, ID…" />
      </div>

      <Panel padded={false}>
        <QueryState loading={loading} error={error} data={data} reload={reload}>
          <DataTable
            rows={data?.items || []}
            empty="No applications match this filter."
            onRowClick={(r: any) => router.push(`/admin/approvals/${r.id}`)}
            columns={[
              { key: "pharmacy_name", header: "Pharmacy", render: (r: any) => <span className="font-medium text-slate-900">{r.pharmacy_name || "—"}</span> },
              { key: "pharmasync_pharmacy_id", header: "PharmaSync ID" },
              { key: "pharmacy_email", header: "Email" },
              { key: "status", header: "Status", render: (r: any) => <StatusBadge status={r.status} /> },
              { key: "submitted_at", header: "Submitted", render: (r: any) => formatDate(r.submitted_at) },
              {
                key: "actions",
                header: "",
                render: (r: any) => {
                  const pharmacy = r.status === "approved" ? findPharmacy(r) : null
                  if (!pharmacy) return null
                  return (
                    <button
                      disabled={!!busy}
                      onClick={(e) => {
                        e.stopPropagation()
                        void remove(pharmacy)
                      }}
                      className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                    >
                      {busy === pharmacy.id ? "Deleting…" : "Delete"}
                    </button>
                  )
                },
              },
            ]}
          />
        </QueryState>
      </Panel>
    </>
  )
}