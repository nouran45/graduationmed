"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowUpRight,
  FileImage,
  FileText,
  FileUp,
  FolderOpen,
  Microscope,
  Pill,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { ApiError, apiJson } from "@/lib/auth-client";
import { openPrescriptionFile, type PrescriptionResponse } from "@/lib/api/prescriptions";
import type { Assessment } from "@/lib/patient-dashboard/api";
import { useDashboardData } from "@/components/patient-dashboard/dashboard-data-provider";
import { deleteMedicalDocument, listMedicalDocuments, openMedicalDocument, type MedicalDocument, type MedicalDocumentType } from "@/lib/patient-dashboard/documents-api";
import DocumentUploadDialog from "./DocumentUploadDialog";
import AssessmentDetailsDialog from "@/components/patient-dashboard/assessments/AssessmentDetailsDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { formatPatientDate, formatPatientFileSize, formatPatientStatus } from "@/components/patient-dashboard/formatting";
import { useLanguage } from "@/lib/i18n";

type LibraryFilter = "all" | "lab_test" | "prescription" | "other";
type LibraryEntry = {
  id: string;
  kind: "vault" | "prescription" | "assessment";
  documentType: MedicalDocumentType;
  title: string;
  filename: string;
  documentDate: string;
  dateLabel: string;
  uploadedAt: string;
  subtitle: string;
  sizeBytes?: number;
  measurementCount?: number;
  status?: string;
  sourceRecord?: Assessment;
  vaultDocument?: MedicalDocument;
  prescriptionId?: string;
};

function categoryLabel(type: MedicalDocumentType) {
  const labels: Record<MedicalDocumentType, string> = {
    lab_test: "Laboratory test",
    prescription: "Prescription",
    medical_report: "Medical report",
    imaging: "Imaging",
    other: "Other document",
  };
  return labels[type];
}

function typeIcon(type: MedicalDocumentType) {
  if (type === "prescription") return Pill;
  if (type === "lab_test") return Microscope;
  if (type === "imaging") return FileImage;
  return FileText;
}

export default function MedicalLibraryPage() {
  const { records } = useDashboardData();
  const { language, locale, t } = useLanguage();
  const [documents, setDocuments] = useState<MedicalDocument[]>([]);
  const [prescriptions, setPrescriptions] = useState<PrescriptionResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [vaultAvailable, setVaultAvailable] = useState<boolean | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [filter, setFilter] = useState<LibraryFilter>("all");
  const [query, setQuery] = useState("");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [openedAssessment, setOpenedAssessment] = useState<Assessment | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  const load = useCallback(async (signal: AbortSignal) => {
    setLoading(true);
    setLoadError(null);
    const messages: string[] = [];
    const [vaultResult, prescriptionResult] = await Promise.allSettled([
      listMedicalDocuments(signal),
      apiJson<PrescriptionResponse[]>("/api/prescriptions", { signal, cache: "no-store" }),
    ]);

    if (signal.aborted) return;

    if (vaultResult.status === "fulfilled") {
      setDocuments(vaultResult.value);
      setVaultAvailable(true);
    } else {
      setDocuments([]);
      const error = vaultResult.reason;
      if (error instanceof ApiError && error.status === 404) {
        setVaultAvailable(false);
      } else {
        setVaultAvailable(null);
        messages.push(error instanceof Error ? error.message : "Some medical documents could not be loaded.");
      }
    }

    if (prescriptionResult.status === "fulfilled") {
      setPrescriptions(Array.isArray(prescriptionResult.value) ? prescriptionResult.value : []);
    } else {
      setPrescriptions([]);
      messages.push(prescriptionResult.reason instanceof Error ? prescriptionResult.reason.message : "Prescription history could not be loaded.");
    }

    setLoadError(messages.length ? messages.join(" ") : null);
    setLoading(false);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load, reload]);

  const entries = useMemo<LibraryEntry[]>(() => {
    const vaultEntries: LibraryEntry[] = documents.map((document) => ({
      id: document.document_id,
      kind: "vault",
      documentType: document.document_type,
      title: document.title || document.original_filename,
      filename: document.original_filename,
      documentDate: document.document_date,
      dateLabel: "Document date",
      uploadedAt: document.uploaded_at,
      subtitle: document.source || "",
      sizeBytes: document.size_bytes,
      vaultDocument: document,
    }));

    const prescriptionEntries: LibraryEntry[] = prescriptions.map((prescription) => ({
      id: prescription.prescription_id,
      kind: "prescription",
      documentType: "prescription",
      title: prescription.file.original_name,
      filename: prescription.file.original_name,
      documentDate: prescription.created_at,
      dateLabel: "Uploaded",
      uploadedAt: prescription.created_at,
      subtitle: "Pharmacy prescription",
      sizeBytes: prescription.file.size_bytes,
      status: prescription.status,
      prescriptionId: prescription.prescription_id,
    }));

    const laboratoryEntries: LibraryEntry[] = records
      .filter((record) => {
        const measurements = record.prediction?.measurements;
        return record.type === "diabetes"
          && record.prediction?.schema_version === "diabetes-v2"
          && record.prediction.confirmed === true
          && Array.isArray(measurements)
          && measurements.length > 0;
      })
      .map((record) => {
        const measurements = Array.isArray(record.prediction?.measurements)
          ? record.prediction.measurements
          : [];
        return {
          id: `assessment-${record.id}`,
          kind: "assessment" as const,
          documentType: "lab_test" as const,
          title: record.condition || "Confirmed laboratory measurements",
          filename: "Saved measurements",
          documentDate: record.date,
          dateLabel: "Assessment date",
          uploadedAt: record.date,
          subtitle: "Original PDF not available",
          measurementCount: measurements.length,
          sourceRecord: record,
        };
      });

    return [...vaultEntries, ...prescriptionEntries, ...laboratoryEntries].sort((a, b) => (Date.parse(b.documentDate) || 0) - (Date.parse(a.documentDate) || 0));
  }, [documents, prescriptions, records]);

  const visibleEntries = useMemo(() => entries.filter((entry) => {
    const matchesFilter = filter === "all"
      || (filter === "lab_test" && entry.documentType === "lab_test")
      || (filter === "prescription" && entry.documentType === "prescription")
      || (filter === "other" && !["lab_test", "prescription"].includes(entry.documentType));
    const searchable = `${entry.title} ${entry.filename} ${entry.subtitle} ${entry.documentDate} ${t(categoryLabel(entry.documentType))}`.toLowerCase();
    return matchesFilter && searchable.includes(query.trim().toLowerCase());
  }), [entries, filter, query, t]);

  async function openDocument(entry: LibraryEntry) {
    if (entry.kind === "assessment" && entry.sourceRecord) {
      setOpenedAssessment(entry.sourceRecord);
      return;
    }
    if (entry.kind === "prescription" && !entry.prescriptionId) return;
    if (entry.kind === "vault" && !entry.vaultDocument) return;

    const previewWindow = window.open("about:blank", "_blank");
    setOpeningId(entry.id);
    setActionError(null);
    try {
      const file = entry.kind === "prescription"
        ? await openPrescriptionFile(entry.prescriptionId!)
        : await openMedicalDocument(entry.vaultDocument!.document_id);
      if (previewWindow) {
        previewWindow.opener = null;
        previewWindow.location.href = file.url;
      } else {
        const anchor = document.createElement("a");
        anchor.href = file.url;
        anchor.download = file.filename || entry.filename;
        anchor.rel = "noopener noreferrer";
        anchor.click();
      }
      window.setTimeout(() => URL.revokeObjectURL(file.url), 5 * 60_000);
    } catch (caught) {
      previewWindow?.close();
      setActionError(caught instanceof Error ? caught.message : "The file could not be opened.");
    } finally {
      setOpeningId(null);
    }
  }

  function handleUploaded(document: MedicalDocument) {
    setDocuments((current) => [document, ...current.filter((item) => item.document_id !== document.document_id)]);
    setVaultAvailable(true);
  }

  async function removeDocument(entry: LibraryEntry) {
    if (!entry.vaultDocument || deletingId) return;
    const confirmed = window.confirm(t('Remove "{title}" from your medical library?', { title: entry.title }));
    if (!confirmed) return;
    setDeletingId(entry.id);
    setActionError(null);
    try {
      await deleteMedicalDocument(entry.vaultDocument.document_id);
      setDocuments((current) => current.filter((item) => item.document_id !== entry.vaultDocument?.document_id));
    } catch (caught) {
      setActionError(caught instanceof Error ? caught.message : "The document could not be removed.");
    } finally {
      setDeletingId(null);
    }
  }

  const labCount = entries.filter((entry) => entry.documentType === "lab_test").length;
  const prescriptionCount = entries.filter((entry) => entry.documentType === "prescription").length;
  const otherCount = entries.length - labCount - prescriptionCount;
  const formatNumber = (value: number) => new Intl.NumberFormat(locale).format(value);
  const isolatedNumber = (value: number) =>
    language === "ar" ? `\u2066${formatNumber(value)}\u2069` : formatNumber(value);
  const fileSizeLabel = (entry: LibraryEntry) =>
    formatPatientFileSize(entry.sizeBytes ?? 0, locale, t("File size unavailable"));
  const entrySubtitle = (entry: LibraryEntry) => {
    if (entry.kind === "assessment") {
      return entry.measurementCount === 1
        ? t("1 confirmed measurement · Original PDF not available")
        : t("{count} confirmed measurements · Original PDF not available", {
          count: entry.measurementCount ?? 0,
        });
    }

    return [
      entry.kind === "prescription" ? t(entry.subtitle) : entry.subtitle,
      fileSizeLabel(entry),
    ].filter(Boolean).join(" · ");
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700">{t("Personal health archive")}</p><h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#082C52]">{t("Medical records")}</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">{t("Keep your blood tests, prescriptions and medical documents together. Your original files stay available even when their contents are not supported for analysis.")}</p></div>
        <Button onClick={() => setUploadOpen(true)} className="shrink-0 rounded-xl bg-emerald-700 hover:bg-emerald-800"><FileUp data-icon="inline-start" /> {t("Add document")}</Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {[{ label: "Lab tests", count: labCount, icon: Microscope }, { label: "Prescriptions", count: prescriptionCount, icon: Pill }, { label: "Other documents", count: otherCount, icon: FolderOpen }].map((item) => {
          const Icon = item.icon;
          return <Card key={item.label} className="rounded-2xl border-slate-200 shadow-sm"><CardContent className="flex items-center gap-3 p-4"><span className="grid size-10 place-items-center rounded-xl bg-emerald-50 text-emerald-700"><Icon className="size-5" /></span><span className="min-w-0 flex-1"><span className="block text-xs text-slate-500">{t(item.label)}</span><span dir="ltr" className="mt-0.5 block text-2xl font-semibold tabular-nums text-[#082C52]">{loading ? "—" : formatNumber(item.count)}</span></span></CardContent></Card>;
        })}
      </div>

      {vaultAvailable === false && (
        <Alert className="rounded-xl border-amber-200 bg-amber-50 text-amber-950">
          <AlertCircle className="text-amber-700" />
          <AlertTitle>{t("Personal document storage needs its backend connection")}</AlertTitle>
          <AlertDescription className="text-amber-900">{t("Your existing prescription uploads and saved laboratory measurements are shown below. General PDF/image uploads require the authenticated Medical Vault API; this frontend expects {listEndpoint} and {fileEndpoint}. Until that backend is added, a new file cannot be saved here.", {
            listEndpoint: "GET/POST /api/medical-documents",
            fileEndpoint: "GET /api/medical-documents/{id}/file",
          })}</AlertDescription>
        </Alert>
      )}
      {loadError && <Alert variant="destructive" className="rounded-xl"><AlertTitle>{t("Some records could not be loaded")}</AlertTitle><AlertDescription className="flex flex-wrap items-center justify-between gap-3"><span>{t(loadError)}</span><Button size="sm" variant="outline" onClick={() => setReload((value) => value + 1)}>{t("Retry")}</Button></AlertDescription></Alert>}
      {actionError && <Alert variant="destructive" className="rounded-xl"><AlertTitle>{t("Couldn't open this document")}</AlertTitle><AlertDescription>{t(actionError)}</AlertDescription></Alert>}

      <Card className="rounded-2xl border-slate-200 shadow-sm">
        <CardHeader className="gap-3 pb-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"><div><CardTitle className="text-lg text-[#082C52]">{t("Your document library")}</CardTitle><CardDescription className="mt-1">{t("Sorted by the date printed on the document, newest first.")}</CardDescription></div><Button variant="outline" size="sm" className="w-fit rounded-lg" onClick={() => setReload((value) => value + 1)}><RefreshCw data-icon="inline-start" /> {t("Refresh")}</Button></div>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <Tabs value={filter} onValueChange={(value) => setFilter(value as LibraryFilter)}>
              <TabsList className="h-auto flex-wrap justify-start rounded-xl bg-slate-100 p-1">
                <TabsTrigger value="all" className="rounded-lg">{t("All ({count})", { count: isolatedNumber(entries.length) })}</TabsTrigger>
                <TabsTrigger value="lab_test" className="rounded-lg">{t("Lab tests ({count})", { count: isolatedNumber(labCount) })}</TabsTrigger>
                <TabsTrigger value="prescription" className="rounded-lg">{t("Prescriptions ({count})", { count: isolatedNumber(prescriptionCount) })}</TabsTrigger>
                <TabsTrigger value="other" className="rounded-lg">{t("Other ({count})", { count: isolatedNumber(otherCount) })}</TabsTrigger>
              </TabsList>
            </Tabs>
            <div className="relative w-full lg:max-w-xs"><Search className={`pointer-events-none absolute top-1/2 size-4 -translate-y-1/2 text-slate-400 ${language === "ar" ? "right-3" : "left-3"}`} /><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("Search your documents…")} aria-label={t("Search medical documents")} className={`h-10 rounded-xl ${language === "ar" ? "pr-9 pl-3 text-right" : "pl-9"}`} /></div>
          </div>
        </CardHeader>
        <CardContent className="pt-0">
          {loading && !entries.length ? <div className="flex flex-col gap-3">{[1, 2, 3].map((item) => <Skeleton key={item} className="h-20 rounded-xl" />)}</div> : visibleEntries.length ? (
            <div className="grid gap-3 lg:grid-cols-2">
              {visibleEntries.map((entry) => {
                const Icon = typeIcon(entry.documentType);
                return (
                  <article key={`${entry.kind}-${entry.id}`} className="flex min-w-0 items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 transition hover:border-emerald-200 hover:shadow-sm">
                    <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-600"><Icon className="size-5" /></span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2"><h3 dir="auto" className={`min-w-0 flex-1 text-sm font-semibold text-[#082C52] ${language === "ar" ? "break-words" : "truncate"}`}>{entry.kind === "assessment" && entry.title === "Confirmed laboratory measurements" ? t(entry.title) : entry.title}</h3><Badge variant="secondary">{t(categoryLabel(entry.documentType))}</Badge></div>
                      <p dir="auto" className={`mt-1 text-xs text-slate-500 ${language === "ar" ? "break-words" : "truncate"}`}>{entry.filename}</p>
                      <p className="mt-2 text-xs text-slate-600">{t(entry.dateLabel)}: <strong className="font-medium text-slate-700"><bdi>{formatPatientDate(entry.documentDate, locale, t("Date not recorded"))}</bdi></strong></p>
                      <p className="mt-1 text-[11px] text-slate-400">{t("Added: {date}", { date: formatPatientDate(entry.uploadedAt, locale, t("Date not recorded")) })}{entrySubtitle(entry) ? <span dir="auto" className={language === "ar" ? "break-words" : ""}> · {entrySubtitle(entry)}</span> : null}</p>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        {entry.status && <Badge variant="outline">{formatPatientStatus(entry.status, language, t)}</Badge>}
                        <Button size="sm" variant="outline" className="h-8 rounded-lg" disabled={openingId === entry.id} onClick={() => void openDocument(entry)}>
                          {entry.kind === "assessment" ? t("View measurements") : openingId === entry.id ? t("Opening…") : t("Open original file")}
                          <ArrowUpRight data-icon="inline-end" />
                        </Button>
                        {entry.kind === "prescription" && entry.prescriptionId && <Button asChild size="sm" variant="ghost" className="h-8 rounded-lg text-emerald-700"><Link href={`/patient/prescriptions/${encodeURIComponent(entry.prescriptionId)}`}>{t("Review status")}</Link></Button>}
                        {entry.kind === "vault" && entry.vaultDocument && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-8 rounded-lg text-rose-700 hover:bg-rose-50 hover:text-rose-800"
                            disabled={deletingId === entry.id}
                            onClick={() => void removeDocument(entry)}
                          >
                            <Trash2 data-icon="inline-start" />
                            {deletingId === entry.id ? t("Removing…") : t("Remove")}
                          </Button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-200 px-5 py-12 text-center"><FolderOpen className="mx-auto size-8 text-slate-400" /><h3 className="mt-3 text-sm font-semibold text-[#082C52]">{entries.length ? t("No matching documents") : t("Your medical library is empty")}</h3><p className="mx-auto mt-1 max-w-md text-sm text-slate-500">{entries.length ? t("Try a different search or category.") : t("Add your previous blood tests, prescriptions and other medical files to keep them organized here.")}</p><Button variant="outline" className="mt-4 rounded-xl" onClick={() => setUploadOpen(true)}>{t("Add your first document")}</Button></div>
          )}
        </CardContent>
      </Card>

      <div className="flex items-start gap-2 rounded-xl bg-slate-100/80 px-4 py-3 text-xs leading-5 text-slate-500"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-700" /><p>{t("Medical files are private documents, not public links. The backend must enforce ownership on every list, upload and file request. Uploaded files are preserved in their original format; extracting or interpreting results is optional.")}</p></div>

      <DocumentUploadDialog open={uploadOpen} onOpenChange={setUploadOpen} onUploaded={handleUploaded} />
      <AssessmentDetailsDialog record={openedAssessment} onOpenChange={(open) => { if (!open) setOpenedAssessment(null); }} />
    </div>
  );
}
