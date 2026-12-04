"use client"

import React, { useEffect, useState } from "react"
import { RefreshCw } from "lucide-react"
import { adminFetch } from "@/lib/lib/admin-api"
import { Btn, DataTable, ErrorBox, Loading, PageHeader, Panel, SearchBox, Tabs, formatDate, formatNumber, humanize } from "@/components/admin/ui"

const PAGE = 50

export default function AuditLogsPage() {
  const [action, setAction] = useState("all")
  const [q, setQ] = useState("")
  const [items, setItems] = useState<any[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  const build = (skip: number) => {
    const p = new URLSearchParams({ action, skip: String(skip), limit: String(PAGE) })
    if (q.trim()) p.set("q", q.trim())
    return `/admin/audit-logs?${p.toString()}`
  }

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    adminFetch<any>(build(0))
      .then((d) => {
        if (cancelled) return
        setItems(d.items)
        setTotal(d.total)
        setError(null)
      })
      .catch((e) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [action, q, tick])

  async function loadMore() {
    try {
      const d = await adminFetch<any>(build(items.length))
      setItems((prev) => [...prev, ...d.items])
      setTotal(d.total)
    } catch (e: any) {
      setError(e.message)
    }
  }

  return (
    <>
      <PageHeader
        title="Audit Logs"
        description="Append-only record of administrative operations. Entries cannot be edited or deleted from the portal."
        actions={
          <Btn variant="outline" onClick={() => setTick((t) => t + 1)}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Btn>
        }
      />

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs
          value={action}
          onChange={setAction}
          tabs={[
            { value: "all", label: "All" },
            { value: "application", label: "Applications" },
            { value: "pharmacy", label: "Pharmacies" },
            { value: "user", label: "Users" },
            { value: "admin", label: "Admin & security" },
          ]}
        />
        <SearchBox value={q} onChange={setQ} placeholder="Search actor, target, reason…" />
      </div>

      {error && <ErrorBox message={error} onRetry={() => setTick((t) => t + 1)} />}

      <Panel padded={false}>
        {loading && items.length === 0 ? (
          <Loading />
        ) : (
          <>
            <DataTable
              rows={items}
              empty="No audit events match this filter."
              columns={[
                { key: "created_at", header: "Time", render: (r: any) => <span className="whitespace-nowrap">{formatDate(r.created_at, true)}</span> },
                { key: "actor_email", header: "Admin", render: (r: any) => r.actor_email || "system" },
                { key: "action", header: "Action", render: (r: any) => <span className="font-medium text-slate-900">{humanize(r.action)}</span> },
                { key: "target_label", header: "Affected", render: (r: any) => r.target_label || r.target_id || "—" },
                {
                  key: "change",
                  header: "Change",
                  render: (r: any) => (r.previous || r.new ? `${r.previous || "—"} → ${r.new || "—"}` : "—"),
                },
                { key: "reason", header: "Reason / note", className: "max-w-xs", render: (r: any) => r.reason || "—" },
              ]}
            />
            <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-sm text-slate-500">
              <span>
                Showing {formatNumber(items.length)} of {formatNumber(total)} events
              </span>
              {items.length < total && (
                <Btn size="sm" variant="outline" onClick={loadMore}>
                  Load more
                </Btn>
              )}
            </div>
          </>
        )}
      </Panel>
    </>
  )
}
