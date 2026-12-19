
"use client";

import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Bone,
  Droplets,
  HeartPulse,
  ScanFace,
  TestTube,
} from "lucide-react";

import { useLanguage } from "@/lib/i18n";
import { useDashboardData } from "@/components/patient-dashboard/dashboard-data-provider";

import {
  createScreeningSummary,
  formatDate,
  getScreeningCoverage,
  statusLabel,
  SUPPORTED_CATEGORIES,
  type SupportedCategory,
  type ScreeningSummary,
} from "@/lib/patient-dashboard/health";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

const details: Record<
  SupportedCategory,
  {
    title: string;
    description: string;
    href: string;
    icon: typeof HeartPulse;
  }
> = {
  kidney: {
    title: "Kidney Risk",
    description: "Review kidney-related screening inputs and saved results.",
    href: "/kidney-prediction",
    icon: Activity,
  },
  diabetes: {
    title: "Diabetes Risk",
    description: "Review confirmed laboratory measurements and diabetes screening results.",
    href: "/diabetes-prediction",
    icon: Droplets,
  },
  skin: {
    title: "Skin Analysis",
    description: "Open the skin image screening tool and previous saved results.",
    href: "/skin-checker",
    icon: ScanFace,
  },
  heart: {
    title: "Heart Assessment",
    description: "Review heart assessment information and saved risk labels.",
    href: "/heart-assessment",
    icon: HeartPulse,
  },
  anemia: {
    title: "Anemia Prediction",
    description: "Review blood parameter screening information.",
    href: "/anemia-prediction",
    icon: TestTube,
  },
  bone: {
    title: "Bone Screening",
    description: "Review X-ray fracture screening information.",
    href: "/x-ray",
    icon: Bone,
  },
};

function Status({ screening }: { screening: ScreeningSummary }) {
  const { t } = useLanguage();

  const elevated = [
    "very high",
    "high",
    "moderate",
    "clinical-review",
  ].includes(screening.status);

  const reassuring = [
    "low",
    "very low",
    "below-threshold",
  ].includes(screening.status);

  return (
    <Badge
      variant={
        elevated
          ? "destructive"
          : reassuring
            ? "default"
            : "secondary"
      }
    >
      {t(statusLabel(screening.status))}
    </Badge>
  );
}

export default function ScreeningsPage() {
  const { language, locale, t } = useLanguage();
  const { records, loading } = useDashboardData();

  const summaries = SUPPORTED_CATEGORIES.map((category) =>
    createScreeningSummary(records, category)
  );

  const coverage = getScreeningCoverage(summaries);

  const formatLocalizedDate = (
    value: Parameters<typeof formatDate>[0]
  ) => {
    if (language !== "ar" || !value) {
      return t(formatDate(value));
    }

    const date = new Date(String(value));

    if (Number.isNaN(date.getTime())) {
      return t(formatDate(value));
    }

    return new Intl.DateTimeFormat(locale, {
      year: "numeric",
      month: "short",
      day: "numeric",
    }).format(date);
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-emerald-700">
          {t("Screening centre")}
        </p>

        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[#082C52]">
          {t("Health assessments")}
        </h1>

        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
          {t("Explore each screening area and open its latest saved result. Categories without a recent result remain clearly marked.")}
        </p>
      </div>

      {loading && !records.length ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton
              key={index}
              className="h-48 rounded-2xl"
            />
          ))}
        </div>
      ) : (
        <Card className="rounded-2xl border-slate-200 shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg text-[#082C52]">
              {t("Your screening areas")}
            </CardTitle>

            <CardDescription>
              {loading
                ? t("Loading saved assessments…")
                : t(
                    "{coverage} of {total} areas have a recent saved result.",
                    {
                      coverage: String(coverage),
                      total: String(summaries.length),
                    }
                  )}
            </CardDescription>
          </CardHeader>

          <CardContent className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {summaries.map((screening) => {
              const item = details[screening.category];
              const Icon = item.icon;

              const href = screening.record
                ? `/dashboard/assessments#${encodeURIComponent(screening.record.id)}`
                : item.href;

              return (
                <article
                  key={screening.category}
                  className="flex min-h-48 flex-col rounded-xl border border-slate-200 bg-white p-4 transition hover:border-emerald-200 hover:shadow-sm"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="grid size-11 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
                      <Icon className="size-5" />
                    </span>

                    <Status screening={screening} />
                  </div>

                  <h2 className="mt-4 font-semibold text-[#082C52]">
                    {t(item.title)}
                  </h2>

                  <p className="mt-1 flex-1 text-xs leading-5 text-slate-500">
                    {screening.record
                      ? t("Latest saved result: {date}", {
                          date: formatLocalizedDate(
                            screening.record.date
                          ),
                        })
                      : t(item.description)}
                  </p>

                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    className="mt-4 w-full justify-between rounded-lg"
                  >
                    <Link href={href}>
                      {screening.record
                        ? t("Review saved result")
                        : t("Start assessment")}

                      <ArrowRight
                        data-icon="inline-end"
                        className={
                          language === "ar"
                            ? "rotate-180"
                            : undefined
                        }
                      />
                    </Link>
                  </Button>
                </article>
              );
            })}
          </CardContent>
        </Card>
      )}

      <p className="text-xs leading-5 text-slate-500">
        {t("MediCheck screening tools provide AI-assisted information and do not establish a medical diagnosis. A missing or unavailable result is not interpreted as a low-risk result.")}
      </p>
    </div>
  );
}
