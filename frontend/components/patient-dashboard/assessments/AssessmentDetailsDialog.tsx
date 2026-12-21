"use client";

import type { Assessment } from "@/lib/patient-dashboard/api";
import { formatCategory, riskLabel } from "@/lib/patient-dashboard/health";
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
import { formatPatientDate } from "@/components/patient-dashboard/formatting";
import { useLanguage } from "@/lib/i18n";

const INPUT_LABEL_OVERRIDES: Record<string, string> = {
  a1c: "HbA1c",
  bmi: "BMI",
  mch: "MCH",
  mchc: "MCHC",
  mcv: "MCV",
  plasma_glucose: "Plasma glucose",
  st_depression: "ST Depression",
};

function prettyValue(value: unknown) {
  if (value === null || value === undefined || value === "") return "Not recorded";
  if (typeof value === "object") return JSON.stringify(value, null, 2);
  return String(value);
}

function valueDirection(value: unknown): "ltr" | "auto" {
  if (typeof value === "number") return "ltr";
  if (typeof value !== "string") return "auto";
  return /^[+-]?\d[\d.,\s/%:+-]*(?:[A-Za-z][A-Za-z0-9/%._-]*)?$/.test(value.trim())
    ? "ltr"
    : "auto";
}

function getModelContributions(value: unknown): Array<{ features: string[]; contribution: number }> {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (typeof item !== "object" || item === null || Array.isArray(item)) return [];
    const contribution = item.contribution;
    const features = item.features;
    if (typeof contribution !== "number" || !Array.isArray(features) || !features.every((feature) => typeof feature === "string")) {
      return [];
    }
    return [{ features, contribution }];
  });
}

export default function AssessmentDetailsDialog({
  record,
  onOpenChange,
}: {
  record: Assessment | null;
  onOpenChange: (open: boolean) => void;
}) {
  const { language, locale, t } = useLanguage();
  const risk = record ? riskLabel(record) : null;
  const modelContributions = getModelContributions(record?.prediction?.contributions);

  return (
    <Dialog open={Boolean(record)} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] overflow-y-auto rounded-2xl sm:max-w-2xl">
        {record && (
          <>
            <DialogHeader>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary">{t(formatCategory(record.type))}</Badge>
                {risk && <Badge variant={risk === "high" || risk === "very high" || risk === "moderate" ? "destructive" : "default"}>{t(`${risk[0].toUpperCase()}${risk.slice(1)} risk`)}</Badge>}
              </div>
              <DialogTitle dir="auto" className="pt-1 text-xl text-[#082C52]">{record.condition ? t(record.condition) : t("Saved assessment")}</DialogTitle>
              <DialogDescription>{t("Recorded on {date}. AI-assisted screening results are not confirmed medical diagnoses.", { date: formatPatientDate(record.date, locale, t("Date not recorded")) })}</DialogDescription>
            </DialogHeader>

            {record.prediction?.assessment_type === "experimental-ai" && (
              <section className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/60 p-4">
                <h3 className="text-sm font-semibold text-[#082C52]">{t("Experimental Transfer-NAMI screening score")}</h3>
                {typeof record.prediction.screening_score === "number" && (
                  <p className="text-sm">
                    {t("Raw screening score")}: <bdi dir="ltr" className="font-semibold">{record.prediction.screening_score.toLocaleString(locale, { maximumFractionDigits: 4 })}</bdi>
                    {typeof record.prediction.threshold === "number" && <> · {t("Threshold")}: <bdi dir="ltr">{record.prediction.threshold.toLocaleString(locale, { maximumFractionDigits: 3 })}</bdi></>}
                  </p>
                )}
                <p className="text-sm leading-6 text-slate-600">{t("This experimental score is not a diagnosis or a prediction of future diabetes. It does not replace laboratory findings or clinical review.")}</p>
                {modelContributions.length > 0 && (
                  <div>
                    <h4 className="text-xs font-semibold text-slate-600">{t("Model contribution signals; not causal explanations")}</h4>
                    <ul className="mt-1 space-y-1 text-xs text-slate-600">
                      {modelContributions.map((item, index) => (
                        <li key={`${item.features.join("-")}-${index}`} dir="auto">
                          <span>{item.features.join(" × ")}</span>
                          {" · "}
                          <bdi dir="ltr">{item.contribution.toLocaleString(locale, { maximumFractionDigits: 4 })}</bdi>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            )}

            {record.type === "diabetes" && Array.isArray(record.prediction?.measurements) && (
              <section className="rounded-xl border border-slate-200 p-4">
                <h3 className="text-sm font-semibold text-[#082C52]">{t("Confirmed laboratory measurements")}</h3>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {record.prediction.measurements.map((measurement: any, index: number) => (
                    <div key={`${measurement.test ?? "measurement"}-${index}`} className="rounded-lg bg-slate-50 p-3">
                      <p className="text-xs font-medium text-slate-500">{t(measurement.test === "a1c" ? "HbA1c" : measurement.test === "plasma_glucose" ? "Plasma glucose" : String(measurement.test ?? "Measurement"))}</p>
                      <p className="mt-1 text-lg font-semibold text-[#082C52]"><bdi dir="ltr">{measurement.value} <span className="text-xs font-medium text-slate-500">{measurement.unit}</span></bdi></p>
                      {measurement.date && <p className="mt-1 text-xs text-slate-500">{t("Test date: {date}", { date: formatPatientDate(String(measurement.date), locale, t("Date not recorded")) })}</p>}
                      {measurement.reference_range && <p className="mt-1 text-xs text-slate-500">{t("Reported reference: {value}", { value: measurement.reference_range })}</p>}
                      {measurement.interpretation && <p className="mt-1 text-xs text-slate-600">{t(measurement.interpretation)}</p>}
                      {measurement.attention && <p className="mt-1 text-xs font-medium text-amber-700">{t(measurement.attention)}</p>}
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section>
              <h3 className="text-sm font-semibold text-[#082C52]">{t("Information submitted")}</h3>
              {record.inputs && Object.keys(record.inputs).length ? (
                <dl className="mt-3 grid gap-2 sm:grid-cols-2">
                  {Object.entries(record.inputs).map(([key, value]) => (
                    <div key={key} className="min-w-0 rounded-lg border border-slate-100 px-3 py-2.5">
                      <dt className="text-[11px] font-medium capitalize text-slate-500">{t(INPUT_LABEL_OVERRIDES[key.toLowerCase()] ?? key.replaceAll("_", " ").replace(/\b\w/g, (character) => character.toUpperCase()))}</dt>
                      <dd dir={valueDirection(value)} className="mt-1 break-words text-sm text-slate-800">{prettyValue(value)}</dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="mt-2 text-sm text-slate-500">{t("Original inputs were not saved with this assessment.")}</p>
              )}
            </section>

            {record.recommendations.length > 0 && (
              <section>
                <h3 className="text-sm font-semibold text-[#082C52]">{t("Recorded recommendations")}</h3>
                <ul className={`mt-2 list-disc space-y-1 text-sm leading-6 text-slate-600 ${language === "ar" ? "pr-5 pl-0" : "pl-5"}`}>
                  {record.recommendations.map((item, index) => <li dir="auto" key={`${index}-${item}`}>{t(item)}</li>)}
                </ul>
              </section>
            )}

            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>{t("Close details")}</Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
