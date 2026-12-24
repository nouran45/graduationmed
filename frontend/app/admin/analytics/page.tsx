"use client"

import React from "react"
import { RefreshCw } from "lucide-react"
import { useAdminQuery } from "@/lib/lib/admin-api"
import { BarChart, Btn, DonutChart, HBarList, LineChart, PageHeader, Panel, QueryState } from "@/components/admin/ui"
import { useLanguage } from "@/lib/i18n"

export default function AnalyticsPage() {
  const { t } = useLanguage()
  const { data, error, loading, reload } = useAdminQuery<any>("/admin/analytics")

  return (
    <>
      <PageHeader
        title="Platform Analytics"
        description="Growth, screening activity and application pipeline."
        actions={
          <Btn variant="outline" onClick={reload}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Btn>
        }
      />

      <QueryState loading={loading} error={error} data={data} reload={reload}>
        {data && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              <Panel title="Registrations vs. screenings" description="Last six months">
                <LineChart
                  labels={data.labels}
                  series={[
                    { name: t("Registrations"), values: data.registrations },
                    { name: t("Screenings"), values: data.screenings },
                  ]}
                />
              </Panel>

              <Panel title="Screenings by module" description="Monthly volume per AI module">
                {data.screenings_by_type.length === 0 ? (
                  <HBarList items={[]} />
                ) : (
                  <LineChart labels={data.labels} series={data.screenings_by_type} />
                )}
              </Panel>
            </div>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
              <Panel title="Daily screenings" description="Last 14 days" className="xl:col-span-2">
                <BarChart labels={data.daily.labels} series={[{ name: t("Screenings"), values: data.daily.values, color: "#0d9488" }]} />
              </Panel>

              <Panel title="Screening mix" description="All time">
                <DonutChart items={data.type_totals} />
              </Panel>
            </div>

            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              <Panel title="Most common results" description="Top predicted conditions across all screenings">
                <HBarList items={data.top_diagnoses} color="#2563eb" />
              </Panel>
              <Panel title="Pharmacy application funnel" description="Applications by review status">
                <HBarList items={data.application_funnel} color="#f59e0b" />
              </Panel>
            </div>
          </div>
        )}
      </QueryState>
    </>
  )
}
