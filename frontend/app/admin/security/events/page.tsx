"use client"

import React, { useEffect, useState } from "react"
import { RefreshCw, Search } from "lucide-react"

import { adminFetch } from "@/lib/lib/admin-api"
import { SEC, eventQuery, shortRef, type SecurityEvent } from "@/lib/security/dashboard"
import { Btn, DataTable, ErrorBox, Field, Loading, PageHeader, Panel, formatDate, formatNumber, inputClass } from "@/components/admin/ui"
import { Mono, Pill, SecurityNav, SessionLink } from "@/components/admin/security"

const PAGE = 100
const EMPTY = {
  event_type: "",
  rule_id: "",
  authorization_result: "",
  outcome: "",
  endpoint_template: "",
  ip_hash: "",
  session_id: "",
  request_id: "",
}
const RULES = ["AUTH-01", "HIST-01", "RX-01", "RX-02", "VAULT-01", "PHARM-01", "PHARM-02", "INV-01", "INV-02", "ADMIN-01"]

export default function SecurityEventsPage() {
  const [form, setForm] = useState<Record<string, string>>(EMPTY)
  const [applied, setApplied] = useState<Record<string, string>>(EMPTY)
  const [rows, setRows] = useState<SecurityEvent[]>([])
  const [more, setMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    adminFetch<SecurityEvent[]>(SEC.events(eventQuery(applied, PAGE)))
      .then((d) => {
        if (cancelled) return
        setRows(d)
        setMore(d.length === PAGE)
        setError(null)
      })
      .catch((e) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [applied, tick])

  async function loadOlder() {
    const oldest = rows[rows.length - 1]?.timestamp
    if (!oldest) return
    // events can share a millisecond: ask from 1 ms after the oldest one shown and drop the ones already listed
    const until = new Date(new Date(oldest).getTime() + 1).toISOString()
    try {
      const d = await adminFetch<SecurityEvent[]>(SEC.events(eventQuery(applied, PAGE, until)))
      const seen = new Set(rows.map((r) => r.event_id))
      const fresh = d.filter((r) => !seen.has(r.event_id))
      setRows((prev) => [...prev, ...fresh])
      setMore(d.length === PAGE && fresh.length > 0)
    } catch (e: any) {
      setError(e.message)
    }
  }

  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm({ ...form, [k]: e.target.value })

  return (
    <>
      <PageHeader
        title="Security Events"
        description="Every signed security record, newest first. Users, sessions, addresses and resources appear only as pseudonyms."
        actions={
          <Btn variant="outline" onClick={() => setTick((t) => t + 1)}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Btn>
        }
      />
      <SecurityNav />

      <Panel className="mb-4">
        <form
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
          onSubmit={(e) => {
            e.preventDefault()
            setApplied(form)
          }}
        >
          <Field label="Event type">
            <input value={form.event_type} onChange={set("event_type")} placeholder="e.g. auth.login.failure" className={inputClass} />
          </Field>
          <Field label="Rule">
            <select value={form.rule_id} onChange={set("rule_id")} className={inputClass}>
              <option value="">Any</option>
              {RULES.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </Field>
          <Field label="Decision">
            <select value={form.authorization_result} onChange={set("authorization_result")} className={inputClass}>
              <option value="">Any</option>
              <option value="allowed">Allowed</option>
              <option value="denied">Denied</option>
            </select>
          </Field>
          <Field label="Outcome">
            <select value={form.outcome} onChange={set("outcome")} className={inputClass}>
              <option value="">Any</option>
              {["success", "failure", "denied", "rejected", "blocked", "error"].map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
          </Field>
          <Field label="Route">
            <input value={form.endpoint_template} onChange={set("endpoint_template")} placeholder="/api/prescriptions/{prescription_id}" className={inputClass} />
          </Field>
          <Field label="Network address (pseudonym)">
            <input value={form.ip_hash} onChange={set("ip_hash")} placeholder="ip_…" className={inputClass} />
          </Field>
          <Field label="Session (pseudonym)">
            <input value={form.session_id} onChange={set("session_id")} placeholder="session_…" className={inputClass} />
          </Field>
          <Field label="Request id">
            <input value={form.request_id} onChange={set("request_id")} placeholder="req_…" className={inputClass} />
          </Field>
          <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
            <Btn type="submit">
              <Search className="h-4 w-4" /> Apply filters
            </Btn>
            <Btn
              type="button"
              variant="outline"
              onClick={() => {
                setForm(EMPTY)
                setApplied(EMPTY)
              }}
            >
              Clear
            </Btn>
          </div>
        </form>
      </Panel>

      {error && <ErrorBox message={error} onRetry={() => setTick((t) => t + 1)} />}
      <Panel padded={false}>
        {loading && !rows.length ? (
          <Loading />
        ) : (
          <>
            <DataTable
              rows={rows.map((r) => ({ ...r, id: r.event_id }))}
              empty="No events match these filters."
              columns={[
                { key: "timestamp", header: "Time", render: (e) => <span className="whitespace-nowrap">{formatDate(e.timestamp, true)}</span> },
                {
                  key: "event_type",
                  header: "Event",
                  render: (e) => (
                    <div>
                      <p className="font-medium text-slate-900">{e.event_type}</p>
                      <p className="text-xs text-slate-500">
                        {e.method} {e.endpoint_template}
                      </p>
                    </div>
                  ),
                },
                {
                  key: "decision",
                  header: "Decision",
                  render: (e) =>
                    e.authorization_result ? (
                      <div className="flex flex-col items-start gap-1">
                        <Pill tone={e.authorization_result === "denied" ? "amber" : "emerald"}>
                          {e.rule_id} {e.authorization_result}
                        </Pill>
                        {e.target_relation && <Mono>{e.target_relation}</Mono>}
                      </div>
                    ) : (
                      <span className="text-slate-400">—</span>
                    ),
                },
                { key: "status_code", header: "HTTP", render: (e) => <Mono>{e.status_code ?? "—"}</Mono> },
                { key: "actor_role", header: "Role", render: (e) => e.actor_role },
                { key: "session_id", header: "Session", render: (e) => <SessionLink sessionKey={e.session_id} /> },
                { key: "ip_hash", header: "Address", render: (e) => <Mono title={e.ip_hash || ""}>{shortRef(e.ip_hash, 10)}</Mono> },
                {
                  key: "sig_valid",
                  header: "Signature",
                  render: (e) => (e.sig_valid ? <Pill tone="emerald">valid</Pill> : <Pill tone="red">mismatch</Pill>),
                },
              ]}
            />
            <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-sm text-slate-500">
              <span>Showing {formatNumber(rows.length)} events</span>
              {more && (
                <Btn size="sm" variant="outline" onClick={loadOlder}>
                  Load older
                </Btn>
              )}
            </div>
          </>
        )}
      </Panel>
    </>
  )
}
