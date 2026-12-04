"use client"

import React from "react"
import { useRouter } from "next/navigation"
import { Database, Gauge, Network, PlugZap, RefreshCw, TriangleAlert } from "lucide-react"
import { useAdminQuery } from "@/lib/lib/admin-api"
import {
  Btn,
  DataTable,
  Empty,
  PageHeader,
  Panel,
  QueryState,
  StatCard,
  StatusBadge,
  formatDate,
  formatNumber,
} from "@/components/admin/ui"

export default function IntegrationsPage() {
  const router = useRouter()
  const { data, error, loading, reload } = useAdminQuery<any>("/admin/integrations")

  return (
    <>
      <PageHeader
        title="PharmaSync Integration Monitor"
        description="Health of the pharmacy connector. MediCheck reads PharmaSync data only; nothing here modifies source inventory."
        actions={
          <Btn variant="outline" onClick={reload}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Run health check
          </Btn>
        }
      />

      <QueryState loading={loading} error={error} data={data} reload={reload}>
        {data && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                label="PharmaSync API"
                value={<StatusBadge status={data.api.status} />}
                hint={data.api.latency_ms !== null ? `${data.api.latency_ms} ms response` : data.api.message || undefined}
                icon={<Network className="h-5 w-5" />}
                tone={data.api.status === "online" ? "teal" : "rose"}
              />
              <StatCard
                label="Database"
                value={<StatusBadge status={data.database.status} />}
                hint={data.database.latency_ms !== null ? `${data.database.latency_ms} ms ping` : data.database.message || undefined}
                icon={<Database className="h-5 w-5" />}
                tone={data.database.status === "online" ? "teal" : "rose"}
              />
              <StatCard
                label="Connected pharmacies"
                value={formatNumber(data.summary.connected_pharmacies)}
                hint={`${formatNumber(data.summary.pharmacies_with_errors)} with errors`}
                icon={<PlugZap className="h-5 w-5" />}
                tone="blue"
              />
              <StatCard
                label="Avg. response (24h)"
                value={data.summary.avg_latency_ms !== null ? `${data.summary.avg_latency_ms} ms` : "—"}
                hint={`${data.summary.failed_checks_24h} failed of ${data.summary.checks_24h} checks`}
                icon={<Gauge className="h-5 w-5" />}
                tone="violet"
              />
            </div>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
              <Panel title="Last successful request" className="xl:col-span-1">
                <p className="text-lg font-semibold text-slate-900">{formatDate(data.summary.last_successful_request, true)}</p>
                <p className="mt-1 text-xs text-slate-500">Checks are recorded each time this page runs a health check.</p>
              </Panel>

              <Panel title="Catalogue & inventory collections" description="Detected in MongoDB" className="xl:col-span-2" padded={false}>
                <DataTable
                  rows={data.catalogue_collections.map((c: any) => ({ ...c, id: c.name }))}
                  empty="No catalogue or inventory collections detected."
                  columns={[
                    { key: "name", header: "Collection" },
                    { key: "count", header: "Records", render: (r: any) => formatNumber(r.count) },
                  ]}
                />
              </Panel>
            </div>

            <Panel title="Pharmacy connections" description="Select a pharmacy to diagnose its integration" padded={false}>
              <DataTable
                rows={data.pharmacies}
                empty="No approved pharmacies are connected yet."
                onRowClick={(r: any) => router.push(`/admin/pharmacies/${r.id}`)}
                columns={[
                  { key: "pharmacy_name", header: "Pharmacy", render: (r: any) => <span className="font-medium text-slate-900">{r.pharmacy_name}</span> },
                  { key: "pharmasync_pharmacy_id", header: "PharmaSync ID" },
                  { key: "connection_status", header: "Connection", render: (r: any) => <StatusBadge status={r.connection_status} /> },
                  { key: "last_sync_at", header: "Last sync", render: (r: any) => formatDate(r.last_sync_at, true) },
                  { key: "last_error", header: "Last error", render: (r: any) => (r.last_error ? <span className="text-red-600">{r.last_error}</span> : "—") },
                  { key: "status", header: "Account", render: (r: any) => <StatusBadge status={r.status} /> },
                ]}
              />
            </Panel>

            <Panel title="Failed requests & error log" padded={false}>
              {data.recent_errors.length === 0 ? (
                <Empty message="No integration errors recorded." />
              ) : (
                <ul className="divide-y divide-slate-100">
                  {data.recent_errors.map((e: any) => (
                    <li key={e.id} className="flex items-start gap-3 px-5 py-3 text-sm">
                      <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
                      <div>
                        <p className="text-slate-800">{e.message || "Request failed"}</p>
                        <p className="text-xs text-slate-400">{formatDate(e.created_at, true)}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        )}
      </QueryState>
    </>
  )
}
