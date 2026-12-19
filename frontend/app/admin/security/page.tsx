"use client"

import React, { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Activity, AlertOctagon, KeyRound, RefreshCw, ShieldAlert, ShieldX } from "lucide-react"

import { useAdminQuery } from "@/lib/lib/admin-api"
import { SEC, bucketLabel, fillBuckets, type SecurityAlert } from "@/lib/security/dashboard"
import {
  Btn,
  DataTable,
  HBarList,
  LineChart,
  PageHeader,
  Panel,
  QueryState,
  StatCard,
  formatDate,
  formatNumber,
} from "@/components/admin/ui"
import { AlertStatusBadge, SecurityNav, SeverityBadge, WindowSelect } from "@/components/admin/security"

type Bucket = {
  bucket: string
  events: number
  requests: number
  errors: number
  denied: number
  login_failures: number
  invalid_tokens: number
  rate_limited: number
  new_alerts: number
}

type Overview = {
  window_hours: number
  bucket: "hour" | "day"
  totals: Record<string, number>
  timeline: Bucket[]
  alerts: {
    open: Record<string, number>
    acknowledged: Record<string, number>
    new_in_window: number
    latest: SecurityAlert[]
  }
  top_denied_routes: { key: string | null; count: number }[]
  top_denied_rules: { key: string | null; count: number }[]
  health: Record<string, number | string>
}

const EMPTY = { events: 0, requests: 0, errors: 0, denied: 0, login_failures: 0, invalid_tokens: 0, rate_limited: 0, new_alerts: 0 }

export default function SecurityOverviewPage() {
  const router = useRouter()
  const [hours, setHours] = useState("24")
  const q = useAdminQuery<Overview>(SEC.overview(Number(hours)))
  const d = q.data

  const timeline = d ? fillBuckets<Bucket>(d.timeline, d.window_hours, d.bucket, EMPTY) : []
  const labels = timeline.map((b) => bucketLabel(b.bucket, d?.bucket || "hour"))
  const openCount = d ? Object.values(d.alerts.open).reduce((a, b) => a + b, 0) : 0
  const ackCount = d ? Object.values(d.alerts.acknowledged).reduce((a, b) => a + b, 0) : 0
  const healthy =
    d && Number(d.health.events_dropped) === 0 && Number(d.health.detection_errors) === 0 && Number(d.health.detection_dropped) === 0

  return (
    <>
      <PageHeader
        title="Security Dashboard"
        description="Live monitoring of the MediCheck security events: access decisions, sign-in abuse and the alerts raised by the context rules."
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

      <QueryState {...q}>
        {d && (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                label="Open alerts"
                value={formatNumber(openCount)}
                hint={`${d.alerts.open.high || 0} high · ${ackCount} acknowledged`}
                icon={<AlertOctagon className="h-5 w-5" />}
                tone={d.alerts.open.high ? "rose" : openCount ? "amber" : "teal"}
                href="/admin/security/alerts"
              />
              <StatCard
                label="Requests"
                value={formatNumber(d.totals.requests)}
                hint={`${formatNumber(d.totals.signed_in_sessions)} signed-in sessions`}
                icon={<Activity className="h-5 w-5" />}
                tone="blue"
              />
              <StatCard
                label="Denied by access rules"
                value={formatNumber(d.totals.denied)}
                hint={`${formatNumber(d.totals.invalid_tokens)} invalid tokens`}
                icon={<ShieldX className="h-5 w-5" />}
                tone="amber"
                href="/admin/security/events"
              />
              <StatCard
                label="Failed logins"
                value={formatNumber(d.totals.login_failures)}
                hint={`${formatNumber(d.totals.rate_limited)} rate-limited requests`}
                icon={<KeyRound className="h-5 w-5" />}
                tone="violet"
              />
            </div>

            <div className="grid gap-6 xl:grid-cols-3">
              <Panel
                className="xl:col-span-2"
                title="Traffic"
                description={`Requests and denials per ${d.bucket} (your local time)`}
              >
                <LineChart
                  labels={labels}
                  series={[
                    { name: "Requests", values: timeline.map((b) => b.requests), color: "#2563eb" },
                    { name: "Denied", values: timeline.map((b) => b.denied), color: "#f59e0b" },
                    { name: "Failed logins", values: timeline.map((b) => b.login_failures), color: "#7c3aed" },
                  ]}
                />
              </Panel>
              <Panel title="Alerts needing attention" description={`${d.alerts.new_in_window} new in this window`}>
                {(["open", "acknowledged"] as const).map((st) => (
                  <div key={st} className="mb-5 last:mb-0">
                    <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">{st}</p>
                    <HBarList
                      color={st === "open" ? "#e11d48" : "#2563eb"}
                      items={(["high", "medium", "low"] as const).map((sev) => ({
                        label: sev.charAt(0).toUpperCase() + sev.slice(1),
                        value: d.alerts[st][sev] || 0,
                      }))}
                    />
                  </div>
                ))}
              </Panel>
            </div>

            <div className="grid gap-6 xl:grid-cols-3">
              <Panel
                className="xl:col-span-2"
                title="Latest open alerts"
                actions={
                  <Link href="/admin/security/alerts" className="text-xs font-medium text-teal-700 hover:underline">
                    All alerts →
                  </Link>
                }
                padded={false}
              >
                <DataTable
                  rows={d.alerts.latest}
                  empty="No open alerts."
                  onRowClick={(a) => router.push(`/admin/security/alerts?open=${a.alert_id}`)}
                  columns={[
                    { key: "severity", header: "Severity", render: (a) => <SeverityBadge severity={a.severity} /> },
                    { key: "title", header: "Alert", render: (a) => <span className="font-medium text-slate-900">{a.title}</span> },
                    { key: "count", header: "Hits", render: (a) => formatNumber(a.count) },
                    { key: "status", header: "Status", render: (a) => <AlertStatusBadge status={a.status} /> },
                    { key: "last_seen", header: "Last seen", render: (a) => <span className="whitespace-nowrap">{formatDate(a.last_seen, true)}</span> },
                  ]}
                />
              </Panel>
              <Panel title="Most denied">
                <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">Rules</p>
                <HBarList items={d.top_denied_rules.map((r) => ({ label: r.key || "—", value: r.count }))} color="#f59e0b" />
                <p className="mb-2 mt-5 text-xs font-medium uppercase tracking-wide text-slate-500">Routes</p>
                <HBarList items={d.top_denied_routes.map((r) => ({ label: r.key || "—", value: r.count }))} color="#64748b" />
              </Panel>
            </div>

            <Panel title="Collection health">
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-600">
                <span className={`inline-flex items-center gap-2 font-medium ${healthy ? "text-emerald-700" : "text-amber-700"}`}>
                  <ShieldAlert className="h-4 w-4" />
                  {healthy ? "All events collected and checked" : "Some events were not processed; see Health"}
                </span>
                <span>Dropped events: {formatNumber(Number(d.health.events_dropped))}</span>
                <span>Spilled to disk: {formatNumber(Number(d.health.events_spilled))}</span>
                <span>Detection errors: {formatNumber(Number(d.health.detection_errors))}</span>
                <span>AI scores: {String(d.health.model_scoring)}</span>
                <Link href="/admin/security/health" className="font-medium text-teal-700 hover:underline">
                  Details →
                </Link>
              </div>
            </Panel>
          </div>
        )}
      </QueryState>
    </>
  )
}
