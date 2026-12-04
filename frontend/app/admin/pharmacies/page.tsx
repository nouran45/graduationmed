"use client"

import React, { useState } from "react"
import { useRouter } from "next/navigation"
import { RefreshCw } from "lucide-react"
import { useAdminQuery } from "@/lib/lib/admin-api"
import { Btn, DataTable, PageHeader, Panel, QueryState, SearchBox, StatusBadge, Tabs, formatDate } from "@/components/admin/ui"

export default function PharmaciesPage() {
  const router = useRouter()
  const [status, setStatus] = useState("all")
  const [q, setQ] = useState("")
  const params = new URLSearchParams({ status })
  if (q.trim()) params.set("q", q.trim())
  const { data, error, loading, reload } = useAdminQuery<any>(`/admin/pharmacies?${params.toString()}`)
  const c = data?.counts || {}

  return (
    <>
      <PageHeader
        title="Pharmacy Management"
        description="Approved pharmacies and their PharmaSync connections."
        actions={
          <Btn variant="outline" onClick={reload}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Btn>
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          value={status}
          onChange={setStatus}
          tabs={[
            { value: "all", label: "All", count: c.all },
            { value: "active", label: "Active", count: c.active },
            { value: "suspended", label: "Suspended", count: c.suspended },
          ]}
        />
        <SearchBox value={q} onChange={setQ} placeholder="Search pharmacy, pharmacist, ID…" />
      </div>

      <Panel padded={false}>
        <QueryState loading={loading} error={error} data={data} reload={reload}>
          <DataTable
            rows={data?.items || []}
            empty="No approved pharmacies yet. Approve an application to see it here."
            onRowClick={(r: any) => router.push(`/admin/pharmacies/${r.id}`)}
            columns={[
              { key: "pharmacy_name", header: "Pharmacy", render: (r: any) => <span className="font-medium text-slate-900">{r.pharmacy_name || "—"}</span> },
              { key: "pharmacist_name", header: "Pharmacist" },
              { key: "pharmasync_pharmacy_id", header: "PharmaSync ID" },
              { key: "connection_status", header: "Connection", render: (r: any) => <StatusBadge status={r.connection_status} /> },
              { key: "last_sync_at", header: "Last sync", render: (r: any) => formatDate(r.last_sync_at, true) },
              { key: "status", header: "Status", render: (r: any) => <StatusBadge status={r.status} /> },
              { key: "approved_at", header: "Approved", render: (r: any) => formatDate(r.approved_at) },
            ]}
          />
        </QueryState>
      </Panel>
    </>
  )
}
