"use client"

import React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Activity, Building2, ClipboardCheck, RefreshCw, ShieldCheck, Stethoscope, Users, UserRound, FileBarChart } from "lucide-react"
import { useAdminQuery } from "@/lib/lib/admin-api"
import {
  Btn,
  DataTable,
  DonutChart,
  Empty,
  LineChart,
  PageHeader,
  Panel,
  QueryState,
  StatCard,
  StatusBadge,
  formatDate,
  formatNumber,
  humanize,
} from "@/components/admin/ui"
import { useLanguage } from "@/lib/i18n"

export default function AdminOverviewPage() {
  const { t } = useLanguage()
  const router = useRouter()
  const { data, error, loading, reload } = useAdminQuery<any>("/admin/overview")

  return (
    <>
      <PageHeader
        title="Dashboard Overview"
        description="Platform performance and administrative activity"
        actions={
          <Btn variant="outline" onClick={reload}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Btn>
        }
      />

      <QueryState loading={loading} error={error} data={data} reload={reload}>
        {data && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                label="Total Pharmacies"
                value={formatNumber(data.stats.total_pharmacies)}
                hint={`${formatNumber(data.stats.approved_pharmacies)} active`}
                icon={<Building2 className="h-5 w-5" />}
                href="/admin/pharmacies"
              />
              <StatCard
                label="Pending Applications"
                value={formatNumber(data.stats.pending_applications)}
                hint="Awaiting review"
                tone="amber"
                icon={<ClipboardCheck className="h-5 w-5" />}
                href="/admin/approvals"
              />
              <StatCard
                label="Patient Accounts"
                value={formatNumber(data.stats.patients)}
                tone="blue"
                icon={<Users className="h-5 w-5" />}
                href="/admin/users"
              />
              <StatCard
                label="Physicians"
                value={formatNumber(data.stats.physicians)}
                tone="violet"
                icon={<Stethoscope className="h-5 w-5" />}
                href="/admin/physicians"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard label="Pharmacist Accounts" value={formatNumber(data.stats.pharmacists)} tone="teal" icon={<UserRound className="h-5 w-5" />} />
              <StatCard
                label="Rejected Applications"
                value={formatNumber(data.stats.rejected_applications)}
                tone="rose"
                icon={<ClipboardCheck className="h-5 w-5" />}
              />
              <StatCard label="Total Screenings" value={formatNumber(data.stats.total_screenings)} tone="slate" icon={<FileBarChart className="h-5 w-5" />} href="/admin/analytics" />
              <StatCard label="Administrators" value={formatNumber(data.stats.administrators)} tone="slate" icon={<ShieldCheck className="h-5 w-5" />} href="/admin/administrators" />
            </div>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
              <Panel
                className="xl:col-span-2"
                title="Platform Activity"
                description="New accounts and AI screenings over the last six months"
                actions={
                  <Link href="/admin/analytics" className="text-xs font-medium text-teal-700 hover:underline">
                    {t("Full analytics")} →
                  </Link>
                }
              >
                <LineChart
                  labels={data.monthly.labels}
                  series={[
                    { name: "Registrations", values: data.monthly.registrations },
                    { name: "Screenings", values: data.monthly.screenings },
                  ]}
                />
              </Panel>

              <Panel title="Accounts by Role" description="Distribution of platform accounts">
                <DonutChart items={data.roles} />
              </Panel>
            </div>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              <Panel
                title="Pending Approvals"
                description="Applications that need your attention"
                padded={false}
                actions={
                  <Link href="/admin/approvals" className="text-xs font-medium text-teal-700 hover:underline">
                    {t("View all")} →
                  </Link>
                }
              >
                <DataTable
                  rows={data.pending}
                  empty="No applications are waiting for review."
                  onRowClick={(r: any) => router.push(`/admin/approvals/${r.id}`)}
                  columns={[
                    { key: "pharmacy_name", header: "Pharmacy" },
                    { key: "pharmacist_name", header: "Pharmacist" },
                    { key: "status", header: "Status", render: (r: any) => <StatusBadge status={r.status} /> },
                    { key: "submitted_at", header: "Submitted", render: (r: any) => formatDate(r.submitted_at) },
                  ]}
                />
              </Panel>

              <Panel
                title="Recent Administrative Activity"
                description="Latest events from the audit log"
                actions={
                  <Link href="/admin/audit-logs" className="text-xs font-medium text-teal-700 hover:underline">
                    {t("Audit log")} →
                  </Link>
                }
              >
                {data.recent_activity.length === 0 ? (
                  <Empty message="No administrative activity recorded yet." />
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {data.recent_activity.map((e: any) => (
                      <li key={e.id} className="flex items-start gap-3 py-3">
                        <span className="mt-0.5 rounded-lg bg-slate-100 p-1.5 text-slate-600">
                          <Activity className="h-3.5 w-3.5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm text-slate-800">
                            <span className="font-medium">{humanize(e.action)}</span>
                            {e.target_label ? <span className="text-slate-500"> · {e.target_label}</span> : null}
                          </p>
                          <p className="text-xs text-slate-400">
                            {e.actor_email || t("System")} · {formatDate(e.created_at, true)}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            </div>
          </div>
        )}
      </QueryState>
    </>
  )
}
