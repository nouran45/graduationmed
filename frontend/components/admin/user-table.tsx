"use client"

import React, { useEffect, useState } from "react"
import { RefreshCw } from "lucide-react"
import { postJson, useAdminQuery } from "@/lib/lib/admin-api"
import {
  Btn,
  DataTable,
  PageHeader,
  Panel,
  QueryState,
  ReasonDialog,
  SearchBox,
  StatCard,
  StatusBadge,
  Tabs,
  formatDate,
  formatNumber,
  humanize,
  useNotify,
} from "@/components/admin/ui"
import { useLanguage } from "@/lib/i18n"

/**
 * Operational account management. Medical records are never returned by the
 * backend for this view: administrators manage account status only.
 */
export function UserTable({
  title,
  description,
  fixedRole,
}: {
  title: string
  description: string
  fixedRole?: string
}) {
  const { t } = useLanguage()
  const notify = useNotify()
  const [role, setRole] = useState(fixedRole || "all")
  const [status, setStatus] = useState("all")
  const [q, setQ] = useState("")
  const [page, setPage] = useState(1)
  const [target, setTarget] = useState<any>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => setPage(1), [role, status, q])

  const params = new URLSearchParams({ role, status, page: String(page), limit: "25" })
  if (q.trim()) params.set("q", q.trim())
  const { data, error, loading, reload } = useAdminQuery<any>(`/admin/users?${params.toString()}`)

  async function change(user: any, action: "suspend" | "reactivate", reason?: string) {
    setBusy(true)
    try {
      await postJson(`/admin/users/${user.id}/status`, { action, reason })
      notify.ok(action === "suspend" ? "Account suspended" : "Account reactivated", user.email)
      setTarget(null)
      reload()
    } catch (e: any) {
      notify.fail(e.message)
    } finally {
      setBusy(false)
    }
  }

  const c = data?.counts || {}

  return (
    <>
      <PageHeader
        title={title}
        description={description}
        actions={
          <Btn variant="outline" onClick={reload}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Btn>
        }
      />

      {!fixedRole && (
        <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatCard label="Patients" value={formatNumber(c.patient)} tone="blue" />
          <StatCard label="Pharmacists" value={formatNumber(c.pharmacist)} tone="teal" />
          <StatCard label="Physicians" value={formatNumber(c.physician)} tone="violet" />
        </div>
      )}

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-3">
          {!fixedRole && (
            <Tabs
              value={role}
              onChange={setRole}
              tabs={[
                { value: "all", label: "All" },
                { value: "patient", label: "Patients" },
                { value: "pharmacist", label: "Pharmacists" },
                { value: "physician", label: "Physicians" },
              ]}
            />
          )}
          <Tabs
            value={status}
            onChange={setStatus}
            tabs={[
              { value: "all", label: "Any status" },
              { value: "active", label: "Active" },
              { value: "pending", label: "Pending" },
              { value: "suspended", label: "Suspended" },
              { value: "rejected", label: "Rejected" },
            ]}
          />
        </div>
        <SearchBox value={q} onChange={setQ} placeholder="Search name or email…" />
      </div>

      <p className="mb-3 text-xs text-slate-500">
        {t("Privacy: this view shows account information only. Patients' medical records are not accessible from the admin portal.")}
      </p>

      <Panel padded={false}>
        <QueryState loading={loading} error={error} data={data} reload={reload}>
          <DataTable
            rows={data?.items || []}
            empty="No accounts match these filters."
            columns={[
              { key: "name", header: "Name", render: (r: any) => <span className="font-medium text-slate-900">{r.name}</span> },
              { key: "email", header: "Email" },
              ...(fixedRole ? [] : [{ key: "role", header: "Role", render: (r: any) => humanize(r.role) }]),
              { key: "status", header: "Status", render: (r: any) => <StatusBadge status={r.status} /> },
              { key: "screening_count", header: "Screenings", render: (r: any) => formatNumber(r.screening_count) },
              { key: "created_at", header: "Joined", render: (r: any) => formatDate(r.created_at) },
              {
                key: "actions",
                header: "",
                className: "text-right",
                render: (r: any) =>
                  r.status === "suspended" ? (
                    <Btn size="sm" variant="outline" disabled={busy} onClick={() => change(r, "reactivate")}>
                      Reactivate
                    </Btn>
                  ) : (
                    <Btn size="sm" variant="outline" disabled={busy} onClick={() => setTarget(r)}>
                      Suspend
                    </Btn>
                  ),
              },
            ]}
          />
          {data && data.pages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-sm text-slate-500">
              <span>
                {t("Page {page} of {pages} · {count} accounts", { page: data.page, pages: data.pages, count: formatNumber(data.total) })}
              </span>
              <div className="flex gap-2">
                <Btn size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                  Previous
                </Btn>
                <Btn size="sm" variant="outline" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>
                  Next
                </Btn>
              </div>
            </div>
          )}
        </QueryState>
      </Panel>

      <ReasonDialog
        open={!!target}
        danger
        busy={busy}
        title={`Suspend ${target?.email || "account"}`}
        description="The user will not be able to sign in until the account is reactivated."
        confirmLabel="Suspend"
        onCancel={() => setTarget(null)}
        onConfirm={(reason) => change(target, "suspend", reason)}
      />
    </>
  )
}
