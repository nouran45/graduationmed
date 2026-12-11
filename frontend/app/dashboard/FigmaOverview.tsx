"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  FileText,
  FolderOpen,
  HeartPulse,
  Package,
  Pill,
  ShieldCheck,
  ShoppingBag,
} from "lucide-react";

import MediPet from "@/components/patient-dashboard/MediPet";
import { apiJson } from "@/lib/auth-client";
import type { Assessment } from "@/lib/patient-dashboard/api";
import {
  RECENCY_DAYS,
  createScreeningSummary,
  formatDate,
  getRecommendation,
  safeTimestamp,
} from "@/lib/patient-dashboard/health";

import styles from "./figma-overview.module.css";

type AreaKey = "kidney" | "diabetes" | "skin" | "heart" | "anemia" | "bone";
type AreaSummary = {
  category: AreaKey;
  status: string;
  record?: Assessment;
  timestamp?: number;
  validRecent: boolean;
  finding?: string;
};

type PrescriptionSummary = {
  prescription_id: string;
  status: string;
  created_at: string;
  file?: { original_name?: string | null } | null;
};

type Checkout = {
  checkout_reference: string;
  created_at: string;
  currency: string;
  original_total_piastres: number;
};

type PharmacyOrder = {
  order_reference: string;
  pharmacy_name: string;
  status: string;
};

type TrackedCheckout = Checkout & { orders: PharmacyOrder[] | null };

type ActivityKind = "assessment" | "record" | "prescription" | "order";
type ActivityItem = {
  id: string;
  kind: ActivityKind;
  title: string;
  description: string;
  date: string;
  timestamp: number;
};

const VALID_RECENT_STATUSES = new Set([
  "very high",
  "high",
  "moderate",
  "low",
  "very low",
  "clinical-review",
  "below-threshold",
]);
const REVIEW_STATUSES = new Set(["very high", "high", "moderate", "clinical-review"]);
const RECENCY_WINDOW = RECENCY_DAYS * 24 * 60 * 60 * 1000;

const AREA_LABELS: Record<AreaKey, string> = {
  kidney: "Kidney",
  diabetes: "Diabetes",
  skin: "Skin",
  heart: "Heart",
  anemia: "Anemia",
  bone: "Bone",
};

function statusText(status: string): string {
  const labels: Record<string, string> = {
    "very high": "Very high risk",
    high: "High risk",
    moderate: "Moderate risk",
    low: "Low risk",
    "very low": "Very low risk",
    "below-threshold": "Below screening threshold",
    "clinical-review": "Clinical review needed",
    inconclusive: "Inconclusive result",
    "not-assessed": "Not assessed",
    outdated: "Outdated result",
    unavailable: "Status unavailable",
    "result-available": "Result available",
  };
  return labels[status] ?? "Status unavailable";
}

function isConfirmedLabRecord(record: Assessment): boolean {
  return (
    record.type === "diabetes" &&
    record.prediction?.schema_version === "diabetes-v2" &&
    record.prediction.confirmed === true &&
    Array.isArray(record.prediction.measurements) &&
    record.prediction.measurements.length > 0
  );
}

function createCoreAreaSummary(
  records: Assessment[],
  category: "kidney" | "diabetes" | "heart" | "anemia",
  now: number,
): AreaSummary {
  const summary = createScreeningSummary(records, category, now);
  return {
    category,
    status: summary.status,
    record: summary.record,
    timestamp: summary.timestamp,
    validRecent: VALID_RECENT_STATUSES.has(summary.status),
  };
}

function createImageAreaSummary(
  records: Assessment[],
  category: "skin" | "bone",
  now: number,
): AreaSummary {
  const matching = records
    .filter((record) => {
      const type = record.type.trim().toLowerCase().replaceAll("-", "_");
      return category === "skin"
        ? type.includes("skin")
        : type.includes("fracture") || type.includes("bone") || type.includes("xray") || type.includes("x_ray");
    })
    .map((record) => ({ record, timestamp: safeTimestamp(record.date) }))
    .sort((left, right) => (right.timestamp ?? 0) - (left.timestamp ?? 0));

  const latest = matching[0];
  if (!latest) {
    return { category, status: "not-assessed", validRecent: false };
  }

  if (!latest.timestamp) {
    return { category, status: "unavailable", record: latest.record, validRecent: false };
  }

  const age = now - latest.timestamp;
  if (age < 0 || age > RECENCY_WINDOW) {
    return {
      category,
      status: "outdated",
      record: latest.record,
      timestamp: latest.timestamp,
      validRecent: false,
    };
  }

  const prediction = latest.record.prediction;
  const hasSavedPrediction = Boolean(
    prediction && Object.keys(prediction).length > 0 && prediction.success !== false,
  );
  const rawFinding = prediction?.disease ?? prediction?.diagnosis ?? prediction?.diagnosis_name;
  const finding = typeof rawFinding === "string" && rawFinding.trim()
    ? rawFinding.trim()
    : undefined;

  return {
    category,
    status: hasSavedPrediction ? "result-available" : "unavailable",
    record: latest.record,
    timestamp: latest.timestamp,
    validRecent: hasSavedPrediction,
    finding,
  };
}

function humanize(value: string | undefined): string {
  return (value ?? "")
    .trim()
    .replaceAll("-", " ")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function categoryDescription(type: string): string {
  const normalized = type.trim().toLowerCase().replaceAll("-", "_");
  if (normalized.includes("skin")) return "Skin analysis";
  if (normalized.includes("fracture") || normalized.includes("bone") || normalized.includes("xray") || normalized.includes("x_ray")) return "Bone screening";
  if (normalized.includes("diabetes")) return "Diabetes screening";
  if (normalized.includes("kidney") || normalized.includes("ckd")) return "Kidney screening";
  if (normalized.includes("heart")) return "Heart assessment";
  if (normalized.includes("anemia") || normalized.includes("anaemia")) return "Anemia screening";
  return `${humanize(type) || "Health"} assessment`;
}

function parseActivityDate(value: string): Date | null {
  const hasTimezone = /(Z|[+-]\d\d:?\d\d)$/.test(value);
  const isIsoDateTime = /^\d{4}-\d{2}-\d{2}T/.test(value);
  const normalized = isIsoDateTime && !hasTimezone ? `${value}Z` : value;
  const date = new Date(normalized);
  return Number.isFinite(date.getTime()) ? date : null;
}

function activityDate(value: string): string {
  const date = parseActivityDate(value);
  if (!date) return "Date unavailable";
  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Africa/Cairo",
  }).format(date);
}

function ActivityIcon({ kind }: { kind: ActivityKind }) {
  if (kind === "record") return <FolderOpen aria-hidden="true" />;
  if (kind === "prescription") return <Pill aria-hidden="true" />;
  if (kind === "order") return <ShoppingBag aria-hidden="true" />;
  return <Activity aria-hidden="true" />;
}

export default function FigmaOverview({
  records,
  name,
  loading = false,
}: {
  records: Assessment[];
  name: string;
  loading?: boolean;
}) {
  const [prescriptions, setPrescriptions] = useState<PrescriptionSummary[] | null>(null);
  const [checkouts, setCheckouts] = useState<TrackedCheckout[] | null>(null);
  const [activityLoading, setActivityLoading] = useState(true);
  const [activityWarning, setActivityWarning] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    async function loadRecentActivity() {
      const [prescriptionResult, checkoutResult] = await Promise.allSettled([
        apiJson<PrescriptionSummary[]>("/api/prescriptions", {
          signal: controller.signal,
          cache: "no-store",
        }),
        apiJson<Checkout[]>("/api/checkout/history?limit=5&skip=0", {
          signal: controller.signal,
          cache: "no-store",
        }),
      ]);

      if (controller.signal.aborted) return;

      let hasWarning = false;
      if (prescriptionResult.status === "fulfilled" && Array.isArray(prescriptionResult.value)) {
        setPrescriptions(prescriptionResult.value);
      } else {
        setPrescriptions(null);
        hasWarning = true;
      }

      if (checkoutResult.status === "fulfilled" && Array.isArray(checkoutResult.value)) {
        const tracked = await Promise.all(
          checkoutResult.value.slice(0, 5).map(async (checkout): Promise<TrackedCheckout> => {
            try {
              const tracking = await apiJson<{ orders?: PharmacyOrder[] }>(
                `/api/checkout/${encodeURIComponent(checkout.checkout_reference)}/tracking`,
                { signal: controller.signal, cache: "no-store" },
              );
              return {
                ...checkout,
                orders: Array.isArray(tracking.orders) ? tracking.orders : [],
              };
            } catch {
              return { ...checkout, orders: null };
            }
          }),
        );

        if (controller.signal.aborted) return;
        setCheckouts(tracked);
        if (tracked.some((checkout) => checkout.orders === null)) hasWarning = true;
      } else {
        setCheckouts(null);
        hasWarning = true;
      }

      if (controller.signal.aborted) return;
      setActivityWarning(hasWarning);
      setActivityLoading(false);
    }

    void loadRecentActivity();
    return () => controller.abort();
  }, []);

  const sortedRecords = useMemo(
    () => [...records].sort(
      (left, right) => (safeTimestamp(right.date) ?? 0) - (safeTimestamp(left.date) ?? 0),
    ),
    [records],
  );

  const now = Date.now();
  const screenings: AreaSummary[] = [
    createCoreAreaSummary(sortedRecords, "kidney", now),
    createCoreAreaSummary(sortedRecords, "diabetes", now),
    createImageAreaSummary(sortedRecords, "skin", now),
    createCoreAreaSummary(sortedRecords, "heart", now),
    createCoreAreaSummary(sortedRecords, "anemia", now),
    createImageAreaSummary(sortedRecords, "bone", now),
  ];

  const recentValidCount = screenings.filter((screening) => screening.validRecent).length;
  const clinicalReviewCount = screenings.filter((screening) => REVIEW_STATUSES.has(screening.status)).length;
  const attentionItems = screenings.filter(
    (screening) => REVIEW_STATUSES.has(screening.status) || screening.status === "inconclusive",
  );
  const latestAssessment = sortedRecords[0];
  const medicalRecords = sortedRecords.filter(isConfirmedLabRecord);
  const firstName = name?.trim().split(/\s+/)[0] || "";

  const sortedPrescriptions = useMemo(
    () => prescriptions ? [...prescriptions].sort(
      (left, right) => (safeTimestamp(right.created_at) ?? 0) - (safeTimestamp(left.created_at) ?? 0),
    ) : null,
    [prescriptions],
  );
  const sortedCheckouts = useMemo(
    () => checkouts ? [...checkouts].sort(
      (left, right) => (safeTimestamp(right.created_at) ?? 0) - (safeTimestamp(left.created_at) ?? 0),
    ) : null,
    [checkouts],
  );

  const activity = useMemo(() => {
    const items: ActivityItem[] = [];

    for (const record of sortedRecords) {
      const timestamp = safeTimestamp(record.date);
      if (timestamp === undefined) continue;
      const isLabRecord = isConfirmedLabRecord(record);
      items.push({
        id: `${isLabRecord ? "record" : "assessment"}:${record.id}`,
        kind: isLabRecord ? "record" : "assessment",
        title: isLabRecord ? "Laboratory record saved" : (record.condition || "Assessment completed"),
        description: isLabRecord
          ? "Confirmed laboratory measurements saved to your records"
          : `${categoryDescription(record.type)} · Result saved`,
        date: record.date,
        timestamp,
      });
    }

    for (const prescription of sortedPrescriptions ?? []) {
      const timestamp = safeTimestamp(prescription.created_at);
      if (timestamp === undefined) continue;
      items.push({
        id: `prescription:${prescription.prescription_id}`,
        kind: "prescription",
        title: prescription.file?.original_name?.trim() || "Prescription uploaded",
        description: `Prescription · ${humanize(prescription.status) || "Status unavailable"}`,
        date: prescription.created_at,
        timestamp,
      });
    }

    for (const checkout of sortedCheckouts ?? []) {
      const timestamp = safeTimestamp(checkout.created_at);
      if (timestamp === undefined) continue;
      if (!checkout.orders?.length) {
        items.push({
          id: `order:${checkout.checkout_reference}`,
          kind: "order",
          title: "Pharmacy order placed",
          description: checkout.orders === null
            ? `Tracking unavailable · ${checkout.checkout_reference}`
            : `Checkout ${checkout.checkout_reference}`,
          date: checkout.created_at,
          timestamp,
        });
        continue;
      }

      for (const order of checkout.orders) {
        items.push({
          id: `order:${order.order_reference}`,
          kind: "order",
          title: order.pharmacy_name ? `${order.pharmacy_name} order` : "Pharmacy order",
          description: `${humanize(order.status) || "Status unavailable"} · ${checkout.checkout_reference}`,
          date: checkout.created_at,
          timestamp,
        });
      }
    }

    return items.sort((left, right) => right.timestamp - left.timestamp).slice(0, 8);
  }, [sortedRecords, sortedPrescriptions, sortedCheckouts]);

  const latestPrescription = sortedPrescriptions?.[0];
  const latestCheckout = sortedCheckouts?.[0];
  const latestTrackedOrder = latestCheckout?.orders?.[0];

  return (
    <div className={styles.dashboard}>
      <section className={styles.welcome} aria-labelledby="patient-welcome-heading">
        <div className={styles.welcomeCopy}>
          <span className={styles.demoLabel}>YOUR PATIENT WORKSPACE</span>
          <h2 id="patient-welcome-heading">{firstName ? `Welcome back, ${firstName}` : "Welcome to your health dashboard"}</h2>
          <p>
            Your health information, recent screening results and care documents are brought
            together here, so you can review what has been recorded and what may need follow-up.
          </p>
          <span className={styles.welcomeFootnote}>
            <ShieldCheck aria-hidden="true" /> Your personal health information is private.
          </span>
        </div>
        <div className={styles.welcomeMascot}>
          <MediPet pose="welcome" size={190} />
        </div>
      </section>

      <section className={styles.metricsGrid} aria-label="Patient dashboard summary">
        <article className={styles.metricCard}>
          <span className={styles.metricIcon}><HeartPulse aria-hidden="true" /></span>
          <div>
            <span className={styles.metricLabel}>Recent screening areas</span>
            <strong className={styles.metricValue}>{loading ? "—" : `${recentValidCount} / 6`}</strong>
            <small className={styles.metricHint}>With valid results in the past {RECENCY_DAYS} days</small>
          </div>
        </article>

        <article className={styles.metricCard}>
          <span className={styles.metricIcon} data-tone="amber"><AlertCircle aria-hidden="true" /></span>
          <div>
            <span className={styles.metricLabel}>Results requiring clinical review</span>
            <strong className={styles.metricValue}>{loading ? "—" : clinicalReviewCount}</strong>
            <small className={styles.metricHint}>Based on recorded screening labels</small>
          </div>
        </article>

        <article className={styles.metricCard}>
          <span className={styles.metricIcon} data-tone="blue"><CalendarDays aria-hidden="true" /></span>
          <div className={styles.metricTextValue}>
            <span className={styles.metricLabel}>Latest assessment</span>
            <strong className={styles.metricValue}>{loading ? "Loading…" : latestAssessment?.condition || "No assessments yet"}</strong>
            <small className={styles.metricHint}>{loading ? "" : latestAssessment ? formatDate(latestAssessment.date) : "Your completed assessments will appear here"}</small>
          </div>
        </article>

        <article className={styles.metricCard}>
          <span className={styles.metricIcon} data-tone="lavender"><FileText aria-hidden="true" /></span>
          <div>
            <span className={styles.metricLabel}>Medical records</span>
            <strong className={styles.metricValue}>{loading ? "Loading…" : medicalRecords.length ? `${medicalRecords.length} saved` : "No records yet"}</strong>
            <small className={styles.metricHint}>Confirmed laboratory records</small>
          </div>
        </article>
      </section>

      {attentionItems.length > 0 && !loading && (
        <section className={`${styles.card} ${styles.attention}`} aria-labelledby="attention-heading">
          <header className={styles.sectionHeader}>
            <div>
              <span className={styles.eyebrow}>FOLLOW-UP</span>
              <h2 id="attention-heading">Needs your attention</h2>
              <p>These items are based on results actually saved in your patient history.</p>
            </div>
            <AlertCircle aria-hidden="true" />
          </header>

          <div className={styles.attentionList}>
            {attentionItems.map((screening) => {
              const record = screening.record;
              if (!record) return null;
              const isClinicalReview = REVIEW_STATUSES.has(screening.status);
              return (
                <article className={styles.attentionItem} key={`${screening.category}:${record.id}`}>
                  <span className={styles.attentionIcon}>
                    <AlertCircle aria-hidden="true" />
                  </span>
                  <div className={styles.attentionCopy}>
                    <strong>
                      {AREA_LABELS[screening.category]} · {statusText(screening.status)}
                    </strong>
                    <p>
                      {getRecommendation(record) ?? (isClinicalReview
                        ? "Open the saved result to review its recorded findings and recommendations."
                        : "This result was marked inconclusive. Review the saved information before relying on it.")}
                    </p>
                  </div>
                  <Link
                    href={`/dashboard/assessments#${encodeURIComponent(record.id)}`}
                    className={styles.attentionAction}
                  >
                    Review result <ArrowUpRight aria-hidden="true" />
                  </Link>
                </article>
              );
            })}
          </div>
        </section>
      )}

      <section className={`${styles.card} ${styles.healthOverview}`} aria-labelledby="health-overview-heading">
        <header className={styles.sectionHeader}>
          <div>
            <span className={styles.eyebrow}>PERSONALIZED HEALTH OVERVIEW</span>
            <h2 id="health-overview-heading">Health at a glance</h2>
            <p>
              The latest recorded result for each screening area. Older results remain visible but are marked outdated.
            </p>
          </div>
          <span className={styles.privateBadge}><ShieldCheck aria-hidden="true" /> Patient records</span>
        </header>

        <div className={styles.screeningGrid}>
          {screenings.map((screening) => {
            const date = screening.record?.date;
            const resultFinding = screening.category === "skin" || screening.category === "bone"
              ? screening.finding
              : undefined;
            return (
              <article
                className={styles.screeningCard}
                data-status={screening.status}
                key={screening.category}
              >
                <span className={styles.screeningIcon}>
                  {screening.validRecent ? <CheckCircle2 aria-hidden="true" /> : <CalendarDays aria-hidden="true" />}
                </span>
                <div className={styles.screeningContent}>
                  <strong>{AREA_LABELS[screening.category]}</strong>
                  <span className={styles.screeningStatus}>{loading ? "Loading…" : statusText(screening.status)}</span>
                  <small>{loading ? "" : date ? formatDate(date) : "No assessment date"}</small>
                  {resultFinding && screening.status === "result-available" && !loading && (
                    <small className={styles.screeningFinding}>Recorded finding: {resultFinding}</small>
                  )}
                </div>
              </article>
            );
          })}
        </div>

        <p className={styles.safetyNote}>
          <AlertCircle aria-hidden="true" />
          Screening coverage describes the availability of recent recorded results. It is not an overall health score or a medical diagnosis.
        </p>
      </section>

      <section className={`${styles.card} ${styles.activitySection}`} aria-labelledby="recent-activity-heading">
        <header className={styles.sectionHeader}>
          <div>
            <span className={styles.eyebrow}>YOUR HEALTH JOURNEY</span>
            <h2 id="recent-activity-heading">Recent activity</h2>
            <p>Assessments, saved laboratory records, prescriptions and pharmacy orders.</p>
          </div>
          <Activity aria-hidden="true" />
        </header>

        {activityLoading ? (
          <p className={styles.activityEmpty} role="status">Loading recent activity…</p>
        ) : activity.length ? (
          <ol className={styles.activityList}>
            {activity.map((item) => (
              <li className={styles.activityItem} key={item.id}>
                <span className={styles.activityIcon} data-kind={item.kind}>
                  <ActivityIcon kind={item.kind} />
                </span>
                <div className={styles.activityCopy}>
                  <strong>{item.title}</strong>
                  <span>{item.description}</span>
                </div>
                <time dateTime={item.date}>{activityDate(item.date)}</time>
              </li>
            ))}
          </ol>
        ) : (
          <p className={styles.activityEmpty}>
            No recent activity has been recorded yet. Completed assessments, prescriptions and pharmacy orders will appear here.
          </p>
        )}

        {activityWarning && !activityLoading && (
          <p className={styles.activityWarning} role="status">
            Some pharmacy or prescription activity could not be loaded. The timeline may be incomplete.
          </p>
        )}
      </section>

      <section className={styles.recordsSection} aria-labelledby="records-heading">
        <header className={styles.sectionHeader}>
          <div>
            <span className={styles.eyebrow}>YOUR DOCUMENTS & ORDERS</span>
            <h2 id="records-heading">Records and prescriptions</h2>
            <p>Open each area to manage the information already linked to your account.</p>
          </div>
        </header>

        <div className={styles.previewGrid}>
          <Link href="/dashboard/medical-history" className={styles.previewCard}>
            <span className={styles.previewIcon}><FolderOpen aria-hidden="true" /></span>
            <span className={styles.previewCopy}>
              <strong>Medical records</strong>
              <small>
                {loading ? "Loading records…" : medicalRecords.length
                  ? `${medicalRecords.length} confirmed laboratory ${medicalRecords.length === 1 ? "record" : "records"}`
                  : "No saved laboratory records yet"}
              </small>
            </span>
            <ArrowUpRight aria-hidden="true" />
          </Link>

          <Link href="/dashboard/prescriptions" className={styles.previewCard}>
            <span className={styles.previewIcon} data-tone="lavender"><Pill aria-hidden="true" /></span>
            <span className={styles.previewCopy}>
              <strong>Prescriptions</strong>
              <small>
                {activityLoading ? "Loading prescriptions…" : sortedPrescriptions === null
                  ? "Prescription history unavailable"
                  : sortedPrescriptions.length
                    ? `${sortedPrescriptions.length} uploaded · ${latestPrescription?.file?.original_name || humanize(latestPrescription?.status)}`
                    : "No prescriptions uploaded yet"}
              </small>
            </span>
            <ArrowUpRight aria-hidden="true" />
          </Link>

          <Link href="/dashboard/orders" className={styles.previewCard}>
            <span className={styles.previewIcon} data-tone="peach"><Package aria-hidden="true" /></span>
            <span className={styles.previewCopy}>
              <strong>Pharmacy orders & saved products</strong>
              <small>
                {activityLoading ? "Loading orders…" : sortedCheckouts === null
                  ? "Order history unavailable"
                  : sortedCheckouts.length
                    ? `${sortedCheckouts.length} recent ${sortedCheckouts.length === 1 ? "checkout" : "checkouts"} · ${latestTrackedOrder ? humanize(latestTrackedOrder.status) : "Track your orders"}`
                    : "No pharmacy orders yet"}
              </small>
            </span>
            <ArrowUpRight aria-hidden="true" />
          </Link>
        </div>
      </section>

      <p className={styles.privacyNote}>
        <ShieldCheck aria-hidden="true" />
        This overview uses records returned for the authenticated patient. Missing or unavailable results are never treated as low risk.
      </p>
    </div>
  );
}
