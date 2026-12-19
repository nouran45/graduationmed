"use client"

import React, { useState } from "react"
import { RefreshCw } from "lucide-react"

import { useAdminQuery } from "@/lib/lib/admin-api"
import { SEC, scoreBand } from "@/lib/security/dashboard"
import { Btn, DataTable, DonutChart, KeyValue, PageHeader, Panel, QueryState, StatCard, formatDate, formatNumber, humanize } from "@/components/admin/ui"
import { ExperimentalBanner, Mono, Pill, SecurityNav, SessionLink, WindowSelect } from "@/components/admin/security"

type Scores = {
  experimental: true
  notice: string
  enabled: boolean
  status?: string
  window_hours?: number
  models?: {
    xgboost: { model_version: string; dataset: string; threshold: number; features: number; trees: number; category_model_version: string }
    gru: { model_version: string; dataset: string; threshold: number; aggregation: string; members: number; known_event_types: number }
  }
  scored_requests?: number
  over_threshold?: { xgboost_requests: number; gru_sessions: number }
  predicted_categories?: Record<string, number>
  top_requests?: any[]
  top_sessions?: any[]
}

const CAT_COLORS: Record<string, string> = {
  normal: "#0d9488",
  benign_operational_anomaly: "#64748b",
  authentication_abuse: "#7c3aed",
  unauthorized_access: "#e11d48",
  api_abuse: "#f59e0b",
}

export default function SecurityModelsPage() {
  const [hours, setHours] = useState("24")
  const q = useAdminQuery<Scores>(SEC.scores(Number(hours)))
  const d = q.data

  return (
    <>
      <PageHeader
        title="AI scores (experimental)"
        description="Scores from the Phase 4 models (XGBoost per request, GRU per session), computed live next to the rules for comparison."
        actions={
          <>
            <WindowSelect value={hours} onChange={setHours} />
            <Btn variant="outline" onClick={q.reload}>
              <RefreshCw className={`h-4 w-4 ${q.loading ? "animate-spin" : ""}`} /> Refresh
            </Btn>
          </>
        }
      />
      <SecurityNav />
      <ExperimentalBanner text={d?.notice} />

      <QueryState {...q}>
        {d && !d.enabled && (
          <Panel title="Scoring is switched off">
            <p className="text-sm text-slate-600">{d.status}</p>
          </Panel>
        )}
        {d && d.enabled && d.models && (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-3">
              <StatCard label="Requests scored" value={formatNumber(d.scored_requests)} tone="violet" />
              <StatCard
                label="Requests over XGBoost threshold"
                value={formatNumber(d.over_threshold?.xgboost_requests)}
                hint={`threshold ${d.models.xgboost.threshold.toFixed(3)}, not an alert`}
                tone="slate"
              />
              <StatCard
                label="Sessions over GRU threshold"
                value={formatNumber(d.over_threshold?.gru_sessions)}
                hint={`among the ${d.top_sessions?.length || 0} highest shown`}
                tone="slate"
              />
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
              <Panel title="Predicted category" description="XGBoost five-class model, per request">
                <DonutChart
                  items={Object.entries(d.predicted_categories || {}).map(([k, v]) => ({
                    label: humanize(k),
                    value: v,
                    color: CAT_COLORS[k],
                  }))}
                />
              </Panel>
              <Panel title="Models" className="lg:col-span-2">
                <KeyValue
                  items={[
                    { label: "XGBoost (per request)", value: <Mono>{d.models.xgboost.model_version}</Mono> },
                    { label: "Category model", value: <Mono>{d.models.xgboost.category_model_version}</Mono> },
                    { label: "GRU (per session)", value: <Mono>{d.models.gru.model_version}</Mono> },
                    { label: "Training dataset", value: d.models.xgboost.dataset },
                    {
                      label: "GRU",
                      value: `${d.models.gru.members}-model ensemble, ${d.models.gru.aggregation}, threshold ${d.models.gru.threshold.toFixed(2)} nats, knows ${d.models.gru.known_event_types} event types`,
                    },
                    { label: "XGBoost", value: `${d.models.xgboost.features} pre-response features, ${d.models.xgboost.trees} trees` },
                  ]}
                />
              </Panel>
            </div>

            <Panel title="Highest-scoring requests" padded={false}>
              <DataTable
                rows={(d.top_requests || []).map((r: any) => ({ ...r, id: r.request_id }))}
                empty="No requests scored in this window."
                columns={[
                  { key: "timestamp", header: "Time", render: (r: any) => <span className="whitespace-nowrap">{formatDate(r.timestamp, true)}</span> },
                  { key: "endpoint", header: "Request", render: (r: any) => `${r.method} ${r.endpoint} · HTTP ${r.status_code}` },
                  { key: "actor_role", header: "Role", render: (r: any) => r.actor_role },
                  {
                    key: "xgb_probability",
                    header: "XGBoost",
                    render: (r: any) => {
                      const band = scoreBand(r.xgb_probability, d.models!.xgboost.threshold)
                      return <Pill tone={band === "high" ? "violet" : band === "elevated" ? "blue" : "slate"}>{(r.xgb_probability * 100).toFixed(1)}%</Pill>
                    },
                  },
                  { key: "predicted_category", header: "Category", render: (r: any) => humanize(r.predicted_category) },
                  { key: "session_key", header: "Session", render: (r: any) => <SessionLink sessionKey={r.session_key} /> },
                ]}
              />
            </Panel>

            <Panel title="Sessions by GRU score" description="Highest running score reached (mean surprise of 5 events)" padded={false}>
              <DataTable
                rows={(d.top_sessions || []).map((s: any) => ({ ...s, id: s.session_key }))}
                empty="No sessions scored in this window."
                columns={[
                  { key: "session_key", header: "Session", render: (s: any) => <SessionLink sessionKey={s.session_key} /> },
                  { key: "requests", header: "Requests", render: (s: any) => formatNumber(s.requests) },
                  {
                    key: "gru_session_max",
                    header: "GRU max",
                    render: (s: any) => (
                      <Pill tone={s.gru_over_threshold ? "violet" : "slate"}>{Number(s.gru_session_max).toFixed(2)}</Pill>
                    ),
                  },
                  { key: "max_xgb_probability", header: "XGBoost max", render: (s: any) => `${(s.max_xgb_probability * 100).toFixed(1)}%` },
                  {
                    key: "unknown_event_types",
                    header: "Unknown events",
                    render: (s: any) =>
                      s.unknown_event_types ? <Pill tone="amber" title="Event types the GRU never saw in training">{s.unknown_event_types}</Pill> : "0",
                  },
                  { key: "last_seen", header: "Last seen", render: (s: any) => <span className="whitespace-nowrap">{formatDate(s.last_seen, true)}</span> },
                ]}
              />
            </Panel>
          </div>
        )}
      </QueryState>
    </>
  )
}
