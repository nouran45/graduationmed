"use client"

import React, { useEffect, useState } from "react"
import { RefreshCw, Save } from "lucide-react"

import { adminFetch, useAdminQuery } from "@/lib/lib/admin-api"
import { SEC } from "@/lib/security/dashboard"
import { Btn, Field, KeyValue, PageHeader, Panel, QueryState, formatDate, formatNumber, inputClass, useNotify } from "@/components/admin/ui"
import { Mono, Pill, SecurityNav } from "@/components/admin/security"

type Health = {
  generated_at: string
  event_sink: Record<string, any>
  detector: Record<string, any>
  database: { ping_ms: number | null; stored: Record<string, number> }
  retention: { events_days: number; alerts_days: number; scores_days: number }
  ttl_indexes: Record<string, Record<string, number | string>>
  models: Record<string, any>
}

type Retention = {
  events_days: number
  alerts_days: number
  scores_days: number
  updated_at: string | null
  updated_by: { name?: string } | null
  limits: Record<string, { min: number; max: number }>
}

const RET_FIELDS: { key: "events_days" | "alerts_days" | "scores_days"; label: string; hint: string }[] = [
  { key: "events_days", label: "Security events", hint: "every signed event record" },
  { key: "alerts_days", label: "Resolved alerts", hint: "open and acknowledged alerts are never deleted" },
  { key: "scores_days", label: "Experimental AI scores", hint: "per-request model scores" },
]

export default function SecurityHealthPage() {
  const q = useAdminQuery<Health>(SEC.health)
  const me = useAdminQuery<{ role: string }>("/users/me")
  const d = q.data
  const sink = d?.event_sink || {}
  const det = d?.detector || {}
  const ok = d && !sink.dropped && !det.errors && !det.dropped_requests && (det.mode !== "thread" || det.thread_alive)

  return (
    <>
      <PageHeader
        title="Health & retention"
        description="Is every security event collected, stored and checked? How long is security data kept?"
        actions={
          <Btn variant="outline" onClick={q.reload}>
            <RefreshCw className={`h-4 w-4 ${q.loading ? "animate-spin" : ""}`} /> Refresh
          </Btn>
        }
      />
      <SecurityNav />

      <QueryState {...q}>
        {d && (
          <div className="space-y-6">
            <Panel>
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <Pill tone={ok ? "emerald" : "amber"}>{ok ? "Healthy" : "Attention needed"}</Pill>
                <span className="text-slate-500">Checked {formatDate(d.generated_at, true)}</span>
                <span className="text-slate-500">Database ping: {d.database.ping_ms === null ? "failed" : `${d.database.ping_ms} ms`}</span>
              </div>
            </Panel>

            <div className="grid gap-6 lg:grid-cols-2">
              <Panel title="Event collection" description="Requests never wait for storage; events go through a queue to the security database.">
                <KeyValue
                  items={[
                    { label: "Mode", value: sink.mode },
                    { label: "Written", value: formatNumber(sink.written) },
                    { label: "Queued now", value: `${formatNumber(sink.queued)} of ${formatNumber(sink.queue_capacity)}` },
                    { label: "Spilled to disk (database unavailable)", value: formatNumber(sink.spilled) },
                    { label: "Replayed from disk", value: formatNumber(sink.replayed) },
                    { label: "Dropped", value: <span className={sink.dropped ? "font-semibold text-red-700" : ""}>{formatNumber(sink.dropped)}</span> },
                    { label: "Write failures (retried)", value: formatNumber(sink.write_failures) },
                    { label: "Duplicates ignored", value: formatNumber(sink.duplicates) },
                  ]}
                />
              </Panel>
              <Panel title="Live detection" description="Context rules, SESS-01 and burst checks on every finished request.">
                <KeyValue
                  items={[
                    { label: "Mode", value: `${det.mode}${det.mode === "thread" ? (det.thread_alive ? " (running)" : " (STOPPED)") : ""}` },
                    { label: "Requests checked", value: formatNumber(det.requests) },
                    { label: "Rule results", value: formatNumber(det.rule_results) },
                    { label: "Violations / blocked / suspicious", value: `${formatNumber(det.violations)} / ${formatNumber(det.blocked)} / ${formatNumber(det.suspicious)}` },
                    { label: "Alert hits", value: formatNumber(det.alert_hits) },
                    { label: "Sessions in memory", value: formatNumber(det.sessions_tracked) },
                    { label: "Dropped (queue full)", value: formatNumber(det.dropped_requests) },
                    {
                      label: "Errors",
                      value: det.errors ? (
                        <span className="text-red-700">
                          {formatNumber(det.errors)} · <Mono>{det.last_error}</Mono>
                        </span>
                      ) : (
                        "0"
                      ),
                    },
                    { label: "AI scores (experimental)", value: det.model_scoring },
                  ]}
                />
              </Panel>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <Panel title="Stored records">
                <KeyValue
                  items={Object.entries(d.database.stored).map(([k, v]) => ({ label: k, value: formatNumber(v) }))}
                />
                <p className="mt-4 mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">Automatic deletion (TTL indexes)</p>
                <KeyValue
                  items={Object.entries(d.ttl_indexes).map(([coll, idx]) => ({
                    label: coll,
                    value: Object.keys(idx).length
                      ? Object.entries(idx)
                          .map(([n, days]) => (typeof days === "number" ? `${n}: ${days} days` : `${n}: ${days}`))
                          .join(", ")
                      : "none",
                  }))}
                />
              </Panel>
              <RetentionPanel isSuper={me.data?.role === "super_admin"} onSaved={q.reload} />
            </div>
          </div>
        )}
      </QueryState>
    </>
  )
}

function RetentionPanel({ isSuper, onSaved }: { isSuper: boolean; onSaved: () => void }) {
  const notify = useNotify()
  const r = useAdminQuery<Retention>(SEC.retention)
  const [form, setForm] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (r.data) setForm({ events_days: String(r.data.events_days), alerts_days: String(r.data.alerts_days), scores_days: String(r.data.scores_days) })
  }, [r.data])

  async function save() {
    setBusy(true)
    try {
      const body = Object.fromEntries(RET_FIELDS.map((f) => [f.key, Number(form[f.key])]))
      const res = await adminFetch<Retention & { problems: string[] }>(SEC.retention, { method: "PUT", body: JSON.stringify(body) })
      if (res.problems?.length) notify.fail(res.problems.join("; "), "Saved, but the database refused a change")
      else notify.ok("Retention saved", "MongoDB removes older records within about a minute.")
      r.reload()
      onSaved()
    } catch (e: any) {
      notify.fail(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Panel
      title="Retention"
      description={isSuper ? "How long security data is kept. Super Admin only." : "Set by the Super Admin."}
    >
      <QueryState {...r}>
        {r.data && (
          <div className="space-y-3">
            {RET_FIELDS.map((f) => {
              const lim = r.data!.limits[f.key]
              return (
                <Field key={f.key} label={`${f.label} (days)`} hint={`${f.hint}; ${lim.min}–${lim.max} days`}>
                  <input
                    type="number"
                    min={lim.min}
                    max={lim.max}
                    disabled={!isSuper}
                    value={form[f.key] ?? ""}
                    onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                    className={`${inputClass} disabled:bg-slate-50 disabled:text-slate-500`}
                  />
                </Field>
              )
            })}
            <p className="text-xs text-slate-500">
              {r.data.updated_at ? `Last changed ${formatDate(r.data.updated_at, true)} by ${r.data.updated_by?.name || "—"}` : "Using the server defaults."}
            </p>
            {isSuper && (
              <Btn onClick={save} disabled={busy}>
                <Save className="h-4 w-4" /> Save retention
              </Btn>
            )}
          </div>
        )}
      </QueryState>
    </Panel>
  )
}
