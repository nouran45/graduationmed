"use client"

import React, { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Loader2, LogOut } from "lucide-react"
import { clearSession, postJson, useAdminQuery } from "@/lib/lib/admin-api"
import {
  Btn,
  Empty,
  Field,
  KeyValue,
  PageHeader,
  Panel,
  QueryState,
  StatusBadge,
  formatDate,
  humanize,
  inputClass,
  useNotify,
} from "@/components/admin/ui"

export default function SettingsPage() {
  const router = useRouter()
  const notify = useNotify()
  const me = useAdminQuery<any>("/admin/me")
  const logins = useAdminQuery<any>("/admin/login-history")

  const [pw, setPw] = useState({ current: "", next: "", confirm: "" })
  const [pwBusy, setPwBusy] = useState(false)
  const [prefs, setPrefs] = useState({ notify_new_applications: true, notify_sync_failures: true })
  const [prefBusy, setPrefBusy] = useState(false)

  useEffect(() => {
    if (me.data?.preferences) setPrefs(me.data.preferences)
  }, [me.data])

  async function changePassword(e: React.FormEvent) {
    e.preventDefault()
    if (pw.next !== pw.confirm) {
      notify.fail("The new passwords do not match.")
      return
    }
    setPwBusy(true)
    try {
      await postJson("/admin/change-password", { current_password: pw.current, new_password: pw.next })
      notify.ok("Password changed", "Use your new password next time you sign in.")
      setPw({ current: "", next: "", confirm: "" })
      logins.reload()
    } catch (err: any) {
      notify.fail(err.message)
    } finally {
      setPwBusy(false)
    }
  }

  async function savePrefs(next: typeof prefs) {
    setPrefs(next)
    setPrefBusy(true)
    try {
      await postJson("/admin/preferences", next)
      notify.ok("Preferences saved")
    } catch (err: any) {
      notify.fail(err.message)
    } finally {
      setPrefBusy(false)
    }
  }

  const u = me.data

  return (
    <>
      <PageHeader title="Settings" description="Your administrator profile, password and security." />

      <QueryState loading={me.loading} error={me.error} data={me.data} reload={me.reload}>
        {u && (
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <Panel title="Admin profile">
              <KeyValue
                items={[
                  { label: "Name", value: u.name },
                  { label: "Email", value: u.email },
                  { label: "Role", value: humanize(u.role) },
                  { label: "Status", value: <StatusBadge status={u.status} /> },
                  { label: "Account created", value: formatDate(u.created_at) },
                ]}
              />
            </Panel>

            <Panel title="Change password" description="12–72 characters.">
              <form onSubmit={changePassword} className="space-y-3">
                <Field label="Current password">
                  <input type="password" required autoComplete="current-password" className={inputClass} value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} />
                </Field>
                <Field label="New password">
                  <input type="password" required minLength={12} autoComplete="new-password" className={inputClass} value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
                </Field>
                <Field label="Confirm new password">
                  <input type="password" required minLength={12} autoComplete="new-password" className={inputClass} value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} />
                </Field>
                <Btn type="submit" disabled={pwBusy}>
                  {pwBusy && <Loader2 className="h-4 w-4 animate-spin" />} Update password
                </Btn>
              </form>
            </Panel>

            <Panel title="Notification preferences" description="Stored with your administrator account.">
              <div className="space-y-4 text-sm">
                {[
                  { key: "notify_new_applications", label: "New pharmacy applications" },
                  { key: "notify_sync_failures", label: "PharmaSync synchronization failures" },
                ].map((p) => (
                  <label key={p.key} className="flex items-center justify-between gap-4">
                    <span className="text-slate-700">{p.label}</span>
                    <input
                      type="checkbox"
                      className="h-4 w-4"
                      disabled={prefBusy}
                      checked={(prefs as any)[p.key]}
                      onChange={(e) => savePrefs({ ...prefs, [p.key]: e.target.checked })}
                    />
                  </label>
                ))}
              </div>
            </Panel>

            <Panel title="Session & security">
              <div className="space-y-3 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Two-factor authentication</span>
                  <StatusBadge status="not_configured" label="Not available yet" />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600">Session lifetime</span>
                  <span className="text-slate-800">2 hours</span>
                </div>
                <Btn
                  variant="outline"
                  onClick={() => {
                    clearSession()
                    router.replace("/login")
                  }}
                >
                  <LogOut className="h-4 w-4" /> Sign out of this device
                </Btn>
              </div>
            </Panel>

            <Panel title="Recent sign-ins" className="xl:col-span-2" padded={false}>
              {logins.data?.items?.length ? (
                <ul className="divide-y divide-slate-100">
                  {logins.data.items.map((l: any) => (
                    <li key={l.id} className="px-5 py-3 text-sm text-slate-700">
                      {formatDate(l.created_at, true)}
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty message="No sign-ins recorded yet." />
              )}
            </Panel>
          </div>
        )}
      </QueryState>
    </>
  )
}
