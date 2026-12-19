"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Bone,
  CalendarDays,
  ClipboardList,
  Clock3,
  Droplets,
  FileText,
  FolderOpen,
  HeartPulse,
  Package,
  Pill,
  ScanFace,
  ShieldCheck,
  TestTube,
} from "lucide-react";
import MediPet from "@/components/patient-dashboard/MediPet";
import { useMediPose } from "@/components/patient-dashboard/useMediPose";
import { useDashboardData } from "@/components/patient-dashboard/dashboard-data-provider";
import {
  createScreeningSummary,
  formatCategory,
  getMediContext,
  getRecommendation,
  getScreeningCoverage,
  isLow,
  needsReview,
  RECENCY_DAYS,
  safeTimestamp,
  statusLabel,
  SUPPORTED_CATEGORIES,
  type ScreeningSummary,
  type SupportedCategory,
} from "@/lib/patient-dashboard/health";
import { apiJson } from "@/lib/auth-client";
import { listMedicalDocuments, type MedicalDocument } from "@/lib/patient-dashboard/documents-api";
import type { PrescriptionResponse } from "@/lib/api/prescriptions";
import { getCheckoutHistory, type CheckoutHistoryItem } from "@/lib/pharmacy/orders";
import {
  buildOverviewActivity,
  type OverviewActivityKind,
} from "@/lib/patient-dashboard/overview-activity";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { formatPatientDate } from "@/components/patient-dashboard/formatting";
import { useLanguage } from "@/lib/i18n";

type IconComponent = typeof HeartPulse;
type MetricTone = "green" | "amber" | "blue" | "navy";

type SourceResult<T> = {
  data: T | null;
  failed: boolean;
};

interface OverviewSources {
  loading: boolean;
  documents: MedicalDocument[] | null;
  prescriptions: PrescriptionResponse[] | null;
  orders: CheckoutHistoryItem[] | null;
  hasErrors: boolean;
}

const CATEGORY_DETAILS: Record<SupportedCategory, {
  title: string;
  description: string;
  href: string;
  icon: IconComponent;
}> = {
  kidney: { title: "Kidney Risk", description: "Kidney health screening", href: "/kidney-prediction", icon: Activity },
  diabetes: { title: "Diabetes Risk", description: "Diabetes screening", href: "/diabetes-prediction", icon: Droplets },
  skin: { title: "Skin Analysis", description: "Image-based skin screening", href: "/skin-checker", icon: ScanFace },
  heart: { title: "Heart Assessment", description: "Heart health screening", href: "/heart-assessment", icon: HeartPulse },
  anemia: { title: "Anemia Prediction", description: "Blood parameter screening", href: "/anemia-prediction", icon: TestTube },
  bone: { title: "Bone Screening", description: "X-ray fracture screening", href: "/x-ray", icon: Bone },
};

const METRIC_ICON_TONES: Record<MetricTone, string> = {
  green: "bg-emerald-50 text-emerald-700",
  amber: "bg-amber-50 text-amber-700",
  blue: "bg-sky-50 text-sky-700",
  navy: "bg-slate-100 text-[#082C52]",
};

async function settleSource<T>(request: Promise<T>): Promise<SourceResult<T>> {
  try {
    return { data: await request, failed: false };
  } catch {
    return { data: null, failed: true };
  }
}

function StatusBadge({ screening }: { screening: ScreeningSummary }) {
  const { t } = useLanguage();
  const variant = needsReview(screening)
    ? "destructive"
    : isLow(screening) || screening.status === "below-threshold"
      ? "default"
      : "secondary";

  return (
    <Badge variant={variant} className="whitespace-nowrap font-medium">
      {t(statusLabel(screening.status))}
    </Badge>
  );
}

function SummaryMetric({
  label,
  value,
  detail,
  icon: Icon,
  tone,
  valueDirection,
}: {
  label: string;
  value: string;
  detail: string;
  icon: IconComponent;
  tone: MetricTone;
  valueDirection?: "ltr" | "auto";
}) {
  const { language } = useLanguage();

  return (
    <Card className="rounded-2xl border-slate-200 shadow-sm">
      <CardContent className="flex min-h-[112px] items-start gap-3 p-4 sm:p-5">
        <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${METRIC_ICON_TONES[tone]}`}>
          <Icon className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
            <p
              className={`mt-1 text-lg font-semibold tracking-tight text-[#082C52] ${language === "ar" ? "break-words" : "truncate"}`}
              title={value}
            >
              <bdi dir={valueDirection ?? "auto"}>
                {value}
              </bdi>
            </p>
          <p className="mt-0.5 text-xs leading-5 text-slate-500">{detail}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function ActivityIcon({ kind }: { kind: OverviewActivityKind }) {
  const Icon = kind === "assessment"
    ? ClipboardList
    : kind === "document"
      ? FileText
      : kind === "prescription"
        ? Pill
        : Package;

  return (
    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-600">
      <Icon className="size-5" aria-hidden="true" />
    </span>
  );
}

export default function OverviewPage() {
  const { data, records, loading, error, refresh } = useDashboardData();
  const { language, locale, t } = useLanguage();
  const screenings = useMemo(
    () => SUPPORTED_CATEGORIES.map((category) => createScreeningSummary(records, category)),
    [records],
  );
  const coverage = getScreeningCoverage(screenings);
  const elevated = screenings.filter(needsReview);
  const medi = getMediContext(screenings);
  const { pose, greet } = useMediPose({ needsReview: elevated.length > 0 });
  const originalFirstName =
  data?.name?.trim().split(/\s+/)[0] || "there";

const arabicNames: Record<string, string> = {
  farida: "فريدة",
  fareeda: "فريدة",
  nour: "نور",
  noor: "نور",
  nouran: "نوران",
  ahmed: "أحمد",
  ahmad: "أحمد",
  mohamed: "محمد",
  mohammed: "محمد",
  muhammad: "محمد",
  mahmoud: "محمود",
  mostafa: "مصطفى",
  mustafa: "مصطفى",
  mariam: "مريم",
  maryam: "مريم",
  hana: "هنا",
  hanaa: "هناء",
  salma: "سلمى",
  sara: "سارة",
  sarah: "سارة",
  omar: "عمر",
  ali: "علي",
  youssef: "يوسف",
  yusuf: "يوسف",
  ziad: "زياد",
  shahd: "شهد",
  engy: "إنجي",
  nada: "ندى",
  menna: "منة",
  habiba: "حبيبة",
  fatma: "فاطمة",
  fatima: "فاطمة",
  malak: "ملك",
  jana: "جنى",
  adam: "آدم",
  ibrahim: "إبراهيم",
  khaled: "خالد",
  hassan: "حسن",
  hussein: "حسين",
};

const firstName =
  language === "ar"
    ? arabicNames[originalFirstName.toLowerCase()] ?? originalFirstName
    : originalFirstName;
  const formatNumber = (value: number) => new Intl.NumberFormat(locale).format(value);
  const isolatedNumber = (value: number) =>
    language === "ar" ? `\u2066${formatNumber(value)}\u2069` : formatNumber(value);
  const mentionedScreening = medi.title === "A result deserves attention"
    ? screenings.find((screening) =>
      medi.message.includes(formatCategory(screening.category))
      && medi.message.includes(statusLabel(screening.status)),
    )
    : undefined;
  const mediMessage = mentionedScreening
    ? t(
      "Your recent {category} screening was recorded as “{status}”. Open the saved result to review the details.",
      {
        category: t(formatCategory(mentionedScreening.category)),
        status: t(statusLabel(mentionedScreening.status)),
      },
    )
    : t(medi.message);
  const latestAssessment = records[0] ?? null;
  const healthDataAvailable = Boolean(data);

  const [sources, setSources] = useState<OverviewSources>({
    loading: true,
    documents: null,
    prescriptions: null,
    orders: null,
    hasErrors: false,
  });

  useEffect(() => {
    const controller = new AbortController();

    setSources({
      loading: true,
      documents: null,
      prescriptions: null,
      orders: null,
      hasErrors: false,
    });

    async function loadOverviewSources() {
      const [documents, prescriptions, orders] = await Promise.all([
        settleSource(listMedicalDocuments(controller.signal)),
        settleSource(
          apiJson<PrescriptionResponse[]>("/api/prescriptions", {
            signal: controller.signal,
            cache: "no-store",
          }),
        ),
        settleSource(getCheckoutHistory(controller.signal)),
      ]);

      if (controller.signal.aborted) return;

      setSources({
        loading: false,
        documents: documents.data,
        prescriptions: prescriptions.data,
        orders: orders.data,
        hasErrors: documents.failed || prescriptions.failed || orders.failed,
      });
    }

    void loadOverviewSources();
    return () => controller.abort();
  }, []);

  const activity = useMemo(
    () => buildOverviewActivity({
      records,
      documents: sources.documents ?? [],
      prescriptions: sources.prescriptions ?? [],
      orders: sources.orders ?? [],
    }, 6, language === "ar" ? "ar-EG" : "en-EG"),
    [records, sources.documents, sources.prescriptions, sources.orders, language],
  );

  const latestDocument = useMemo(() => {
    if (!sources.documents?.length) return null;
    return [...sources.documents].sort(
      (left, right) => (safeTimestamp(right.uploaded_at) ?? 0) - (safeTimestamp(left.uploaded_at) ?? 0),
    )[0];
  }, [sources.documents]);

  const latestPrescription = useMemo(() => {
    if (!sources.prescriptions?.length) return null;
    return [...sources.prescriptions].sort(
      (left, right) => (safeTimestamp(right.created_at) ?? 0) - (safeTimestamp(left.created_at) ?? 0),
    )[0];
  }, [sources.prescriptions]);

  if (loading && !data) {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-56 w-full rounded-3xl" />
        <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => <Skeleton key={index} className="h-28 rounded-2xl" />)}
        </div>
        <Skeleton className="h-[360px] w-full rounded-2xl" />
      </div>
    );
  }

  const medicalLibraryValue = sources.loading
    ? t("Loading")
    : sources.documents === null
      ? t("Unavailable")
      : sources.documents.length
        ? t("{count} saved", { count: sources.documents.length })
        : t("None yet");
  const medicalLibraryDetail = sources.loading
    ? t("Checking your medical library")
    : sources.documents === null
      ? t("Saved documents could not be retrieved")
      : sources.documents.length
        ? t("Uploaded medical documents")
        : t("No uploaded documents yet");

  return (
    <div className="flex flex-col gap-6">
      <section className="relative isolate overflow-hidden rounded-3xl border border-emerald-100 bg-gradient-to-br from-[#EDF8F1] via-white to-[#F3F7FA] shadow-sm">
        <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-16 size-64 rounded-full bg-emerald-100/70 blur-3xl" />
        <div className="relative grid min-h-[220px] items-center gap-3 px-5 py-6 sm:grid-cols-[minmax(0,1fr)_210px] sm:px-8 sm:py-7">
          <div className="relative z-10 min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.17em] text-emerald-800">
              {t("Your patient workspace")}
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#082C52] sm:text-[36px]">
              {firstName === "there" && language === "ar"
                ? t("Welcome back")
                : t("Welcome back, {name}", { name: firstName })}
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
              {t("Your health information, recent activity and saved documents, gathered in one clear place.")}
            </p>
            <div className="mt-4 max-w-2xl rounded-2xl border border-emerald-100 bg-white/75 px-4 py-3 shadow-sm backdrop-blur-sm">
              <p className="text-sm font-semibold text-[#082C52]">{t(medi.title)}</p>
              <p className="mt-1 text-xs leading-5 text-slate-600">
                {healthDataAvailable
                  ? mediMessage
                  : t("Your assessment history is temporarily unavailable. Try again to reload your saved health information.")}
              </p>
            </div>
            <p className="mt-3 text-[11px] leading-5 text-slate-500">
              {t("Medi reflects recorded screening information, not a medical diagnosis.")}
            </p>
          </div>

          <div className="relative mx-auto flex w-full max-w-[190px] items-center justify-center sm:justify-end">
            <div aria-hidden="true" className="absolute inset-5 rounded-full bg-white/80 blur-xl" />
            <div className="relative w-full rounded-2xl outline-none focus-within:ring-2 focus-within:ring-emerald-600 focus-within:ring-offset-2">
              <MediPet
                pose={pose}
                size={184}
                onInteract={greet}
                labels={{
                  alt: t("Medi, your health companion"),
                  unavailable: t("Medi is unavailable"),
                  loading: t("Loading Medi..."),
                  interact: t("Say hello to Medi"),
                }}
              />
            </div>
          </div>
        </div>
      </section>

      {error && (
        <Alert variant="destructive" className="rounded-xl">
          <AlertCircle />
          <AlertTitle>{t("We couldn't load your health information")}</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>{t(error)}</span>
            <Button size="sm" variant="outline" onClick={refresh}>{t("Try again")}</Button>
          </AlertDescription>
        </Alert>
      )}

      <section aria-label={t("Health summary")} className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-4">
        <SummaryMetric
          label={t("Recent screening results")}
          value={healthDataAvailable ? `${coverage} / ${SUPPORTED_CATEGORIES.length}` : t("Unavailable")}
          valueDirection={healthDataAvailable ? "ltr" : "auto"}
          detail={t("Saved within the past {days} days", { days: RECENCY_DAYS })}
          icon={ShieldCheck}
          tone="green"
        />
        <SummaryMetric
          label={t("Results needing review")}
          value={healthDataAvailable ? formatNumber(elevated.length) : t("Unavailable")}
          valueDirection={healthDataAvailable ? "ltr" : "auto"}
          detail={t("Recorded elevated-risk or clinical-review labels")}
          icon={AlertCircle}
          tone="amber"
        />
        <SummaryMetric
          label={t("Latest assessment")}
          value={!healthDataAvailable ? t("Unavailable") : latestAssessment?.condition ? t(latestAssessment.condition) : t("No assessments yet")}
          detail={latestAssessment ? formatPatientDate(latestAssessment.date, locale, t("Date not recorded")) : healthDataAvailable ? t("Your first saved assessment will appear here") : t("Assessment history could not be loaded")}
          icon={CalendarDays}
          tone="blue"
        />
        <SummaryMetric
          label={t("Medical library")}
          value={medicalLibraryValue}
          detail={medicalLibraryDetail}
          icon={FolderOpen}
          tone="navy"
        />
      </section>

      {healthDataAvailable ? (
        <Card className="overflow-hidden rounded-2xl border-slate-200 shadow-sm">
          <CardHeader className="flex flex-col gap-2 border-b border-slate-100 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div>
              <CardTitle className="text-lg text-[#082C52]">{t("Health snapshot")}</CardTitle>
              <CardDescription className="mt-1">
                {t("The latest recorded status for each of your {count} screening areas.", { count: SUPPORTED_CATEGORIES.length })}
              </CardDescription>
            </div>
            <div className="flex items-center gap-2 self-start rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 sm:self-auto">
              <ShieldCheck className="size-4" />
              {t("{coverage} of {total} with recent results", {
                coverage: isolatedNumber(coverage),
                total: isolatedNumber(SUPPORTED_CATEGORIES.length),
              })}
            </div>
          </CardHeader>
          <CardContent className="grid gap-3 p-4 sm:grid-cols-2 sm:p-5 xl:grid-cols-3">
            {screenings.map((screening) => {
              const details = CATEGORY_DETAILS[screening.category];
              const Icon = details.icon;
              const target = screening.record
                ? `/dashboard/assessments#${encodeURIComponent(screening.record.id)}`
                : details.href;

              return (
                <Link
                  href={target}
                  key={screening.category}
                  className="group flex min-h-[116px] items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 transition hover:-translate-y-0.5 hover:border-emerald-200 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
                >
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
                    <Icon className="size-5" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <span className="font-semibold text-[#082C52]">{t(details.title)}</span>
                    <span className="text-xs text-slate-500">
                      {screening.record
                        ? formatPatientDate(screening.record.date, locale, t("Date not recorded"))
                        : t(details.description)}
                    </span>
                    <span className="pt-1"><StatusBadge screening={screening} /></span>
                  </span>
                  <ArrowRight className={`mt-1 size-4 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-emerald-700 ${language === "ar" ? "rotate-180" : ""}`} />
                </Link>
              );
            })}
          </CardContent>
          <div className="border-t border-slate-100 px-5 py-3 sm:px-6">
            <p className="text-xs leading-5 text-slate-500">
              {t("Coverage counts supported results saved within the past {days} days. It is not an overall health score or a diagnosis. Missing, outdated and unavailable results remain separate from low-risk findings.", { days: RECENCY_DAYS })}
            </p>
          </div>
        </Card>
      ) : (
        <Card className="rounded-2xl border-amber-200 bg-amber-50/60 shadow-sm">
          <CardHeader>
            <CardTitle className="text-lg text-[#082C52]">{t("Health snapshot unavailable")}</CardTitle>
            <CardDescription>
              {t("Screening areas are not marked as unassessed because the saved assessment history could not be retrieved.")}
            </CardDescription>
          </CardHeader>
        </Card>
      )}

      {healthDataAvailable && elevated.length > 0 && (
        <Card className="rounded-2xl border-amber-200 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-amber-800">{t("Follow-up")}</p>
              <CardTitle className="mt-1 text-lg text-[#082C52]">{t("Needs your attention")}</CardTitle>
              <CardDescription className="mt-1">{t("Only results with an explicitly recorded review or elevated-risk label appear here.")}</CardDescription>
            </div>
            <Badge variant="destructive" className="shrink-0">{t("{count} to review", { count: isolatedNumber(elevated.length) })}</Badge>
          </CardHeader>
          <CardContent className="space-y-3">
            {elevated.map((screening) => {
              const record = screening.record;
              if (!record) return null;

              return (
                <div key={screening.category} className="flex flex-col gap-3 rounded-xl border border-amber-100 bg-amber-50/50 p-4 sm:flex-row sm:items-center">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-800">
                    <AlertCircle className="size-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-[#082C52]">{t(formatCategory(screening.category))}</p>
                      <StatusBadge screening={screening} />
                    </div>
                    <p className="mt-1 text-xs leading-5 text-slate-600">
                      {t(getRecommendation(record) ?? "Open the saved result to review its recorded details and recommendations.")}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">{t("Recorded {date}", { date: formatPatientDate(record.date, locale, t("Date not recorded")) })}</p>
                  </div>
                  <Button asChild size="sm" variant="outline" className="shrink-0 rounded-xl border-amber-200 bg-white text-amber-900 hover:bg-amber-50">
                    <Link href={`/dashboard/assessments#${encodeURIComponent(record.id)}`}>
                      {t("View saved result")} <ArrowRight className={language === "ar" ? "rotate-180" : undefined} data-icon="inline-end" />
                    </Link>
                  </Button>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      <Card className="rounded-2xl border-slate-200 shadow-sm">
        <CardHeader>
          <CardTitle className="text-lg text-[#082C52]">{t("Recent activity")}</CardTitle>
          <CardDescription>{t("Assessments, medical uploads, prescriptions and pharmacy orders in one timeline.")}</CardDescription>
        </CardHeader>
        <CardContent>
          {sources.loading && activity.length === 0 ? (
            <div className="flex flex-col gap-3">
              {[1, 2, 3].map((item) => <Skeleton key={item} className="h-16 rounded-xl" />)}
            </div>
          ) : activity.length ? (
            <>
              {sources.hasErrors && (
                <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-800">
                  {t("Some activity sources could not be loaded. The entries below show the sources that were available.")}
                </p>
              )}
              <div className="divide-y divide-slate-100">
                {activity.map((item) => (
                  <Link href={item.href} key={item.id} className="group flex items-center gap-3 py-3 first:pt-1 last:pb-1">
                    <ActivityIcon kind={item.kind} />
                    <span className="min-w-0 flex-1">
                      <span className={`block text-sm font-semibold text-[#082C52] ${language === "ar" ? "break-words" : "truncate"}`}>
                        {item.kind === "document" ? item.title : t(item.title)}
                      </span>
                      <span dir={item.kind === "order" ? "auto" : undefined} className={`mt-0.5 block text-xs text-slate-500 ${language === "ar" ? "break-words" : "truncate"}`}>{t(item.description)}</span>
                    </span>
                    <span className="hidden shrink-0 text-xs text-slate-500 sm:block"><bdi>{formatPatientDate(item.date, locale, t("Date not recorded"))}</bdi></span>
                    <ArrowRight className={`size-4 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-emerald-700 ${language === "ar" ? "rotate-180" : ""}`} />
                  </Link>
                ))}
              </div>
            </>
          ) : sources.hasErrors || !healthDataAvailable ? (
            <Alert variant="destructive" className="rounded-xl">
              <AlertCircle />
              <AlertTitle>{t("Recent activity is unavailable")}</AlertTitle>
              <AlertDescription>{t("One or more patient record sources could not be retrieved. Try again later.")}</AlertDescription>
            </Alert>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-200 px-4 py-10 text-center">
              <Clock3 className="mx-auto size-7 text-slate-400" />
              <p className="mt-2 text-sm font-medium text-[#082C52]">{t("No recent activity yet")}</p>
              <p className="mt-1 text-xs text-slate-500">{t("Your saved assessments, uploads and pharmacy activity will appear here.")}</p>
            </div>
          )}
        </CardContent>
      </Card>

      <section aria-labelledby="records-prescriptions-heading" className="flex flex-col gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-emerald-800">{t("Your documents")}</p>
          <h2 id="records-prescriptions-heading" className="mt-1 text-xl font-semibold tracking-tight text-[#082C52]">{t("Records and prescriptions")}</h2>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="rounded-2xl border-slate-200 shadow-sm">
            <CardHeader className="flex flex-row items-start gap-3 space-y-0">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
                <FolderOpen className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <CardTitle className="text-base text-[#082C52]">{t("Medical library")}</CardTitle>
                <CardDescription className="mt-1">{t("Your uploaded reports and saved medical documents.")}</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <div className="min-w-0">
                {sources.loading ? (
                  <Skeleton className="h-4 w-40" />
                ) : sources.documents === null ? (
                  <p className="text-sm text-slate-500">{t("Library status unavailable")}</p>
                ) : latestDocument ? (
                  <>
                    <p dir="auto" className={`text-sm font-semibold text-[#082C52] ${language === "ar" ? "break-words" : "truncate"}`}>{latestDocument.title || latestDocument.original_filename}</p>
                    <p className="mt-1 text-xs text-slate-500">{t("Latest upload · {date}", { date: formatPatientDate(latestDocument.uploaded_at, locale, t("Date not recorded")) })}</p>
                  </>
                ) : (
                  <p className="text-sm text-slate-500">{t("No medical documents uploaded yet.")}</p>
                )}
              </div>
              <Button asChild variant="outline" size="sm" className="shrink-0 rounded-xl">
                <Link href="/dashboard/medical-history">{t("Open library")} <ArrowRight className={language === "ar" ? "rotate-180" : undefined} data-icon="inline-end" /></Link>
              </Button>
            </CardContent>
          </Card>

          <Card className="rounded-2xl border-slate-200 shadow-sm">
            <CardHeader className="flex flex-row items-start gap-3 space-y-0">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sky-50 text-sky-700">
                <Pill className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <CardTitle className="text-base text-[#082C52]">{t("Prescription activity")}</CardTitle>
                <CardDescription className="mt-1">{t("Uploaded prescriptions and pharmacist review progress.")}</CardDescription>
              </div>
            </CardHeader>
            <CardContent className="flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <div className="min-w-0">
                {sources.loading ? (
                  <Skeleton className="h-4 w-40" />
                ) : sources.prescriptions === null ? (
                  <p className="text-sm text-slate-500">{t("Prescription status unavailable")}</p>
                ) : latestPrescription ? (
                  <>
                    <p dir="auto" className={`text-sm font-semibold text-[#082C52] ${language === "ar" ? "break-words" : "truncate"}`}>{latestPrescription.file.original_name}</p>
                    <p className="mt-1 text-xs text-slate-500">{t("Latest upload · {status}", { status: t(latestPrescription.status.replaceAll("_", " ")) })}</p>
                  </>
                ) : (
                  <p className="text-sm text-slate-500">{t("No prescriptions uploaded yet.")}</p>
                )}
              </div>
              <Button asChild variant="outline" size="sm" className="shrink-0 rounded-xl">
                <Link href="/dashboard/prescriptions">{t("View prescriptions")} <ArrowRight className={language === "ar" ? "rotate-180" : undefined} data-icon="inline-end" /></Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </section>
    </div>
  );
}