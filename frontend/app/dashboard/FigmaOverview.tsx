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
import { RECENCY_DAYS, riskLabel, SUPPORTED_CATEGORIES, safeTimestamp, formatDate, formatCategory, statusLabel, createScreeningSummary, getRecommendation, needsReview, isLow, getMediContext } from "@/lib/patient-dashboard/health";

import styles from "./figma-overview.module.css";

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

  const currentScreenings = screenings.filter(screening =>
    isLow(screening) || needsReview(screening) || screening.status === "below-threshold"
  );
  const coverage = Math.round(currentScreenings.length / SUPPORTED_CATEGORIES.length * 100);
  const lowRiskCount = currentScreenings.filter(isLow).length;
  const elevatedScreenings = currentScreenings.filter(needsReview);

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
                    {isLow(screening) ? (
                      <CheckCircle2 aria-hidden="true" />
                    ) : needsReview(screening) ? (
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
                  <h2>Your saved reports</h2>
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
                    Review your saved laboratory findings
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
            data-pose={pose}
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
              <span className={styles.mediState}>{pose}</span>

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
                <small>Open saved laboratory reports</small>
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
