"use client";

import type { Assessment } from "@/lib/patient-dashboard/api";
import { formatCategory, formatDate, riskLabel } from "@/lib/patient-dashboard/health";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

function prettyValue(value: unknown) {
  if (value === null || value === undefined || value === "") return "Not recorded";
  if (typeof value === "object") return JSON.stringify(value, null, 2);
  return String(value);
}

export default function AssessmentDetailsDialog({
  record,
  onOpenChange,
}: {
  record: Assessment | null;
  onOpenChange: (open: boolean) => void;
}) {
  const risk = record ? riskLabel(record) : null;

  return (
    <Dialog open={Boolean(record)} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] overflow-y-auto rounded-2xl sm:max-w-2xl">
        {record && (
          <>
            <DialogHeader>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary">{formatCategory(record.type)}</Badge>
                {risk && <Badge variant={risk === "high" || risk === "very high" || risk === "moderate" ? "destructive" : "default"}>{risk} risk</Badge>}
              </div>
              <DialogTitle className="pt-1 text-xl text-[#082C52]">{record.condition || "Saved assessment"}</DialogTitle>
              <DialogDescription>Recorded on {formatDate(record.date)}. AI-assisted screening results are not confirmed medical diagnoses.</DialogDescription>
            </DialogHeader>

            {record.type === "diabetes" && Array.isArray(record.prediction?.measurements) && (
              <section className="rounded-xl border border-slate-200 p-4">
                <h3 className="text-sm font-semibold text-[#082C52]">Confirmed laboratory measurements</h3>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {record.prediction.measurements.map((measurement: any, index: number) => (
                    <div key={`${measurement.test ?? "measurement"}-${index}`} className="rounded-lg bg-slate-50 p-3">
                      <p className="text-xs font-medium text-slate-500">{measurement.test === "a1c" ? "HbA1c" : measurement.test === "plasma_glucose" ? "Plasma glucose" : String(measurement.test ?? "Measurement")}</p>
                      <p className="mt-1 text-lg font-semibold text-[#082C52]">{measurement.value} <span className="text-xs font-medium text-slate-500">{measurement.unit}</span></p>
                      {measurement.date && <p className="mt-1 text-xs text-slate-500">Test date: {formatDate(String(measurement.date))}</p>}
                      {measurement.reference_range && <p className="mt-1 text-xs text-slate-500">Reported reference: {measurement.reference_range}</p>}
                      {measurement.interpretation && <p className="mt-1 text-xs text-slate-600">{measurement.interpretation}</p>}
                      {measurement.attention && <p className="mt-1 text-xs font-medium text-amber-700">{measurement.attention}</p>}
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section>
              <h3 className="text-sm font-semibold text-[#082C52]">Information submitted</h3>
              {record.inputs && Object.keys(record.inputs).length ? (
                <dl className="mt-3 grid gap-2 sm:grid-cols-2">
                  {Object.entries(record.inputs).map(([key, value]) => (
                    <div key={key} className="min-w-0 rounded-lg border border-slate-100 px-3 py-2.5">
                      <dt className="text-[11px] font-medium capitalize text-slate-500">{key.replaceAll("_", " ")}</dt>
                      <dd className="mt-1 break-words text-sm text-slate-800">{prettyValue(value)}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="mt-2 text-sm text-slate-500">Original inputs were not saved with this assessment.</p>
              )}
            </section>

            {record.recommendations.length > 0 && (
              <section>
                <h3 className="text-sm font-semibold text-[#082C52]">Recorded recommendations</h3>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-slate-600">
                  {record.recommendations.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}
                </ul>
              </section>
            )}

            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>Close details</Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
