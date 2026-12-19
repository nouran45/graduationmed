"use client"

import React, { useEffect, useState } from "react"
import { RefreshCw, X } from "lucide-react"

import { adminFetch, useAdminQuery } from "@/lib/lib/admin-api"
import { SEC, nextActions, shortRef, type AlertStatus, type SecurityAlert, type SecurityEvent } from "@/lib/security/dashboard"
import {
  Btn,
  DataTable,
  ErrorBox,
  KeyValue,
  Loading,
  PageHeader,
  Panel,
  Tabs,
  formatDate,
  formatNumber,
  humanize,
  inputClass,
  useNotify,
} from "@/components/admin/ui"
import { AlertStatusBadge, EventList, Mono, Pill, SecurityNav, SessionLink, SeverityBadge } from "@/components/admin/security"

const PAGE = 50
const STATUS_TABS = [
  { value: "open,acknowledged", label: "Active" },
  { value: "open", label: "Open" },
  { value: "acknowledged", label: "Acknowledged" },
  { value: "resolved", label: "Resolved" },
  { value: "", label: "All" },
]

export default function SecurityAlertsPage() {
  const [status, setStatus] = useState("open,acknowledged")
  const [severity, setSeverity] = useState("")
  const [skip, setSkip] = useState(0)
  const [selected, setSelected] = useState<string | null>(null)

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("open")
    if (id && /^alr_[0-9a-f]{32}$/.test(id)) setSelected(id)
  }, [])

  const params = new URLSearchParams({ limit: String(PAGE), skip: String(skip) })
  if (status) params.set("status", status)
  if (severity) params.set("severity", severity)
  const q = useAdminQuery<{ total: number; items: SecurityAlert[] }>(SEC.alerts(params))

  return (
    <>
      <PageHeader
        title="Security Alerts"
        description="Raised by the context rules (violations, SESS-01) and the burst checks (blocked attempts, failed logins). Repeated hits are grouped into one alert."
        actions={
          <Btn variant="outline" onClick={q.reload}>
            <RefreshCw className={`h-4 w-4 ${q.loading ? "animate-spin" : ""}`} /> Refresh
          </Btn>
        }
      />
      <SecurityNav />

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs
          tabs={STATUS_TABS}
          value={status}
          onChange={(v) => {
            setStatus(v)
            setSkip(0)
          }}
        />
        <select
          value={severity}
          onChange={(e) => {
            setSeverity(e.target.value)
            setSkip(0)
          }}
          aria-label="Severity"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All severities</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
      </div>

      {q.error && <ErrorBox message={q.error} onRetry={q.reload} />}
      <Panel padded={false}>
        {q.loading && !q.data ? (
          <Loading />
        ) : (
          <>
            <DataTable
              rows={q.data?.items || []}
              empty="No alerts match this filter."
              onRowClick={(a) => setSelected(a.alert_id)}
              columns={[
                { key: "severity", header: "Severity", render: (a) => <SeverityBadge severity={a.severity} /> },
                {
                  key: "title",
                  header: "Alert",
                  render: (a) => (
                    <div>
                      <p className="font-medium text-slate-900">{a.title}</p>
                      <p className="text-xs text-slate-500">{a.endpoint ? `${a.method || ""} ${a.endpoint}` : a.description}</p>
                    </div>
                  ),
                },
                {
                  key: "count",
                  header: "Hits",
                  render: (a) => (
                    <span>
                      {formatNumber(a.count)}
                      {a.status === "acknowledged" && a.new_hits_since_ack > 0 && (
                        <span className="ml-1.5">
                          <Pill tone="amber">+{a.new_hits_since_ack} new</Pill>
                        </span>
                      )}
                    </span>
                  ),
                },
                { key: "session_key", header: "Session", render: (a) => <SessionLink sessionKey={a.session_key} /> },
                { key: "status", header: "Status", render: (a) => <AlertStatusBadge status={a.status} /> },
                { key: "first_seen", header: "First seen", render: (a) => <span className="whitespace-nowrap">{formatDate(a.first_seen, true)}</span> },
                { key: "last_seen", header: "Last seen", render: (a) => <span className="whitespace-nowrap">{formatDate(a.last_seen, true)}</span> },
              ]}
            />
            <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-sm text-slate-500">
              <span>
                {q.data?.total ? `${skip + 1}–${skip + (q.data?.items.length || 0)} of ${formatNumber(q.data.total)}` : "0 alerts"}
              </span>
              <div className="flex gap-2">
                <Btn size="sm" variant="outline" disabled={skip === 0} onClick={() => setSkip(Math.max(0, skip - PAGE))}>
                  Previous
                </Btn>
                <Btn
                  size="sm"
                  variant="outline"
                  disabled={!q.data || skip + PAGE >= q.data.total}
                  onClick={() => setSkip(skip + PAGE)}
                >
                  Next
                </Btn>
              </div>
            </div>
          </>
        )}
      </Panel>

      {selected && <AlertDrawer alertId={selected} onClose={() => setSelected(null)} onChanged={q.reload} />}
    </>
  )
}

function AlertDrawer({ alertId, onClose, onChanged }: { alertId: string; onClose: () => void; onChanged: () => void }) {
  const notify = useNotify()
  const q = useAdminQuery<{ alert: SecurityAlert; events: SecurityEvent[] }>(SEC.alert(alertId))
  const [note, setNote] = useState("")
  const [busy, setBusy] = useState(false)

  async function change(to?: AlertStatus) {
    if (!to && !note.trim()) return
    setBusy(true)
    try {
      await adminFetch(SEC.alert(alertId), {
        method: "PATCH",
        body: JSON.stringify({ ...(to ? { status: to } : {}), ...(note.trim() ? { note: note.trim() } : {}) }),
      })
      notify.ok(to ? `Alert ${humanize(to).toLowerCase()}` : "Note added")
      setNote("")
      q.reload()
      onChanged()
    } catch (e: any) {
      notify.fail(e.message)
      q.reload()
    } finally {
      setBusy(false)
    }
  }

  const a = q.data?.alert
  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-slate-900/40" onClick={onClose} />
      <aside className="relative h-full w-full max-w-2xl overflow-y-auto bg-white shadow-xl" role="dialog" aria-label="Alert details">
        <header className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-slate-200 bg-white px-6 py-4">
          <div>
            {a && (
              <div className="mb-1 flex flex-wrap items-center gap-2">
                <SeverityBadge severity={a.severity} />
                <AlertStatusBadge status={a.status} />
                {a.rule_id && <Pill tone="slate">{a.rule_id}</Pill>}
              </div>
            )}
            <h2 className="text-lg font-semibold text-slate-900">{a?.title || "Alert"}</h2>
          </div>
          <button onClick={onClose} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="space-y-6 p-6">
          {q.loading && !a && <Loading />}
          {q.error && !a && <ErrorBox message={q.error} onRetry={q.reload} />}
          {a && (
            <>
              <p className="text-sm text-slate-600">{a.description}</p>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
                <p>
                  <span className="font-medium text-slate-700">Expected: </span>
                  {a.expected || "—"}
                </p>
                <p className="mt-1">
                  <span className="font-medium text-slate-700">Observed: </span>
                  {a.observed || "—"}
                </p>
              </div>

              <KeyValue
                items={[
                  { label: "Hits", value: `${formatNumber(a.count)}${a.details?.attempts ? ` (latest: ${a.details.attempts} attempts in the window)` : ""}` },
                  { label: "First seen", value: formatDate(a.first_seen, true) },
                  { label: "Last seen", value: formatDate(a.last_seen, true) },
                  { label: "Session", value: <SessionLink sessionKey={a.session_key} /> },
                  { label: "User (pseudonym)", value: <Mono>{shortRef(a.actor_id, 24)}</Mono> },
                  { label: "Role", value: a.actor_role ? humanize(a.actor_role) : "—" },
                  { label: "Network address (pseudonym)", value: <Mono>{a.ip_hash || "—"}</Mono> },
                  { label: "Route", value: a.endpoint ? `${a.method || ""} ${a.endpoint}` : "—" },
                  { label: "Target (pseudonym)", value: <Mono>{shortRef(a.target_ref, 24)}</Mono> },
                ]}
              />

              <div>
                <p className="mb-2 text-sm font-semibold text-slate-900">Actions</p>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={1000}
                  rows={3}
                  placeholder="Optional note: what you checked, who you contacted…"
                  className={inputClass}
                />
                <div className="mt-2 flex flex-wrap gap-2">
                  {nextActions(a.status).map((act) => (
                    <Btn
                      key={act.to}
                      disabled={busy}
                      variant={act.to === "resolved" ? "success" : act.to === "open" ? "outline" : "primary"}
                      onClick={() => change(act.to)}
                    >
                      {act.label}
                    </Btn>
                  ))}
                  <Btn variant="ghost" disabled={busy || !note.trim()} onClick={() => change()}>
                    Add note only
                  </Btn>
                </div>
              </div>

              {(a.notes.length > 0 || (a.history || []).length > 0) && (
                <div>
                  <p className="mb-2 text-sm font-semibold text-slate-900">Activity</p>
                  <ol className="space-y-2 text-sm">
                    {[
                      ...(a.history || []).map((h) => ({ at: h.at, who: h.by?.name, text: `${humanize(h.from)} → ${humanize(h.to)}` })),
                      ...a.notes.map((n) => ({ at: n.at, who: n.by?.name, text: n.text })),
                    ]
                      .sort((x, y) => x.at.localeCompare(y.at))
                      .map((item, i) => (
                        <li key={i} className="rounded-lg border border-slate-100 px-3 py-2">
                          <p className="text-xs text-slate-500">
                            {formatDate(item.at, true)} · {item.who || "—"}
                          </p>
                          <p className="whitespace-pre-wrap text-slate-700">{item.text}</p>
                        </li>
                      ))}
                  </ol>
                </div>
              )}

              <div>
                <p className="mb-2 text-sm font-semibold text-slate-900">
                  Evidence ({q.data?.events.length || 0} events of the first {a.request_ids.length} requests)
                </p>
                <EventList events={q.data?.events || []} />
              </div>
            </>
          )}
        </div>
      </aside>
    </div>
  )
}
