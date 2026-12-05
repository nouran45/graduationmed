// FigmaOverview.tsx
"use client";
import { useMediPose } from
  "@/components/patient-dashboard/useMediPose";
import MediPet from "@/components/patient-dashboard/MediPet";
import Image from "next/image";
import Link from "next/link";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  FileText,
  FolderOpen,
  HeartPulse,
  Map,
  Package,
  Pill,
  ShieldCheck,
} from "lucide-react";

import type { Assessment } from "@/lib/patient-dashboard/api";
import { riskLabel } from "@/lib/patient-dashboard/health";

import styles from "./figma-overview.module.css";

type SupportedCategory = "heart" | "diabetes" | "kidney" | "anemia";
type RecordedRisk = "low" | "moderate" | "high";
type ScreeningStatus =
  | RecordedRisk
  | "below-threshold"
  | "clinical-review"
  | "inconclusive"
  | "not-assessed"
  | "outdated"
  | "unavailable";

interface ScreeningSummary {
  category: SupportedCategory;
  status: ScreeningStatus;
  record?: Assessment;
  timestamp?: number;
}

const SUPPORTED_CATEGORIES: SupportedCategory[] = [
  "heart",
  "diabetes",
  "kidney",
  "anemia",
];

const RECENCY_DAYS = 30;
const RECENCY_WINDOW = RECENCY_DAYS * 24 * 60 * 60 * 1000;

const services = [
  {
    title: "Heart",
    description: "Explore your heart disease risk.",
    href: "/heart-assessment",
    image: "/assets/dad89.svg",
    tone: "rose",
  },
  {
    title: "Diabetes",
    description: "Review your diabetes risk.",
    href: "/diabetes-prediction",
    image: "/assets/1e4e3.svg",
    tone: "lavender",
  },
  {
    title: "Kidney",
    description: "Explore your kidney disease risk.",
    href: "/kidney-prediction",
    image: "/assets/0c25e.svg",
    tone: "sage",
  },
  {
    title: "Anemia",
    description: "Review blood-work screening inputs.",
    href: "/anemia-prediction",
    image: null,
    tone: "blue",
  },
  {
    title: "Skin",
    description: "Check a skin photo.",
    href: "/skin-checker",
    image: "/assets/cb675.svg",
    tone: "peach",
  },
  {
    title: "Bones",
    description: "Screen an X-ray for fracture signs.",
    href: "/x-ray",
    image: "/assets/623d7.svg",
    tone: "sand",
  },
] as const;

function normalizeCategory(type: string): SupportedCategory | null {
  const normalized = type.trim().toLowerCase().replaceAll("-", "_");

  if (normalized.includes("heart")) return "heart";
  if (normalized.includes("diabetes")) return "diabetes";
  if (normalized.includes("kidney") || normalized.includes("ckd")) {
    return "kidney";
  }
  if (normalized.includes("anemia") || normalized.includes("anaemia")) {
    return "anemia";
  }

  return null;
}

function safeTimestamp(date: string | undefined): number | undefined {
  if (!date) return undefined;

  const timestamp = Date.parse(date);
  return Number.isFinite(timestamp) ? timestamp : undefined;
}

function formatDate(date: string | undefined): string {
  const timestamp = safeTimestamp(date);

  if (!timestamp) return "Date not recorded";

  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(timestamp));
}

function formatCategory(category: string): string {
  return category
    .replaceAll("_", " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function statusLabel(status: ScreeningStatus): string {
  const labels: Record<ScreeningStatus, string> = {
    low: "Low risk",
    moderate: "Moderate risk",
    high: "High risk",
    "not-assessed": "Not assessed",
    outdated: "Outdated result",
    unavailable: "Result unavailable",
    "below-threshold": "Below screening threshold",
    "clinical-review": "Clinical review needed",
    "inconclusive": "Inconclusive result",
  };

  return labels[status];
}

function createScreeningSummary(
  records: Assessment[],
  category: SupportedCategory,
  now: number,
): ScreeningSummary {
  const matchingRecords = records
    .filter((record) => normalizeCategory(record.type) === category)
    .map((record) => ({
      record,
      timestamp: safeTimestamp(record.date),
    }))
    .sort((left, right) => (right.timestamp ?? 0) - (left.timestamp ?? 0));

  const latest = matchingRecords[0];

  if (!latest) {
    return {
      category,
      status: "not-assessed",
    };
  }

  if (!latest.timestamp) {
    return {
      category,
      status: "unavailable",
      record: latest.record,
    };
  }

  const age = now - latest.timestamp;

  if (age < 0 || age > RECENCY_WINDOW) {
    return {
      category,
      status: "outdated",
      record: latest.record,
      timestamp: latest.timestamp,
    };
  }
  if (category === "diabetes") {
  const prediction = latest.record.prediction;

  let status: ScreeningStatus = "unavailable";

  if (
    prediction?.schema_version === "diabetes-v2" &&
    prediction.confirmed === true &&
    prediction.success !== false
  ) {
    const result = String(
      prediction.status ?? ""
    ).toLowerCase();

    if (result.startsWith("below")) {
      status = "below-threshold";
    } else if (
      result.includes("clinical review") ||
      result.startsWith("within") ||
      result.startsWith("at or above") ||
      result.startsWith("abnormal") ||
      result.startsWith("low glucose") ||
      result.startsWith("different findings")
    ) {
      status = "clinical-review";
    } else if (
      result.includes("insufficient")
    ) {
      status = "inconclusive";
    }
  }

  return {
    category,
    status,
    record: latest.record,
    timestamp: latest.timestamp,
  };
}
  const risk = riskLabel(latest.record);

  if (risk !== "low" && risk !== "moderate" && risk !== "high") {
    return {
      category,
      status: "unavailable",
      record: latest.record,
      timestamp: latest.timestamp,
    };
  }

  return {
    category,
    status: risk,
    record: latest.record,
    timestamp: latest.timestamp,
  };
}

function getRecommendation(record: Assessment | undefined): string | null {
  if (!record?.recommendations?.length) return null;
  return record.recommendations[0];
}

function getMediContext(screenings: ScreeningSummary[]) {
  const high = screenings.find((screening) => screening.status === "high");
  const moderate = screenings.find(
    (screening) => screening.status === "moderate",
  );
  const priority = high ?? moderate;

  if (priority) {
    return {
      pose: "caring",
      image: "/images/medi/caring.png",
      title: "A result deserves attention",
      message: `Your recent ${formatCategory(
        priority.category,
      )} screening has a recorded ${priority.status}-risk label. Review the saved result and its recorded recommendations.`,
      action: "Review assessment history",
      href: "/dashboard/assessments",
      explanation:
        "An explicitly recorded elevated-risk result takes priority over routine dashboard states. Low-risk findings never cancel it.",
    };
  }

  const valid = screenings.filter(
    (screening) =>
      screening.status === "low" ||
      screening.status === "moderate" ||
      screening.status === "high",
  );

  if (valid.length > 0 && valid.every((item) => item.status === "low")) {
    return {
      pose: "idle",
      image: "/images/medi/idle.png",
      title: "Keep following your care plan",
      message:
        "Your available recent supported screenings have low-risk labels. Continue following the recommendations saved with your results.",
      action: "Review recent results",
      href: "/dashboard/assessments",
      explanation:
        "This message uses only explicit recent risk labels. It does not describe your overall health or provide a diagnosis.",
    };
  }

  return {
    pose: "idle",
    image: "/images/medi/idle.png",
    title: "Your health history is here",
    message:
      "Review your saved assessments and medical records whenever you need them. Missing information is never interpreted as a low-risk result.",
    action: "Open medical records",
    href: "/dashboard/medical-history",
    explanation:
      "There is not enough valid recent supported screening information to select a health-related response.",
  };
}

function AssessmentRow({ record }: { record: Assessment }) {
  const risk = riskLabel(record);

  return (
    <article className={styles.assessmentRow}>
      <span className={styles.assessmentIcon}>
        <Activity aria-hidden="true" />
      </span>

      <div className={styles.assessmentTitle}>
        <strong>{record.condition || "Saved assessment"}</strong>
        <small>
          {formatCategory(
            record.type === "unknown" ? "Saved assessment" : record.type,
          )}
        </small>
      </div>

      <time>{formatDate(record.date)}</time>

      {risk ? (
        <span className={styles.statusBadge} data-status={risk}>
          {statusLabel(risk)}
        </span>
      ) : (
        <span className={styles.statusBadge} data-status="unavailable">
          Recorded result
        </span>
      )}

      <Link
        href={`/dashboard/assessments#${encodeURIComponent(record.id)}`}
        className={styles.rowAction}
      >
        Review
        <ChevronRight aria-hidden="true" />
      </Link>
    </article>
  );
}

export default function FigmaOverview({
  records,
  name,
}: {
  records: Assessment[];
  name: string;
}) {
  const sortedRecords = [...records].sort(
    (left, right) =>
      (safeTimestamp(right.date) ?? 0) - (safeTimestamp(left.date) ?? 0),
  );

  const now = Date.now();

  const screenings = SUPPORTED_CATEGORIES.map((category) =>
    createScreeningSummary(sortedRecords, category, now),
  );

    const currentScreenings = screenings.filter(
      (screening) =>
        screening.status === "low" ||
        screening.status === "moderate" ||
        screening.status === "high" ||
        screening.status === "below-threshold" ||
        screening.status === "clinical-review"
    );

  const coverage = Math.round(
    (currentScreenings.length / SUPPORTED_CATEGORIES.length) * 100,
  );

  const lowRiskCount = currentScreenings.filter(
    (screening) => screening.status === "low",
  ).length;

  const elevatedScreenings = currentScreenings.filter(
    (screening) =>
      screening.status === "moderate" ||
      screening.status === "high" ||
      screening.status === "clinical-review"
  );

  const missingCount = screenings.length - currentScreenings.length;

  const latestTimestamp = currentScreenings
    .map((screening) => screening.timestamp)
    .filter((timestamp): timestamp is number => Boolean(timestamp))
    .sort((left, right) => right - left)[0];

  const medi = getMediContext(screenings);
  const { pose, greet } = useMediPose({
  needsReview: elevatedScreenings.length > 0,
});
  const recentRecords = sortedRecords.slice(0, 5);
  const firstName = name?.trim().split(/\s+/)[0] || "there";

  return (
    <div className={styles.dashboard}>
      <section className={styles.welcome}>
        <div>
          <span className={styles.demoLabel}>YOUR PATIENT WORKSPACE</span>

          <h2>Welcome back, {firstName}</h2>

          <p>
            Your recent results, recorded recommendations and medical documents
            are organized here.
          </p>
        </div>

        <div className={styles.welcomeActions}>
          <Link
            href="/dashboard/assessments"
            className={styles.primaryAction}
          >
            Review assessment history
            <ArrowRight aria-hidden="true" />
          </Link>

          <Link
            href="/dashboard/medical-history"
            className={styles.secondaryAction}
          >
            Open medical records
          </Link>
        </div>
      </section>

      <div className={styles.dashboardColumns}>
        <div className={styles.primaryColumn}>
          <section
            className={`${styles.card} ${styles.healthOverview}`}
            aria-labelledby="health-overview-heading"
          >
            <header className={styles.sectionHeader}>
              <div>
                <span className={styles.eyebrow}>
                  PERSONALIZED HEALTH OVERVIEW
                </span>

                <h2 id="health-overview-heading">
                  Your screening information
                </h2>

                <p>
                  Based only on valid supported results recorded during the past
                  {` ${RECENCY_DAYS} `}days.
                </p>
              </div>

              <span className={styles.privateBadge}>
                <ShieldCheck aria-hidden="true" />
                Personal records
              </span>
            </header>

            <div className={styles.healthSummary}>
              <div className={styles.coveragePanel}>
                <div
                  className={styles.coverageRing}
                  style={
                    {
                      "--coverage": `${coverage * 3.6}deg`,
                    } as React.CSSProperties
                  }
                >
                  <div>
                    <strong>{coverage}%</strong>
                    <span>coverage</span>
                  </div>
                </div>

                <div>
                  <h3>Screening coverage</h3>

                  <p>
                    <strong>{currentScreenings.length} of 4</strong> supported
                    categories have valid recent results.
                  </p>

                  <small>
                    Coverage measures available screening information. It is not
                    an overall health score.
                  </small>
                </div>
              </div>

              <div className={styles.healthMetrics}>
                <div>
                  <strong>{lowRiskCount}</strong>
                  <span>Low-risk findings</span>
                </div>

                <div>
                  <strong>{elevatedScreenings.length}</strong>
                  <span>Results to review</span>
                </div>

                <div>
                  <strong>{missingCount}</strong>
                  <span>Missing or outdated</span>
                </div>

                <div>
                  <strong>
                    {latestTimestamp
                      ? formatDate(new Date(latestTimestamp).toISOString())
                      : "Unavailable"}
                  </strong>
                  <span>Latest supported result</span>
                </div>
              </div>
            </div>

            <div className={styles.screeningGrid}>
              {screenings.map((screening) => (
                <article
                  className={styles.screeningCard}
                  data-status={screening.status}
                  key={screening.category}
                >
                  <span className={styles.screeningIcon}>
                    {screening.status === "low" ? (
                      <CheckCircle2 aria-hidden="true" />
                    ) : screening.status === "moderate" ||
                      screening.status === "high" ? (
                      <AlertCircle aria-hidden="true" />
                    ) : (
                      <CalendarDays aria-hidden="true" />
                    )}
                  </span>

                  <div>
                    <strong>{formatCategory(screening.category)}</strong>

                    <span>{statusLabel(screening.status)}</span>

                    <small>{formatDate(screening.record?.date)}</small>
                  </div>

                  {screening.record ? (
                    <Link
                      href={`/dashboard/assessments#${encodeURIComponent(
                        screening.record.id,
                      )}`}
                      aria-label={`Review ${screening.category} result`}
                    >
                      <ChevronRight aria-hidden="true" />
                    </Link>
                  ) : (
                    <span className={styles.disabledAction}>
                      <ChevronRight aria-hidden="true" />
                    </span>
                  )}
                </article>
              ))}
            </div>

            <p className={styles.safetyNote}>
              <AlertCircle aria-hidden="true" />
              AI-assisted screenings are not medical diagnoses. Review your
              actual saved results and recorded recommendations with an
              appropriate healthcare professional.
            </p>
          </section>

          <section className={`${styles.card} ${styles.findings}`}>
            <header className={styles.sectionHeader}>
              <div>
                <span className={styles.eyebrow}>IMPORTANT FINDINGS</span>
                <h2>Follow-up overview</h2>
              </div>

              <ShieldCheck aria-hidden="true" />
            </header>

            {elevatedScreenings.length ? (
              elevatedScreenings.map((screening) => (
                <article
                  className={styles.finding}
                  data-status={screening.status}
                  key={screening.category}
                >
                  <span>
                    <AlertCircle aria-hidden="true" />
                  </span>

                  <div>
                    <strong>
                      {formatCategory(screening.category)} screening ·{" "}
                      {statusLabel(screening.status)}
                    </strong>

                    <p>
                      {getRecommendation(screening.record) ??
                        "Open the saved result to review its recorded recommendations."}
                    </p>
                  </div>

                  <Link
                    href={`/dashboard/assessments#${encodeURIComponent(
                      screening.record?.id ?? screening.category,
                    )}`}
                  >
                    Review result
                  </Link>
                </article>
              ))
            ) : (
              <article className={styles.finding} data-status="neutral">
                <span>
                  <CheckCircle2 aria-hidden="true" />
                </span>

                <div>
                  <strong>
                    No elevated-risk labels in current supported records
                  </strong>

                  <p>
                    This does not describe your overall health. Continue
                    following the recommendations recorded with your results.
                  </p>
                </div>
              </article>
            )}
          </section>

          <section
            className={`${styles.card} ${styles.assessmentHistory}`}
          >
            <header className={styles.sectionHeader}>
              <div>
                <span className={styles.eyebrow}>RECORDED HISTORY</span>
                <h2>Recent assessments</h2>
                <p>
                  Review previous dates, recorded labels and saved results.
                </p>
              </div>

              <Link
                href="/dashboard/assessments"
                className={styles.textAction}
              >
                View complete history
                <ArrowRight aria-hidden="true" />
              </Link>
            </header>

            {recentRecords.length ? (
              <div className={styles.assessmentList}>
                {recentRecords.map((record) => (
                  <AssessmentRow record={record} key={record.id} />
                ))}
              </div>
            ) : (
              <div className={styles.emptyState}>
                <ClipboardList aria-hidden="true" />
                <h3>No assessments recorded yet</h3>
                <p>
                  Completed screening records will appear here when they become
                  available.
                </p>
              </div>
            )}
          </section>

          <div className={styles.informationGrid}>
            <section className={`${styles.card} ${styles.summaryPanel}`}>
              <header className={styles.sectionHeader}>
                <div>
                  <span className={styles.eyebrow}>MEDICAL RECORDS</span>
                  <h2>Your saved documents</h2>
                </div>

                <Link
                  href="/dashboard/medical-history"
                  className={styles.textAction}
                >
                  Open records
                  <ArrowRight aria-hidden="true" />
                </Link>
              </header>

              <Link
                href="/dashboard/medical-history"
                className={styles.summaryLink}
              >
                <span className={styles.summaryIcon}>
                  <FolderOpen aria-hidden="true" />
                </span>

                <span>
                  <strong>Medical records</strong>
                  <small>
                    Review patient-specific reports and saved documents
                  </small>
                </span>

                <ChevronRight aria-hidden="true" />
              </Link>

              <Link
                href="/dashboard/activity"
                className={styles.summaryLink}
              >
                <span className={styles.summaryIcon}>
                  <Activity aria-hidden="true" />
                </span>

                <span>
                  <strong>Patient activity</strong>
                  <small>
                    Review recorded health and account activity
                  </small>
                </span>

                <ChevronRight aria-hidden="true" />
              </Link>
            </section>

            <section className={`${styles.card} ${styles.summaryPanel}`}>
              <header className={styles.sectionHeader}>
                <div>
                  <span className={styles.eyebrow}>
                    PRESCRIPTIONS & PHARMACY
                  </span>
                  <h2>Medication activity</h2>
                </div>
              </header>

              <Link
                href="/dashboard/prescriptions"
                className={styles.summaryLink}
              >
                <span className={styles.summaryIcon} data-tone="lavender">
                  <Pill aria-hidden="true" />
                </span>

                <span>
                  <strong>Prescription history</strong>
                  <small>Review uploaded prescription records</small>
                </span>

                <ChevronRight aria-hidden="true" />
              </Link>

              <Link
                href="/dashboard/orders"
                className={styles.summaryLink}
              >
                <span className={styles.summaryIcon} data-tone="peach">
                  <Package aria-hidden="true" />
                </span>

                <span>
                  <strong>Orders and cart</strong>
                  <small>Review your saved cart and pharmacy activity</small>
                </span>

                <ChevronRight aria-hidden="true" />
              </Link>
            </section>
          </div>

          <section className={styles.services}>
            <header className={styles.sectionHeader}>
              <div>
                <span className={styles.eyebrow}>HEALTH SERVICES</span>
                <h2>Start another assessment</h2>
                <p>
                  New assessments remain available when you need them. Results
                  are not diagnoses.
                </p>
              </div>
            </header>

            <div className={styles.serviceGrid}>
              {services.map((service) => (
                <Link
                  className={styles.serviceCard}
                  data-tone={service.tone}
                  href={service.href}
                  key={service.title}
                >
                  {service.image ? (
                    <Image
                      src={service.image}
                      width={52}
                      height={52}
                      alt=""
                    />
                  ) : (
                    <span className={styles.serviceFallback}>
                      <HeartPulse aria-hidden="true" />
                    </span>
                  )}

                  <div>
                    <strong>{service.title}</strong>
                    <p>{service.description}</p>
                  </div>

                  <span>
                    Start assessment
                    <ArrowRight aria-hidden="true" />
                  </span>
                </Link>
              ))}
            </div>
          </section>
        </div>

        <aside className={styles.companionRail}>
          <section
            className={styles.companion}
            data-pose={medi.pose}
            aria-labelledby="medi-heading"
          >
            <span className={styles.eyebrow}>A NOTE FROM MEDI</span>

          <div className={styles.mediStage}>
            <MediPet
              pose={pose}
              size={200}
              onInteract={greet}
            />
          </div>

            <div className={styles.mediCopy}>
              <span className={styles.mediState}>{medi.pose}</span>

              <h2 id="medi-heading">{medi.title}</h2>

              <p>{medi.message}</p>

              <Link href={medi.href} className={styles.textAction}>
                {medi.action}
                <ArrowRight aria-hidden="true" />
              </Link>

              <details className={styles.mediExplanation}>
                <summary>Why this expression?</summary>
                <p>{medi.explanation}</p>
              </details>
            </div>
          </section>

          <section className={`${styles.card} ${styles.quickLinks}`}>
            <header>
              <span className={styles.eyebrow}>QUICK ACCESS</span>
              <h2>Your records</h2>
            </header>

            <Link href="/dashboard/assessments">
              <Activity aria-hidden="true" />
              <span>
                <strong>Assessment history</strong>
                <small>Review previous results</small>
              </span>
              <ChevronRight aria-hidden="true" />
            </Link>

            <Link href="/dashboard/medical-history">
              <FileText aria-hidden="true" />
              <span>
                <strong>Medical records</strong>
                <small>Open saved documents</small>
              </span>
              <ChevronRight aria-hidden="true" />
            </Link>

            <Link href="/dashboard/screenings">
              <Map aria-hidden="true" />
              <span>
                <strong>Screening map</strong>
                <small>Review screening coverage</small>
              </span>
              <ChevronRight aria-hidden="true" />
            </Link>
          </section>

          <p className={styles.privacyNote}>
            <ShieldCheck aria-hidden="true" />
            This dashboard displays records returned for the authenticated
            patient. No demonstration controls or manual health-context
            selectors are shown.
          </p>
        </aside>
      </div>
    </div>
  );
}
