"use client";

import { useEffect, useMemo, useState } from "react";
import { Activity, Search, SlidersHorizontal } from "lucide-react";
import { useDashboardData } from "@/components/patient-dashboard/dashboard-data-provider";
import { formatCategory, riskLabel } from "@/lib/patient-dashboard/health";
import type { Assessment } from "@/lib/patient-dashboard/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import AssessmentDetailsDialog from "./AssessmentDetailsDialog";
import { formatPatientDate } from "@/components/patient-dashboard/formatting";
import { useLanguage } from "@/lib/i18n";

function riskVariant(record: Assessment) {
  const risk = riskLabel(record);
  if (!risk) return "secondary" as const;
  return risk === "high" || risk === "very high" || risk === "moderate" ? "destructive" as const : "default" as const;
}

export default function AssessmentsPage() {
  const { records, loading, error, refresh } = useDashboardData();
  const { language, locale, t } = useLanguage();
  const [query, setQuery] = useState("");
  const [type, setType] = useState("all");
  const [opened, setOpened] = useState<Assessment | null>(null);

  useEffect(() => {
    if (!records.length || !window.location.hash) return;
    const id = decodeURIComponent(window.location.hash.slice(1));
    const match = records.find((record) => record.id === id);
    if (match) setOpened(match);
  }, [records]);

  const types = useMemo(() => [...new Set(records.map((record) => record.type))].sort(), [records]);
  const visible = useMemo(() => records.filter((record) => {
    const matchesType = type === "all" || record.type === type;
    const text = `${record.condition} ${formatCategory(record.type)} ${t(formatCategory(record.type))} ${record.date}`.toLowerCase();
    return matchesType && text.includes(query.trim().toLowerCase());
  }), [records, query, type, t]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700">{t("Your health history")}</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#082C52]">{t("Assessment history")}</h1>
          <p className="mt-2 text-sm text-slate-500">{t("Review the screening results saved to your account.")}</p>
        </div>
        <Badge variant="secondary" className="w-fit">{records.length === 1 ? t("1 saved assessment") : t("{count} saved assessments", { count: records.length })}</Badge>
      </div>

      <Card className="rounded-2xl border-slate-200 shadow-sm">
        <CardHeader className="pb-4">
          <CardTitle className="text-lg text-[#082C52]">{t("All assessments")}</CardTitle>
          <CardDescription>{t("Search by assessment name, category or date.")}</CardDescription>
          <div className="flex flex-col gap-2 pt-2 sm:flex-row">
            <div className="relative min-w-0 flex-1">
              <Search className={`pointer-events-none absolute top-1/2 size-4 -translate-y-1/2 text-slate-400 ${language === "ar" ? "right-3" : "left-3"}`} />
              <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("Search your assessments…")} aria-label={t("Search assessments")} className={`h-10 rounded-xl ${language === "ar" ? "pr-9 pl-3 text-right" : "pl-9"}`} />
            </div>
            <div className="relative sm:w-64">
              <SlidersHorizontal className={`pointer-events-none absolute top-1/2 size-4 -translate-y-1/2 text-slate-400 ${language === "ar" ? "right-3" : "left-3"}`} />
              <select dir={language === "ar" ? "rtl" : "ltr"} value={type} onChange={(event) => setType(event.target.value)} aria-label={t("Filter by assessment type")} className={`h-10 w-full appearance-none rounded-xl border border-input bg-background text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring ${language === "ar" ? "pr-9 pl-3 text-right" : "pl-9 pr-3"}`}>
                <option value="all">{t("All categories")}</option>
                {types.map((item) => <option value={item} key={item}>{t(formatCategory(item))}</option>)}
              </select>
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-0">
          {loading && !records.length ? (
            <div className="flex flex-col gap-3">{[1, 2, 3].map((item) => <Skeleton key={item} className="h-20 w-full rounded-xl" />)}</div>
          ) : error && !records.length ? (
            <div className="rounded-xl border border-destructive/20 bg-destructive/5 p-5 text-sm text-destructive" role="alert">
              <p>{t(error)}</p><Button size="sm" variant="outline" className="mt-3" onClick={refresh}>{t("Try again")}</Button>
            </div>
          ) : visible.length ? (
            <div className="divide-y divide-slate-100">
              {visible.map((record) => {
                const risk = riskLabel(record);
                return (
                  <button type="button" key={record.id} onClick={() => setOpened(record)} className={`flex w-full items-center gap-3 py-4 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600 ${language === "ar" ? "text-right" : "text-left"}`}>
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-600"><Activity className="size-5" /></span>
                    <span className="min-w-0 flex-1">
                      <span dir="auto" className={`block text-sm font-semibold text-[#082C52] ${language === "ar" ? "break-words" : "truncate"}`}>{record.condition ? t(record.condition) : t("Saved assessment")}</span>
                      <span className="mt-1 block text-xs text-slate-500">{record.prediction?.assessment_type === "experimental-ai" || record.prediction?.method === "transfer_nami" ? t("Experimental AI screening") : t(formatCategory(record.type))} · {formatPatientDate(record.date, locale, t("Date not recorded"))}</span>
                    </span>
                    <span className="hidden sm:inline-flex">{risk ? <Badge variant={riskVariant(record)}>{t(`${risk[0].toUpperCase()}${risk.slice(1)} risk`)}</Badge> : <Badge variant="secondary">{t("Saved result")}</Badge>}</span>
                    <span className="text-xs font-semibold text-emerald-700">{t("View")}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-200 px-5 py-12 text-center">
              <Activity className="mx-auto size-8 text-slate-400" />
              <h3 className="mt-3 text-sm font-semibold text-[#082C52]">{records.length ? t("No matching assessments") : t("No assessments saved yet")}</h3>
              <p className="mt-1 text-sm text-slate-500">{records.length ? t("Try a different search or category filter.") : t("When you complete a screening, its saved result will appear here.")}</p>
            </div>
          )}
        </CardContent>
      </Card>
      <AssessmentDetailsDialog record={opened} onOpenChange={(open) => { if (!open) setOpened(null); }} />
    </div>
  );
}
