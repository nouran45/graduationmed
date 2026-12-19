"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, FileText, Pill, RefreshCw } from "lucide-react";
import { apiJson } from "@/lib/auth-client";
import type { PrescriptionResponse } from "@/lib/api/prescriptions";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { formatPatientDate, formatPatientStatus } from "@/components/patient-dashboard/formatting";
import { useLanguage } from "@/lib/i18n";

function statusVariant(status: PrescriptionResponse["status"]) {
  if (status === "reviewed") return "default" as const;
  if (status === "rejected" || status === "cancelled") return "destructive" as const;
  return "secondary" as const;
}

export default function PrescriptionsPage() {
  const { language, locale, t } = useLanguage();
  const [items, setItems] = useState<PrescriptionResponse[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setItems(null);
    setError(null);
    apiJson<PrescriptionResponse[]>("/api/prescriptions", { signal: controller.signal, cache: "no-store" })
      .then((rows) => { if (!controller.signal.aborted) setItems(Array.isArray(rows) ? rows : []); })
      .catch((caught) => { if (!controller.signal.aborted) setError(caught instanceof Error ? caught.message : "Prescriptions could not be loaded."); });
    return () => controller.abort();
  }, [reload]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700">{t("Medication records")}</p><h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#082C52]">{t("Prescriptions")}</h1><p className="mt-2 text-sm text-slate-500">{t("View your uploads and check pharmacist review progress.")}</p></div>
        <Button asChild className="rounded-xl bg-emerald-700 hover:bg-emerald-800"><Link href="/patient/prescriptions/upload">{t("Upload prescription")} <ArrowRight className={language === "ar" ? "rotate-180" : undefined} data-icon="inline-end" /></Link></Button>
      </div>

      <Card className="rounded-2xl border-slate-200 shadow-sm">
        <CardHeader className="flex flex-row items-center justify-between gap-3"><div><CardTitle className="text-lg text-[#082C52]">{t("Your prescription history")}</CardTitle><CardDescription className="mt-1">{t("Uploaded prescriptions and their current processing status.")}</CardDescription></div><Button variant="outline" size="icon" className="size-9 shrink-0" aria-label={t("Refresh prescriptions")} onClick={() => setReload((value) => value + 1)}><RefreshCw /></Button></CardHeader>
        <CardContent>
          {error ? <Alert variant="destructive"><AlertTitle>{t("Prescriptions unavailable")}</AlertTitle><AlertDescription>{t(error)}</AlertDescription></Alert> : items === null ? <div className="flex flex-col gap-3">{[1, 2, 3].map((item) => <Skeleton key={item} className="h-20 rounded-xl" />)}</div> : items.length ? (
            <div className="divide-y divide-slate-100">
              {items.map((prescription) => (
                <Link href={`/patient/prescriptions/${encodeURIComponent(prescription.prescription_id)}`} key={prescription.prescription_id} className="flex items-center gap-3 py-4 transition hover:bg-slate-50">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-700"><FileText className="size-5" /></span>
                  <span className="min-w-0 flex-1"><span dir="auto" className="block truncate text-sm font-semibold text-[#082C52]">{prescription.file.original_name}</span><span className="mt-1 block text-xs text-slate-500">{t("Uploaded {date} · {status}", { date: formatPatientDate(prescription.created_at, locale, t("Date not recorded")), status: formatPatientStatus(prescription.ocr_status, language, t) })}</span></span>
                  <Badge variant={statusVariant(prescription.status)} className="hidden sm:inline-flex">{formatPatientStatus(prescription.status, language, t)}</Badge>
                  <ArrowRight className={`size-4 shrink-0 text-slate-400 ${language === "ar" ? "rotate-180" : ""}`} />
                </Link>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-200 px-5 py-12 text-center"><Pill className="mx-auto size-8 text-slate-400" /><h3 className="mt-3 text-sm font-semibold text-[#082C52]">{t("No prescriptions uploaded yet")}</h3><p className="mt-1 text-sm text-slate-500">{t("Your prescription uploads will appear here with their review status.")}</p><Button asChild variant="outline" className="mt-4 rounded-xl"><Link href="/patient/prescriptions/upload">{t("Upload your first prescription")}</Link></Button></div>
          )}
        </CardContent>
      </Card>
      <p className="text-xs leading-5 text-slate-500">{t("OCR extraction is a draft. Medication details are only treated as confirmed after pharmacist review.")}</p>
    </div>
  );
}
