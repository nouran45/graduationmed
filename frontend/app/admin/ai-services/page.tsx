"use client"

import React from "react"
import { RefreshCw } from "lucide-react"
import { useAdminQuery } from "@/lib/lib/admin-api"
import {
  Btn,
  Empty,
  HBarList,
  KeyValue,
  PageHeader,
  Panel,
  QueryState,
  StatusBadge,
  formatDate,
  formatNumber,
} from "@/components/admin/ui"

export default function AiServicesPage() {
  const { data, error, loading, reload } = useAdminQuery<any>("/admin/ai-services")
  const pipeline = data?.defense_pipeline || {}
  const pipelineEntries = Object.entries(pipeline).filter(([, v]) => typeof v !== "object" || v === null)

  return (
    <>
      <PageHeader
        title="AI Services"
        description="Operational monitoring of MediCheck's screening modules. Administrators cannot alter predictions or patient risk scores."
        actions={
          <Btn variant="outline" onClick={reload}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Btn>
        }
      />

      <QueryState loading={loading} error={error} data={data} reload={reload}>
        {data && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {data.modules.map((m: any) => (
                <Panel key={m.key} title={m.name} actions={<StatusBadge status={m.status} />}>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                    <div>
                      <p className="text-xs text-slate-400">Total requests</p>
                      <p className="text-lg font-semibold text-slate-900">{formatNumber(m.total_requests)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-400">Last 30 days</p>
                      <p className="text-lg font-semibold text-slate-900">{formatNumber(m.requests_30d)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-400">Error rate</p>
                      <p className="font-medium text-slate-800">{m.error_rate !== null ? `${m.error_rate}%` : "—"}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-400">Model version</p>
                      <p className="font-medium text-slate-800">{m.model_version || "—"}</p>
                    </div>
                    <div className="col-span-2">
                      <p className="text-xs text-slate-400">Last successful inference</p>
                      <p className="font-medium text-slate-800">{formatDate(m.last_inference, true)}</p>
                    </div>
                  </div>
                </Panel>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              <Panel title="Adversarial detection & recovery pipeline" description="Phase F skin-defense service">
                {pipelineEntries.length === 0 ? (
                  <Empty message="Pipeline status is unavailable." />
                ) : (
                  <KeyValue items={pipelineEntries.map(([k, v]) => ({ label: k.replace(/_/g, " "), value: String(v) }))} />
                )}
              </Panel>

              <Panel title="Defense routing" description="How skin-defense requests were routed">
                <HBarList items={data.defense_routes} color="#7c3aed" />
              </Panel>
            </div>

            <p className="text-xs text-slate-400">
              Request counts and error rates are derived from stored screening history. Response-time and model-version telemetry appear
              only when the services record them with each prediction.
            </p>
          </div>
        )}
      </QueryState>
    </>
  )
}
