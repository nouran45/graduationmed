"use client"

import React from "react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { ArrowLeft, RefreshCw } from "lucide-react"

import { useAdminQuery } from "@/lib/lib/admin-api"
import { SEC, type SecurityAlert, type SecurityEvent } from "@/lib/security/dashboard"
import { Btn, DataTable, KeyValue, PageHeader, Panel, QueryState, formatDate, formatNumber } from "@/components/admin/ui"
import { AlertStatusBadge, Mono, Pill, RuleResultBadge, SecurityNav, SeverityBadge } from "@/components/admin/security"

type SessionView = {
  session_key: string
  anonymous: boolean
  truncated: boolean
  summary: { addresses: number; address_changes: number; alternating: boolean; flagged: boolean }
  events: SecurityEvent[]
  alerts: SecurityAlert[]
}

export default function SessionTimelinePage() {
  const params = useParams<{ key: string }>()
  const router = useRouter()
  const key = decodeURIComponent(String(params.key || ""))
  const q = useAdminQuery<SessionView>(key ? SEC.session(key) : null)
  const d = q.data

  return (
    <>
      <PageHeader
        title="Session timeline"
        description={key}
        actions={
          <>
            <Link href="/admin/security/alerts">
              <Btn variant="outline">
                <ArrowLeft className="h-4 w-4" /> Alerts
              </Btn>
            </Link>
            <Btn variant="outline" onClick={q.reload}>
              <RefreshCw className={`h-4 w-4 ${q.loading ? "animate-spin" : ""}`} /> Refresh
            </Btn>
          </>
        }
      />
      <SecurityNav />

      <QueryState {...q}>
        {d && (
          <div className="space-y-6">
            <div className="grid gap-6 lg:grid-cols-3">
              <Panel title="Summary">
                <KeyValue
                  items={[
                    { label: "Kind", value: d.anonymous ? "Signed-out traffic of one address" : "Signed-in session" },
                    { label: "Events shown", value: `${formatNumber(d.events.length)}${d.truncated ? " (latest only)" : ""}` },
                    { label: "Network addresses", value: formatNumber(d.summary.addresses) },
                    {
                      label: "SESS-01",
                      value: d.summary.flagged ? (
                        <Pill tone="violet">
                          {d.summary.address_changes} address change{d.summary.address_changes === 1 ? "" : "s"}
                          {d.summary.alternating ? ", alternating" : ""}
                        </Pill>
                      ) : (
                        <Pill tone="emerald">one address</Pill>
                      ),
                    },
                  ]}
                />
              </Panel>
              <Panel title="Alerts for this session" className="lg:col-span-2" padded={false}>
                <DataTable
                  rows={d.alerts}
                  empty="No alerts for this session."
                  onRowClick={(a) => router.push(`/admin/security/alerts?open=${a.alert_id}`)}
                  columns={[
                    { key: "severity", header: "Severity", render: (a) => <SeverityBadge severity={a.severity} /> },
                    { key: "title", header: "Alert", render: (a) => a.title },
                    { key: "count", header: "Hits", render: (a) => formatNumber(a.count) },
                    { key: "status", header: "Status", render: (a) => <AlertStatusBadge status={a.status} /> },
                  ]}
                />
              </Panel>
            </div>

            <Panel title="Events (oldest first)" description="Each event with the result of the context rules on it." padded={false}>
              <DataTable
                rows={d.events.map((e) => ({ ...e, id: e.event_id }))}
                empty="No events stored for this session."
                columns={[
                  { key: "timestamp", header: "Time", render: (e) => <span className="whitespace-nowrap">{formatDate(e.timestamp, true)}</span> },
                  {
                    key: "event_type",
                    header: "Event",
                    render: (e) => (
                      <div>
                        <p className={e.seq === 0 ? "font-medium text-slate-900" : "pl-3 text-slate-700"}>{e.event_type}</p>
                        {e.seq === 0 && (
                          <p className="text-xs text-slate-500">
                            {e.method} {e.endpoint_template} · HTTP {e.status_code}
                          </p>
                        )}
                      </div>
                    ),
                  },
                  {
                    key: "rules",
                    header: "Rule result",
                    render: (e) =>
                      e.rule_results && e.rule_results.length ? (
                        <div className="flex flex-col items-start gap-1">
                          {e.rule_results.map((r, i) => (
                            <span key={i} className="inline-flex items-center gap-1.5" title={r.observed}>
                              <Mono>{r.rule_id}</Mono> <RuleResultBadge result={r.result} />
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      ),
                  },
                  { key: "ip_hash", header: "Address", render: (e) => <Mono>{e.ip_hash || "—"}</Mono> },
                  {
                    key: "score",
                    header: "AI score (experimental)",
                    render: (e) =>
                      e.experimental_score ? (
                        <span className="text-xs text-violet-800" title="Experimental: display only">
                          {(e.experimental_score.xgb_probability * 100).toFixed(1)}% · GRU {e.experimental_score.gru_running_score.toFixed(2)}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      ),
                  },
                ]}
              />
            </Panel>
          </div>
        )}
      </QueryState>
    </>
  )
}
