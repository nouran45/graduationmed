/**
 * Security dashboard (Phase 7): API paths, types and the small pieces of logic the pages share.
 * Pure functions only (no React, no fetch), so they are unit-tested in tests/security-dashboard.test.mjs.
 */

export type Severity = "high" | "medium" | "low"
export type AlertStatus = "open" | "acknowledged" | "resolved"

export type AlertPerson = { user_id: string; name: string }

export type SecurityAlert = {
  alert_id: string
  kind: string
  severity: Severity
  status: AlertStatus
  title: string
  description: string
  rule_id: string | null
  expected: string
  observed: string
  count: number
  new_hits_since_ack: number
  first_seen: string
  last_seen: string
  session_key: string | null
  actor_id: string | null
  actor_role: string | null
  ip_hash: string | null
  endpoint: string | null
  method: string | null
  event_type: string | null
  target_ref: string | null
  request_ids: string[]
  details: Record<string, string | number | boolean>
  notes: { at: string; by: AlertPerson; text: string }[]
  history?: { at: string; by: AlertPerson; from: AlertStatus; to: AlertStatus }[]
  acknowledged_at: string | null
  acknowledged_by: AlertPerson | null
  resolved_at: string | null
  resolved_by: AlertPerson | null
}

export type SecurityEvent = {
  event_id: string
  timestamp: string
  seq: number
  source: "middleware" | "audit"
  event_type: string
  event_category: string
  request_id: string
  session_id: string | null
  actor_id: string | null
  actor_role: string
  ip_hash: string | null
  method: string
  endpoint_template: string
  route_sensitivity: string
  resource_type: string | null
  target_relation: string | null
  target_ref: string | null
  authorization_result: "allowed" | "denied" | null
  rule_id: string | null
  outcome: string | null
  status_code: number | null
  latency_ms: number | null
  details: Record<string, unknown>
  sig_valid: boolean
  rule_results?: { rule_id: string; result: string; observed: string }[]
  experimental_score?: {
    xgb_probability: number
    predicted_category: string
    gru_running_score: number
    gru_over_threshold: boolean
  }
}

export const SEC = {
  overview: (hours: number) => `/api/security/overview?hours=${hours}`,
  alerts: (q: URLSearchParams) => `/api/security/alerts?${q.toString()}`,
  alert: (id: string) => `/api/security/alerts/${encodeURIComponent(id)}`,
  events: (q: URLSearchParams) => `/api/security/events?${q.toString()}`,
  session: (key: string) => `/api/security/sessions/${encodeURIComponent(key)}/events`,
  rules: (hours: number) => `/api/security/rules?hours=${hours}`,
  health: "/api/security/health",
  scores: (hours: number) => `/api/security/model-scores?hours=${hours}`,
  retention: "/api/security/settings/retention",
}

export const WINDOWS = [
  { value: "24", label: "24 hours" },
  { value: "168", label: "7 days" },
  { value: "720", label: "30 days" },
]

export const SEVERITY_ORDER: Severity[] = ["high", "medium", "low"]

/** Status changes an administrator can make from a given status (open -> acknowledged -> resolved; reopen). */
export function nextActions(status: AlertStatus): { to: AlertStatus; label: string }[] {
  if (status === "open")
    return [
      { to: "acknowledged", label: "Acknowledge" },
      { to: "resolved", label: "Resolve" },
    ]
  if (status === "acknowledged") return [{ to: "resolved", label: "Resolve" }, { to: "open", label: "Reopen" }]
  return [{ to: "open", label: "Reopen" }]
}

/** Label of a timeline bucket ("2026-12-17T09:00:00Z") in the viewer's time zone. */
export function bucketLabel(bucket: string, unit: "hour" | "day"): string {
  const d = new Date(bucket)
  if (isNaN(d.getTime())) return bucket
  return unit === "hour"
    ? d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString(undefined, { month: "short", day: "numeric" })
}

/** Fills the hours/days with no events so the chart's x axis is continuous. */
export function fillBuckets<T extends { bucket: string }>(
  rows: T[],
  hours: number,
  unit: "hour" | "day",
  empty: Omit<T, "bucket">,
  now: number = Date.now(),
): T[] {
  const step = unit === "hour" ? 3600_000 : 86400_000
  const n = unit === "hour" ? hours : Math.ceil(hours / 24)
  const end = new Date(now)
  if (unit === "hour") end.setUTCMinutes(0, 0, 0)
  else end.setUTCHours(0, 0, 0, 0)
  const byKey = new Map(rows.map((r) => [r.bucket, r]))
  const out: T[] = []
  for (let i = n - 1; i >= 0; i--) {
    const key = new Date(end.getTime() - i * step).toISOString().replace(".000Z", "Z")
    out.push(byKey.get(key) ?? ({ bucket: key, ...empty } as T))
  }
  return out
}

/** Short form of a pseudonym for tables: "session_ab12cd34ef56" -> "session_ab12cd…". */
export function shortRef(ref?: string | null, keep = 14): string {
  if (!ref) return "—"
  return ref.length > keep + 1 ? `${ref.slice(0, keep)}…` : ref
}

/** Band of an experimental probability, for colouring only. */
export function scoreBand(p: number, threshold: number): "high" | "elevated" | "low" {
  if (p >= threshold) return "high"
  if (p >= threshold / 2) return "elevated"
  return "low"
}

/** Rule result -> badge tone name used by StatusBadge-like components. */
export function resultTone(result: string): "red" | "amber" | "emerald" | "slate" | "violet" {
  switch (result) {
    case "violation":
      return "red"
    case "blocked":
      return "amber"
    case "pass":
      return "emerald"
    case "suspicious":
      return "violet"
    default:
      return "slate"
  }
}

/** Query string for the events explorer from the filter form (empty values are left out). */
export function eventQuery(filters: Record<string, string>, limit = 100, until?: string): URLSearchParams {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(filters)) if (v && v.trim()) q.set(k, v.trim())
  q.set("limit", String(limit))
  if (until) q.set("until", until)
  return q
}
