"use client"

/* Shared pieces of the security dashboard pages (/admin/security/*). */
import React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { FlaskConical } from "lucide-react"

import { resultTone, type AlertStatus, type SecurityEvent, type Severity } from "@/lib/security/dashboard"
import { formatDate, humanize } from "@/components/admin/ui"
import { useLanguage } from "@/lib/i18n"

const TONES: Record<string, string> = {
  red: "bg-red-50 text-red-700 ring-red-600/20",
  amber: "bg-amber-50 text-amber-800 ring-amber-600/20",
  emerald: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  violet: "bg-violet-50 text-violet-700 ring-violet-600/20",
  blue: "bg-blue-50 text-blue-700 ring-blue-600/20",
  slate: "bg-slate-100 text-slate-600 ring-slate-500/20",
}

export function Pill({ tone, children, title }: { tone: keyof typeof TONES | string; children: React.ReactNode; title?: string }) {
  return (
    <span
      title={title}
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${TONES[tone] || TONES.slate}`}
    >
      {children}
    </span>
  )
}

export function SeverityBadge({ severity }: { severity: Severity | string }) {
  const { t } = useLanguage()
  const tone = severity === "high" ? "red" : severity === "medium" ? "amber" : "slate"
  return <Pill tone={tone}>{t(humanize(severity))}</Pill>
}

export function AlertStatusBadge({ status }: { status: AlertStatus | string }) {
  const { t } = useLanguage()
  const tone = status === "open" ? "red" : status === "acknowledged" ? "blue" : "emerald"
  return <Pill tone={tone}>{t(humanize(status))}</Pill>
}

export function RuleResultBadge({ result }: { result: string }) {
  const { t } = useLanguage()
  return <Pill tone={resultTone(result)}>{t(humanize(result))}</Pill>
}

export function Mono({ children, title }: { children: React.ReactNode; title?: string }) {
  return (
    <span title={title} className="font-mono text-xs text-slate-600">
      {children}
    </span>
  )
}

export function ExperimentalBanner({ text }: { text?: string }) {
  const { t } = useLanguage()
  return (
    <div className="mb-4 flex items-start gap-3 rounded-xl border border-violet-200 bg-violet-50 p-4 text-sm text-violet-900">
      <FlaskConical className="mt-0.5 h-4 w-4 shrink-0" />
      <div>
        <p className="font-semibold">{t("Experimental: for evaluation only")}</p>
        <p className="mt-0.5 text-violet-800">
          {text ? t(text) : t("These scores come from models trained on data recorded before the December 2026 changes. They do not raise alerts and do not affect any request.")}
        </p>
      </div>
    </div>
  )
}

const SECTIONS = [
  { href: "/admin/security", label: "Overview" },
  { href: "/admin/security/alerts", label: "Alerts" },
  { href: "/admin/security/events", label: "Events" },
  { href: "/admin/security/rules", label: "Rules" },
  { href: "/admin/security/models", label: "AI scores (experimental)" },
  { href: "/admin/security/health", label: "Health & retention" },
]

export function SecurityNav() {
  const { t } = useLanguage()
  const pathname = usePathname()
  const active = (href: string) =>
    href === "/admin/security" ? pathname === href : pathname === href || pathname.startsWith(href + "/")
  return (
    <nav className="mb-6 flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1" aria-label={t("Security dashboard sections")}>
      {SECTIONS.map((s) => (
        <Link
          key={s.href}
          href={s.href}
          className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
            active(s.href) ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
          }`}
        >
          {t(s.label)}
        </Link>
      ))}
    </nav>
  )
}

export function WindowSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t } = useLanguage()
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={t("Time window")}
      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-500"
    >
      <option value="24">{t("Last 24 hours")}</option>
      <option value="168">{t("Last 7 days")}</option>
      <option value="720">{t("Last 30 days")}</option>
    </select>
  )
}

/** Link to the session timeline page for a session key (pseudonym or anon:<address>:<n>). */
export function SessionLink({ sessionKey }: { sessionKey?: string | null }) {
  if (!sessionKey) return <span className="text-slate-400">—</span>
  return (
    <Link
      href={`/admin/security/sessions/${encodeURIComponent(sessionKey)}`}
      className="font-mono text-xs text-teal-700 hover:underline"
      title={sessionKey}
      onClick={(e) => e.stopPropagation()}
    >
      {sessionKey.length > 22 ? `${sessionKey.slice(0, 22)}…` : sessionKey}
    </Link>
  )
}

/** Compact list of security events (alert evidence). */
export function EventList({ events }: { events: SecurityEvent[] }) {
  const { t } = useLanguage()
  if (!events.length) return <p className="text-sm text-slate-500">{t("No stored events for this alert.")}</p>
  return (
    <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 text-sm">
      {events.map((e) => (
        <li key={e.event_id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
          <span className="whitespace-nowrap text-xs text-slate-500">{formatDate(e.timestamp, true)}</span>
          <span className="font-medium text-slate-900">{e.event_type}</span>
          {e.rule_id && <Pill tone="slate">{e.rule_id}</Pill>}
          {e.authorization_result && (
            <Pill tone={e.authorization_result === "denied" ? "amber" : "emerald"}>{e.authorization_result}</Pill>
          )}
          {e.target_relation && <Mono>{e.target_relation}</Mono>}
          {e.status_code !== null && <Mono>HTTP {e.status_code}</Mono>}
          {!e.sig_valid && <Pill tone="red" title={t("The stored record does not match its signature")}>{t("signature mismatch")}</Pill>}
        </li>
      ))}
    </ul>
  )
}
