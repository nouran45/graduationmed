"use client";

import { useRef, useState } from "react";
import { FileUp, FileText, X } from "lucide-react";
import { uploadMedicalDocument, type MedicalDocument, type MedicalDocumentType } from "@/lib/patient-dashboard/documents-api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatPatientFileSize } from "@/components/patient-dashboard/formatting";
import { useLanguage } from "@/lib/i18n";

function localDate() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

const categories: { value: MedicalDocumentType; label: string }[] = [
  { value: "lab_test", label: "Laboratory test" },
  { value: "prescription", label: "Prescription" },
  { value: "medical_report", label: "Medical report" },
  { value: "imaging", label: "Imaging / X-ray" },
  { value: "other", label: "Other document" },
];

export default function DocumentUploadDialog({
  open,
  onOpenChange,
  onUploaded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUploaded: (document: MedicalDocument) => void;
}) {
  const { language, locale, t } = useLanguage();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [type, setType] = useState<MedicalDocumentType>("lab_test");
  const [date, setDate] = useState(localDate());
  const [source, setSource] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function reset() {
    setFile(null);
    setTitle("");
    setType("lab_test");
    setDate(localDate());
    setSource("");
    setNotes("");
    setError(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || busy) return;
    setBusy(true);
    setError(null);
    try {
      const saved = await uploadMedicalDocument({
        file,
        title: title.trim() || file.name,
        documentType: type,
        documentDate: date,
        source,
        notes,
      });
      onUploaded(saved);
      reset();
      onOpenChange(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The document could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!busy) { if (!next) reset(); onOpenChange(next); } }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="text-xl text-[#082C52]">{t("Add to medical library")}</DialogTitle>
          <DialogDescription>{t("Save the original PDF or image with its document date. The file is kept as uploaded, even when MediCheck cannot interpret its contents.")}</DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="medical-document-file">{t("Document file")}</Label>
            <input ref={inputRef} id="medical-document-file" type="file" accept="application/pdf,image/jpeg,image/png" className="sr-only" onChange={(event) => { setFile(event.target.files?.[0] ?? null); setError(null); }} />
            {file ? (
              <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-white text-emerald-700"><FileText className="size-5" /></span>
                <span className="min-w-0 flex-1"><span dir="auto" className={`block text-sm font-semibold text-[#082C52] ${language === "ar" ? "break-words" : "truncate"}`}>{file.name}</span><span className="mt-0.5 block text-xs text-slate-500" dir="auto">{t(file.type || "Unknown file type")} · {formatPatientFileSize(file.size, locale, t("File size unavailable"))}</span></span>
                <Button type="button" size="icon" variant="ghost" className="size-8" aria-label={t("Remove selected file")} onClick={() => { setFile(null); if (inputRef.current) inputRef.current.value = ""; }}><X /></Button>
              </div>
            ) : (
              <button type="button" onClick={() => inputRef.current?.click()} className="flex min-h-32 flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-200 bg-slate-50 px-4 text-center transition hover:border-emerald-300 hover:bg-emerald-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">
                <span className="grid size-10 place-items-center rounded-full bg-white text-emerald-700 shadow-sm"><FileUp className="size-5" /></span>
                <span className="mt-2 text-sm font-semibold text-[#082C52]">{t("Choose a PDF or image")}</span>
                <span className="mt-1 text-xs text-slate-500">{t("PDF, JPG or PNG · up to 10 MB")}</span>
              </button>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2"><Label htmlFor="medical-document-title">{t("Document title")}</Label><Input id="medical-document-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder={file?.name || t("e.g. Complete blood count")} maxLength={120} /></div>
            <div className="flex flex-col gap-2"><Label htmlFor="medical-document-type">{t("Category")}</Label><select id="medical-document-type" dir="auto" value={type} onChange={(event) => setType(event.target.value as MedicalDocumentType)} className="h-10 rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">{categories.map((category) => <option key={category.value} value={category.value}>{t(category.label)}</option>)}</select></div>
            <div className="flex flex-col gap-2"><Label htmlFor="medical-document-date">{t("Document date")}</Label><Input id="medical-document-date" dir="ltr" type="date" value={date} onChange={(event) => setDate(event.target.value)} required /></div>
            <div className="flex flex-col gap-2"><Label htmlFor="medical-document-source">{t("Laboratory / doctor (optional)")}</Label><Input id="medical-document-source" value={source} onChange={(event) => setSource(event.target.value)} placeholder={t("Name of laboratory or doctor")} maxLength={120} /></div>
          </div>
          <div className="flex flex-col gap-2"><Label htmlFor="medical-document-notes">{t("Notes (optional)")}</Label><Textarea id="medical-document-notes" value={notes} onChange={(event) => setNotes(event.target.value)} placeholder={t("Add a short note to help you find this document later.")} maxLength={1000} rows={3} /></div>

          {error && <Alert variant="destructive"><AlertDescription>{t(error)}{error.includes("404") || error.toLowerCase().includes("not found") ? ` ${t("The Medical Vault backend endpoint must be added before this upload can be saved. Your file has not been stored.")}` : ""}</AlertDescription></Alert>}

          <DialogFooter className="gap-2 sm:gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={() => { reset(); onOpenChange(false); }}>{t("Cancel")}</Button>
            <Button type="submit" disabled={!file || busy} className="bg-emerald-700 hover:bg-emerald-800">{busy ? t("Saving document…") : t("Save to library")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
