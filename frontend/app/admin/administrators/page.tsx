"use client"

import React, { useState } from "react"
import { Loader2, RefreshCw } from "lucide-react"
import { postJson, useAdminQuery } from "@/lib/lib/admin-api"
import {
  Btn,
  DataTable,
  Field,
  PageHeader,
  Panel,
  QueryState,
  ReasonDialog,
  StatusBadge,
  formatDate,
  humanize,
  inputClass,
  useNotify,
} from "@/components/admin/ui"

const EMPTY = { firstName: "", lastName: "", email: "", password: "" }

export default function AdministratorsPage() {
  const notify = useNotify()
  const { data, error, loading, reload } = useAdminQuery<any>("/admin/administrators")
  const [form, setForm] = useState(EMPTY)
  const [busy, setBusy] = useState(false)
  const [target, setTarget] = useState<any>(null)
  const canManage = !!data?.can_manage

  async function create(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      await postJson("/admin/administrators", form)
      notify.ok("Administrator created", form.email)
      setForm(EMPTY)
      reload()
    } catch (err: any) {
      notify.fail(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function change(user: any, action: "suspend" | "reactivate", reason?: string) {
    setBusy(true)
    try {
      await postJson(`/admin/administrators/${user.id}/status`, { action, reason })
      notify.ok(action === "suspend" ? "Administrator suspended" : "Administrator reactivated", user.email)
      setTarget(null)
      reload()
    } catch (err: any) {
      notify.fail(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader
        title="Admin Management"
        description="Administrator accounts and their access level. Only a Super Admin can add or suspend administrators."
        actions={
          <Btn variant="outline" onClick={reload}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Btn>
        }
      />

      <QueryState loading={loading} error={error} data={data} reload={reload}>
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
          <Panel title="Administrators" className="xl:col-span-2" padded={false}>
            <DataTable
              rows={data?.items || []}
              columns={[
                { key: "name", header: "Name", render: (r: any) => <span className="font-medium text-slate-900">{r.name}</span> },
                { key: "email", header: "Email" },
                { key: "role", header: "Role", render: (r: any) => humanize(r.role) },
                { key: "status", header: "Status", render: (r: any) => <StatusBadge status={r.status} /> },
                { key: "created_at", header: "Created", render: (r: any) => formatDate(r.created_at) },
                {
                  key: "actions",
                  header: "",
                  className: "text-right",
                  render: (r: any) =>
                    !canManage || r.role === "super_admin" ? null : r.status === "suspended" ? (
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
          </Panel>

          <Panel title="Add administrator" description="Creates an account with the Administrator role.">
            {canManage ? (
              <form onSubmit={create} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <Field label="First name">
                    <input required className={inputClass} value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} />
                  </Field>
                  <Field label="Last name">
                    <input className={inputClass} value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} />
                  </Field>
                </div>
                <Field label="Email">
                  <input required type="email" className={inputClass} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                </Field>
                <Field label="Temporary password" hint="12–72 characters. Share it securely and ask them to change it.">
                  <input
                    required
                    type="password"
                    minLength={12}
                    autoComplete="new-password"
                    className={inputClass}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                  />
                </Field>
                <Btn type="submit" className="w-full" disabled={busy}>
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />} Create administrator
                </Btn>
              </form>
            ) : (
              <p className="text-sm text-slate-500">You have read-only access. Ask a Super Admin to manage administrators.</p>
            )}
          </Panel>
        </div>
      </QueryState>

      <ReasonDialog
        open={!!target}
        danger
        busy={busy}
        title={`Suspend ${target?.email || "administrator"}`}
        description="They will lose access to the admin portal immediately."
        confirmLabel="Suspend"
        onCancel={() => setTarget(null)}
        onConfirm={(reason) => change(target, "suspend", reason)}
      />
    </>
  )
}
