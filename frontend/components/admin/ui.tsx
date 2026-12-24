"use client"

import React, { useState } from "react"
import Link from "next/link"
import { AlertTriangle, Inbox, Loader2, Search } from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { useLanguage } from "@/lib/i18n"

/* ────────────────────────────────────────────────────────────────────────── */
/* Formatting helpers                                                          */
/* ────────────────────────────────────────────────────────────────────────── */
export const PALETTE = ["#0d9488", "#2563eb", "#f59e0b", "#e11d48", "#7c3aed", "#64748b", "#0891b2", "#84cc16"]

export function formatDate(value?: string | null, withTime = false): string {
  if (!value) return "—"
  const d = new Date(value)
  if (isNaN(d.getTime())) return "—"
  return withTime
    ? d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
    : d.toLocaleDateString(undefined, { dateStyle: "medium" })
}

export function formatNumber(n?: number | null): string {
  return n === null || n === undefined ? "—" : n.toLocaleString()
}

export function humanize(s?: string | null): string {
  if (!s) return "—"
  return s.replace(/[._]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
}

export function useNotify() {
  const { toast } = useToast()
  return {
    ok: (title: string, description?: string) => toast({ title, description }),
    fail: (description: string, title = "Action failed") => toast({ title, description, variant: "destructive" }),
  }
}

/* ────────────────────────────────────────────────────────────────────────── */
/* Basic building blocks                                                       */
/* ────────────────────────────────────────────────────────────────────────── */
type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "danger" | "outline" | "ghost" | "success"
  size?: "sm" | "md"
}

export function Btn({ variant = "primary", size = "md", className = "", ...props }: BtnProps) {
  const { t } = useLanguage()
  const variants: Record<string, string> = {
    primary: "bg-teal-600 text-white hover:bg-teal-700",
    success: "bg-emerald-600 text-white hover:bg-emerald-700",
    danger: "bg-red-600 text-white hover:bg-red-700",
    outline: "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
    ghost: "text-slate-600 hover:bg-slate-100",
  }
  const sizes: Record<string, string> = { sm: "px-2.5 py-1.5 text-xs", md: "px-4 py-2 text-sm" }
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${sizes[size]} ${className}`}
    >
      {typeof props.children === "string" ? t(props.children) : props.children}
    </button>
  )
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string
  description?: string
  actions?: React.ReactNode
}) {
  const { t } = useLanguage()
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">{t(title)}</h1>
        {description && <p className="mt-1 text-sm text-slate-500">{t(description)}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function Panel({
  title,
  description,
  actions,
  children,
  className = "",
  padded = true,
}: {
  title?: string
  description?: string
  actions?: React.ReactNode
  children: React.ReactNode
  className?: string
  padded?: boolean
}) {
  const { t } = useLanguage()
  return (
    <section className={`rounded-xl border border-slate-200 bg-white shadow-sm ${className}`}>
      {(title || actions) && (
        <header className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            {title && <h2 className="text-sm font-semibold text-slate-900">{t(title)}</h2>}
            {description && <p className="mt-0.5 text-xs text-slate-500">{t(description)}</p>}
          </div>
          {actions}
        </header>
      )}
      <div className={padded ? "p-5" : ""}>{children}</div>
    </section>
  )
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = "teal",
  href,
}: {
  label: string
  value: React.ReactNode
  hint?: string
  icon?: React.ReactNode
  tone?: "teal" | "amber" | "blue" | "violet" | "rose" | "slate"
  href?: string
}) {
  const { t } = useLanguage()
  const tones: Record<string, string> = {
    teal: "bg-teal-50 text-teal-700",
    amber: "bg-amber-50 text-amber-700",
    blue: "bg-blue-50 text-blue-700",
    violet: "bg-violet-50 text-violet-700",
    rose: "bg-rose-50 text-rose-700",
    slate: "bg-slate-100 text-slate-700",
  }
  const body = (
    <div className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md">
      <div className="min-w-0">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{t(label)}</p>
        <p className="mt-1.5 text-2xl font-bold text-slate-900">{value}</p>
        {hint && <p className="mt-0.5 text-xs text-slate-500">{t(hint)}</p>}
      </div>
      {icon && <div className={`rounded-lg p-2.5 ${tones[tone]}`}>{icon}</div>}
    </div>
  )
  return href ? <Link href={href}>{body}</Link> : body
}

const BADGE_TONES: Record<string, string> = {
  active: "emerald",
  approved: "emerald",
  verified: "emerald",
  online: "emerald",
  healthy: "emerald",
  ok: "emerald",
  pending: "amber",
  under_review: "blue",
  more_info: "violet",
  idle: "slate",
  unknown: "slate",
  no_data: "slate",
  not_configured: "slate",
  degraded: "amber",
  unavailable: "amber",
  rejected: "red",
  suspended: "red",
  offline: "red",
  not_found: "red",
  failed: "red",
}

export function StatusBadge({ status, label }: { status?: string | null; label?: string }) {
  const { t } = useLanguage()
  const key = (status || "unknown").toLowerCase()
  const tone = BADGE_TONES[key] || "slate"
  const tones: Record<string, string> = {
    emerald: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
    amber: "bg-amber-50 text-amber-700 ring-amber-600/20",
    blue: "bg-blue-50 text-blue-700 ring-blue-600/20",
    violet: "bg-violet-50 text-violet-700 ring-violet-600/20",
    red: "bg-red-50 text-red-700 ring-red-600/20",
    slate: "bg-slate-100 text-slate-600 ring-slate-500/20",
  }
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${tones[tone]}`}>
      {label ? t(label) : t(humanize(key))}
    </span>
  )
}

export function Loading({ label = "Loading…" }: { label?: string }) {
  const { t } = useLanguage()
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
      <Loader2 className="h-4 w-4 animate-spin" /> {t(label)}
    </div>
  )
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { t } = useLanguage()
  return (
    <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="flex-1">
        <p className="font-medium">{t("Could not load this data")}</p>
        <p className="mt-0.5 text-red-700">{t(message)}</p>
      </div>
      {onRetry && (
        <Btn size="sm" variant="outline" onClick={onRetry}>
          {t("Retry")}
        </Btn>
      )}
    </div>
  )
}

export function Empty({ message = "Nothing to show yet." }: { message?: string }) {
  const { t } = useLanguage()
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-10 text-sm text-slate-500">
      <Inbox className="h-6 w-6 text-slate-300" />
      {t(message)}
    </div>
  )
}

export function Tabs({
  tabs,
  value,
  onChange,
}: {
  tabs: { value: string; label: string; count?: number }[]
  value: string
  onChange: (v: string) => void
}) {
  const { t } = useLanguage()
  return (
    <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
      {tabs.map((tab) => (
        <button
          key={tab.value}
          onClick={() => onChange(tab.value)}
          className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
            value === tab.value ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
          }`}
        >
          {t(tab.label)}
          {tab.count !== undefined && <span className="ml-1.5 text-slate-400">{tab.count}</span>}
        </button>
      ))}
    </div>
  )
}

export function SearchBox({
  value,
  onChange,
  placeholder = "Search…",
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
}) {
  const { t } = useLanguage()
  return (
    <div className="relative w-full sm:w-72">
      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={t(placeholder)}
        className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"
      />
    </div>
  )
}

export const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20"

export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  const { t } = useLanguage()
  return (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-slate-600">{t(label)}</span>
      {children}
      {hint && <span className="block text-xs text-slate-400">{t(hint)}</span>}
    </label>
  )
}

export function KeyValue({ items }: { items: { label: string; value: React.ReactNode }[] }) {
  const { t } = useLanguage()
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
      {items.map((i) => (
        <div key={i.label}>
          <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">{t(i.label)}</dt>
          <dd className="mt-0.5 break-words text-sm text-slate-800">{i.value || "—"}</dd>
        </div>
      ))}
    </dl>
  )
}

/* ────────────────────────────────────────────────────────────────────────── */
/* Data table                                                                  */
/* ────────────────────────────────────────────────────────────────────────── */
export type Column<T> = {
  key: string
  header: string
  render?: (row: T) => React.ReactNode
  className?: string
}

export function DataTable<T extends Record<string, any>>({
  columns,
  rows,
  onRowClick,
  empty = "No records found.",
}: {
  columns: Column<T>[]
  rows: T[]
  onRowClick?: (row: T) => void
  empty?: string
}) {
  const { t } = useLanguage()
  if (!rows.length) return <Empty message={t(empty)} />
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-slate-100 text-xs uppercase tracking-wide text-slate-500">
            {columns.map((c) => (
              <th key={c.key} className={`whitespace-nowrap px-4 py-3 font-medium ${c.className || ""}`}>
                {t(c.header)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row, i) => (
            <tr
              key={row.id ?? i}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={onRowClick ? "cursor-pointer hover:bg-slate-50" : ""}
            >
              {columns.map((c) => (
                <td key={c.key} className={`px-4 py-3 text-slate-700 ${c.className || ""}`}>
                  {c.render ? c.render(row) : (row[c.key] ?? "—")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/* ────────────────────────────────────────────────────────────────────────── */
/* Reason dialog                                                               */
/* ────────────────────────────────────────────────────────────────────────── */
export function ReasonDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  danger = false,
  requireReason = true,
  busy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean
  title: string
  description?: string
  confirmLabel?: string
  danger?: boolean
  requireReason?: boolean
  busy?: boolean
  onConfirm: (reason: string) => void
  onCancel: () => void
}) {
  const { t } = useLanguage()
  const [reason, setReason] = useState("")
  if (!open) return null
  const disabled = busy || (requireReason && !reason.trim())
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
      <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl">
        <h3 className="text-base font-semibold text-slate-900">{t(title)}</h3>
        {description && <p className="mt-1 text-sm text-slate-500">{t(description)}</p>}
        <textarea
          autoFocus
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={4}
          placeholder={t(requireReason ? "Reason (required)" : "Reason (optional)")}
          className={`${inputClass} mt-4`}
        />
        <div className="mt-4 flex justify-end gap-2">
          <Btn
            variant="outline"
            onClick={() => {
              setReason("")
              onCancel()
            }}
          >
            {t("Cancel")}
          </Btn>
          <Btn
            variant={danger ? "danger" : "primary"}
            disabled={disabled}
            onClick={() => {
              const r = reason
              setReason("")
              onConfirm(r)
            }}
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            {t(confirmLabel)}
          </Btn>
        </div>
      </div>
    </div>
  )
}

/* ────────────────────────────────────────────────────────────────────────── */
/* Charts (dependency-free SVG)                                                */
/* ────────────────────────────────────────────────────────────────────────── */
export type Series = { name: string; values: number[]; color?: string }

function niceMax(raw: number): number {
  if (raw <= 4) return 4
  if (raw <= 40) return Math.ceil(raw / 4) * 4
  const step = Math.pow(10, Math.floor(Math.log10(raw))) / 2
  return Math.ceil(raw / (step * 4)) * step * 4
}

function Legend({ series }: { series: Series[] }) {
  const { t } = useLanguage()
  if (series.length < 2) return null
  return (
    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
      {series.map((s, i) => (
        <span key={s.name} className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color || PALETTE[i % PALETTE.length] }} />
          {t(s.name)}
        </span>
      ))}
    </div>
  )
}

const W = 640
const PAD = { l: 38, r: 12, t: 12, b: 28 }

function Axes({ labels, max, height }: { labels: string[]; max: number; height: number }) {
  const { t } = useLanguage()
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max)
  const y = (v: number) => PAD.t + (1 - v / max) * (height - PAD.t - PAD.b)
  const every = Math.ceil(labels.length / 8)
  return (
    <>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="#e2e8f0" strokeDasharray={t === 0 ? "" : "3 3"} />
          <text x={PAD.l - 6} y={y(t) + 3} textAnchor="end" fontSize="10" fill="#94a3b8">
            {Math.round(t).toLocaleString()}
          </text>
        </g>
      ))}
      {labels.map((l, i) =>
        i % every === 0 ? (
          <text
            key={i}
            x={PAD.l + ((i + 0.5) / labels.length) * (W - PAD.l - PAD.r)}
            y={height - 8}
            textAnchor="middle"
            fontSize="10"
            fill="#94a3b8"
          >
            {t(l)}
          </text>
        ) : null
      )}
    </>
  )
}

export function LineChart({ labels, series, height = 240 }: { labels: string[]; series: Series[]; height?: number }) {
  const { t } = useLanguage()
  const max = niceMax(Math.max(1, ...series.flatMap((s) => s.values)))
  const x = (i: number) => PAD.l + ((i + 0.5) / Math.max(labels.length, 1)) * (W - PAD.l - PAD.r)
  const y = (v: number) => PAD.t + (1 - v / max) * (height - PAD.t - PAD.b)
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${height}`} className="w-full" role="img" aria-label={t("Line chart")}>
        <Axes labels={labels} max={max} height={height} />
        {series.map((s, si) => {
          const color = s.color || PALETTE[si % PALETTE.length]
          const pts = s.values.map((v, i) => `${x(i)},${y(v)}`).join(" ")
          return (
            <g key={s.name}>
              <polyline points={pts} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
              {s.values.map((v, i) => (
                <circle key={i} cx={x(i)} cy={y(v)} r="3.5" fill="white" stroke={color} strokeWidth="2">
                  <title>{`${s.name} · ${labels[i]}: ${v.toLocaleString()}`}</title>
                </circle>
              ))}
            </g>
          )
        })}
      </svg>
      <Legend series={series} />
    </div>
  )
}

export function BarChart({ labels, series, height = 240 }: { labels: string[]; series: Series[]; height?: number }) {
  const { t } = useLanguage()
  const max = niceMax(Math.max(1, ...series.flatMap((s) => s.values)))
  const y = (v: number) => PAD.t + (1 - v / max) * (height - PAD.t - PAD.b)
  const slot = (W - PAD.l - PAD.r) / Math.max(labels.length, 1)
  const barW = Math.min(36, (slot * 0.7) / Math.max(series.length, 1))
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${height}`} className="w-full" role="img" aria-label={t("Bar chart")}>
        <Axes labels={labels} max={max} height={height} />
        {labels.map((l, i) =>
          series.map((s, si) => {
            const v = s.values[i] || 0
            const cx = PAD.l + slot * (i + 0.5)
            const bx = cx - (barW * series.length) / 2 + si * barW
            const color = s.color || PALETTE[si % PALETTE.length]
            return (
              <rect
                key={`${i}-${si}`}
                x={bx}
                y={y(v)}
                width={Math.max(barW - 2, 1)}
                height={Math.max(height - PAD.b - y(v), 0)}
                rx="3"
                fill={color}
              >
                <title>{`${s.name} · ${l}: ${v.toLocaleString()}`}</title>
              </rect>
            )
          })
        )}
      </svg>
      <Legend series={series} />
    </div>
  )
}

export function DonutChart({ items, size = 168 }: { items: { label: string; value: number; color?: string }[]; size?: number }) {
  const { t } = useLanguage()
  const total = items.reduce((a, b) => a + b.value, 0)
  const r = 58
  const C = 2 * Math.PI * r
  let offset = 0
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
      <svg width={size} height={size} viewBox="0 0 160 160" role="img" aria-label={t("Donut chart")} className="shrink-0">
        <circle cx="80" cy="80" r={r} fill="none" stroke="#f1f5f9" strokeWidth="18" />
        {total > 0 &&
          items.map((it, i) => {
            const len = (it.value / total) * C
            const el = (
              <circle
                key={it.label}
                cx="80"
                cy="80"
                r={r}
                fill="none"
                stroke={it.color || PALETTE[i % PALETTE.length]}
                strokeWidth="18"
                strokeDasharray={`${len} ${C - len}`}
                strokeDashoffset={-offset}
                transform="rotate(-90 80 80)"
              >
                <title>{`${it.label}: ${it.value.toLocaleString()}`}</title>
              </circle>
            )
            offset += len
            return el
          })}
        <text x="80" y="78" textAnchor="middle" fontSize="22" fontWeight="700" fill="#0f172a">
          {total.toLocaleString()}
        </text>
        <text x="80" y="95" textAnchor="middle" fontSize="10" fill="#94a3b8">
          total
        </text>
      </svg>
      <ul className="w-full space-y-1.5 text-sm">
        {items.map((it, i) => (
          <li key={it.label} className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 text-slate-600">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: it.color || PALETTE[i % PALETTE.length] }} />
              {t(it.label)}
            </span>
            <span className="font-medium text-slate-900">{it.value.toLocaleString()}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function HBarList({ items, color = "#0d9488" }: { items: { label: string; value: number }[]; color?: string }) {
  const { t } = useLanguage()
  const max = Math.max(1, ...items.map((i) => i.value))
  if (!items.length) return <Empty message={t("No data yet.")} />
  return (
    <ul className="space-y-3">
      {items.map((it) => (
        <li key={it.label}>
          <div className="mb-1 flex justify-between text-xs">
            <span className="truncate pr-3 text-slate-600">{t(it.label)}</span>
            <span className="font-medium text-slate-900">{it.value.toLocaleString()}</span>
          </div>
          <div className="h-2 rounded-full bg-slate-100">
            <div className="h-2 rounded-full" style={{ width: `${(it.value / max) * 100}%`, background: color }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

/** Renders loading / error / content for a useAdminQuery result. */
export function QueryState({
  loading,
  error,
  data,
  reload,
  children,
}: {
  loading: boolean
  error: string | null
  data: any
  reload: () => void
  children: React.ReactNode
}) {
  if (loading && !data) return <Loading />
  if (error && !data) return <ErrorBox message={error} onRetry={reload} />
  if (!data) return null
  return <>{children}</>
}
