"use client";

import { useMemo, useState } from "react";
import { Activity, CalendarDays, ChevronLeft, ChevronRight, ClipboardList } from "lucide-react";
import { useDashboardData } from "@/components/patient-dashboard/dashboard-data-provider";
import { formatCategory, formatDate, safeTimestamp } from "@/lib/patient-dashboard/health";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import AssessmentDetailsDialog from "@/components/patient-dashboard/assessments/AssessmentDetailsDialog";
import type { Assessment } from "@/lib/patient-dashboard/api";

export default function ActivityPage() {
  const { records, loading } = useDashboardData();
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [opened, setOpened] = useState<Assessment | null>(null);

  const monthRecords = useMemo(() => records.filter((record) => {
    const timestamp = safeTimestamp(record.date);
    if (!timestamp) return false;
    const date = new Date(timestamp);
    return date.getFullYear() === month.getFullYear() && date.getMonth() === month.getMonth();
  }), [records, month]);

  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const firstWeekday = new Date(month.getFullYear(), month.getMonth(), 1).getDay();
  const selectedRecords = selectedDay === null
    ? monthRecords
    : monthRecords.filter((record) => new Date(record.date).getDate() === selectedDay);

  const monthlyCounts = useMemo(() => Array.from({ length: 6 }, (_, index) => {
    const date = new Date(month.getFullYear(), month.getMonth() - 5 + index, 1);
    const count = records.filter((record) => {
      const timestamp = safeTimestamp(record.date);
      if (!timestamp) return false;
      const recordDate = new Date(timestamp);
      return recordDate.getFullYear() === date.getFullYear() && recordDate.getMonth() === date.getMonth();
    }).length;
    return { date, count };
  }), [records, month]);
  const maxCount = Math.max(1, ...monthlyCounts.map((item) => item.count));

  function shiftMonth(amount: number) {
    setMonth((current) => new Date(current.getFullYear(), current.getMonth() + amount, 1));
    setSelectedDay(null);
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700">Your timeline</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#082C52]">Record activity</h1>
        <p className="mt-2 text-sm text-slate-500">A chronological view of your saved screening activity.</p>
      </div>

      {loading && !records.length ? (
        <div className="grid gap-5 xl:grid-cols-2"><Skeleton className="h-[520px] rounded-2xl" /><Skeleton className="h-[360px] rounded-2xl" /></div>
      ) : <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(320px,0.85fr)]">
        <Card className="rounded-2xl border-slate-200 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3">
            <div>
              <CardTitle className="text-lg text-[#082C52]">Record calendar</CardTitle>
              <CardDescription>Choose a date to filter saved assessments.</CardDescription>
            </div>
            <div className="flex items-center gap-1">
              <Button variant="outline" size="icon" className="size-8" aria-label="Previous month" onClick={() => shiftMonth(-1)}><ChevronLeft /></Button>
              <Button variant="outline" size="icon" className="size-8" aria-label="Next month" onClick={() => shiftMonth(1)}><ChevronRight /></Button>
            </div>
          </CardHeader>
          <CardContent>
            <p className="mb-4 text-sm font-semibold text-[#082C52]">{month.toLocaleDateString("en", { month: "long", year: "numeric" })}</p>
            <div className="grid grid-cols-7 gap-1 text-center">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => <span key={day} className="pb-2 text-[11px] font-medium text-slate-400">{day}</span>)}
              {Array.from({ length: firstWeekday }).map((_, index) => <span key={`blank-${index}`} />)}
              {Array.from({ length: daysInMonth }, (_, index) => {
                const day = index + 1;
                const hasRecords = monthRecords.some((record) => new Date(record.date).getDate() === day);
                const active = selectedDay === day;
                return (
                  <button
                    type="button"
                    key={day}
                    aria-pressed={active}
                    aria-label={`${month.toLocaleDateString("en", { month: "long", year: "numeric" })} ${day}${hasRecords ? ", has saved assessments" : ""}`}
                    onClick={() => setSelectedDay(active ? null : day)}
                    className={`relative grid aspect-square place-items-center rounded-lg text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${active ? "bg-emerald-700 font-semibold text-white" : hasRecords ? "bg-emerald-50 font-semibold text-emerald-800 hover:bg-emerald-100" : "text-slate-600 hover:bg-slate-100"}`}
                  >
                    {day}
                    {hasRecords && !active && <span className="absolute bottom-1 size-1 rounded-full bg-emerald-600" />}
                  </button>
                );
              })}
            </div>
            <div className="mt-5 border-t border-slate-100 pt-4">
              <div className="mb-3 flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-[#082C52]">{selectedDay === null ? "This month" : `Records on ${selectedDay}`}</h3>
                <Badge variant="secondary">{selectedRecords.length} records</Badge>
              </div>
              {selectedRecords.length ? (
                <div className="divide-y divide-slate-100">
                  {selectedRecords.map((record) => (
                    <button key={record.id} type="button" onClick={() => setOpened(record)} className="flex w-full items-center gap-3 py-3 text-left hover:bg-slate-50">
                      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-600"><ClipboardList className="size-4" /></span>
                      <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-[#082C52]">{record.condition}</span><span className="mt-0.5 block text-xs text-slate-500">{formatCategory(record.type)} · {formatDate(record.date)}</span></span>
                      <ChevronRight className="size-4 text-slate-400" />
                    </button>
                  ))}
                </div>
              ) : (
                <p className="rounded-lg bg-slate-50 px-3 py-5 text-center text-xs text-slate-500">No saved assessments for this date range.</p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-slate-200 shadow-sm">
          <CardHeader>
            <CardTitle className="text-lg text-[#082C52]">Assessment activity</CardTitle>
            <CardDescription>Saved assessment count by month. This is activity, not a health trend.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex h-52 items-end gap-3 border-b border-slate-200 pb-2">
              {monthlyCounts.map((item) => (
                <button type="button" key={`${item.date.getFullYear()}-${item.date.getMonth()}`} onClick={() => { setMonth(new Date(item.date.getFullYear(), item.date.getMonth(), 1)); setSelectedDay(null); }} className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2 rounded-t-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">
                  <span className="text-xs font-semibold tabular-nums text-slate-600">{item.count}</span>
                  <span className="flex h-36 w-full items-end overflow-hidden rounded-t-md bg-slate-100"><span className="w-full rounded-t-md bg-emerald-600 transition group-hover:bg-emerald-700" style={{ height: `${item.count ? Math.max(6, item.count / maxCount * 100) : 0}%` }} /></span>
                  <span className="text-[11px] text-slate-500">{item.date.toLocaleDateString("en", { month: "short" })}</span>
                </button>
              ))}
            </div>
            <div className="mt-4 flex items-center gap-2 text-xs text-slate-500"><Activity className="size-4 text-emerald-700" /> {records.length} saved assessments in your history</div>
          </CardContent>
        </Card>
      </div>}
      <AssessmentDetailsDialog record={opened} onOpenChange={(open) => { if (!open) setOpened(null); }} />
    </div>
  );
}
