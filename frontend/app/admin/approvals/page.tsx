"use client"

import React, { useState } from "react"
import { useRouter } from "next/navigation"
import { RefreshCw } from "lucide-react"
import { useAdminQuery } from "@/lib/lib/admin-api"
import { Btn, DataTable, PageHeader, Panel, QueryState, SearchBox, StatusBadge, Tabs, formatDate } from "@/components/admin/ui"

export default function ApprovalsPage() {
  const router = useRouter()
  const [status, setStatus] = useState("pending")
  const [q, setQ] = useState("")
  const params = new URLSearchParams({ status })
  if (q.trim()) params.set("q", q.trim())
  const { data, error, loading, reload } = useAdminQuery<any>(`/admin/applications?${params.toString()}`)
  const c = data?.counts || {}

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
        <SearchBox value={q} onChange={setQ} placeholder="Search pharmacy, pharmacist, ID…" />
      </div>

      <Panel padded={false}>
        <QueryState loading={loading} error={error} data={data} reload={reload}>
          <DataTable
            rows={data?.items || []}
            empty="No applications match this filter."
            onRowClick={(r: any) => router.push(`/admin/approvals/${r.id}`)}
            columns={[
              { key: "pharmacy_name", header: "Pharmacy", render: (r: any) => <span className="font-medium text-slate-900">{r.pharmacy_name || "—"}</span> },
              { key: "pharmacist_name", header: "Pharmacist" },
              { key: "pharmasync_pharmacy_id", header: "PharmaSync ID" },
              { key: "pharmacy_email", header: "Email" },
              { key: "status", header: "Status", render: (r: any) => <StatusBadge status={r.status} /> },
              { key: "submitted_at", header: "Submitted", render: (r: any) => formatDate(r.submitted_at) },
            ]}
          />
        </QueryState>
      </Panel>
    </>
  )
}
