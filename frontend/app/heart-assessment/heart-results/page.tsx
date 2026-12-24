
"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ClipboardCheck,
  Download,
  Heart,
  HeartPulse,
  Info,
  Printer,
  ShieldCheck,
  Stethoscope,
  TrendingDown,
  TrendingUp,
  UserRound,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { SiteHeader } from "@/components/site-header"
import { PageHero } from "@/components/page-hero"
import { HeartPredictionResult } from "@/components/heart-disease-predictor"
import { useLanguage } from "@/lib/i18n"

function CheckList({ items, t }: { items: string[]; t: (text: string) => string }) {
  return (
    <ul className="space-y-4">
      {items.map((item, index) => (
        <li key={index} className="flex items-start gap-3">
          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10">
            <CheckCircle2 className="h-4 w-4 text-primary" />
          </span>
          <span className="text-sm leading-7 text-slate-700">{t(item)}</span>
        </li>
      ))}
    </ul>
  )
}

function translateDiagnosis(
  diagnosis: string,
  t: (text: string, values?: Record<string, string | number>) => string,
) {
  const high = diagnosis.match(
    /^High probability \(([\d.]+)%\) of coronary heart disease detected\. Immediate medical evaluation is strongly recommended\.$/,
  )
  if (high) {
    return t("High probability ({probability}%) of coronary heart disease detected. Immediate medical evaluation is strongly recommended.", {
      probability: high[1],
    })
  }

  const moderate = diagnosis.match(
    /^Moderate-high probability \(([\d.]+)%\) of heart disease\. Medical consultation advised for comprehensive cardiac evaluation\.$/,
  )
  if (moderate) {
    return t("Moderate-high probability ({probability}%) of heart disease. Medical consultation advised for comprehensive cardiac evaluation.", {
      probability: moderate[1],
    })
  }

  const possible = diagnosis.match(
    /^Possible heart disease detected \(([\d.]+)% probability\)\. Further diagnostic testing recommended\.$/,
  )
  if (possible) {
    return t("Possible heart disease detected ({probability}% probability). Further diagnostic testing recommended.", {
      probability: possible[1],
    })
  }

  const low = diagnosis.match(
    /^Low probability of heart disease \(([\d.]+)% confidence negative\)\. Continue preventive cardiac care and regular monitoring\.$/,
  )
  if (low) {
    return t("Low probability of heart disease ({probability}% confidence negative). Continue preventive cardiac care and regular monitoring.", {
      probability: low[1],
    })
  }

  const normal = diagnosis.match(
    /^Cardiac function appears normal \(([\d.]+)% confidence\)\. Maintain heart-healthy lifestyle\.$/,
  )
  if (normal) {
    return t("Cardiac function appears normal ({probability}% confidence). Maintain heart-healthy lifestyle.", {
      probability: normal[1],
    })
  }

  return t(diagnosis)
}

function ProbabilityBar({
  label,
  value,
  color,
  description,
}: {
  label: string
  value: number
  color: "red" | "green"
  description: string
}) {
  const safeValue = Math.min(100, Math.max(0, value))
  const barColor = color === "red" ? "bg-red-500" : "bg-emerald-500"

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-semibold text-slate-700">{label}</span>
        <span className="text-sm font-bold tabular-nums text-slate-900">
          {safeValue.toFixed(1)}%
        </span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full transition-all duration-700 ${barColor}`}
          style={{ width: `${safeValue}%` }}
        />
      </div>
      <p className="text-xs leading-5 text-slate-500">{description}</p>
    </div>
  )
}

function SectionTitle({
  icon: Icon,
  eyebrow,
  title,
  description,
}: {
  icon: React.ElementType
  eyebrow?: string
  title: string
  description?: string
}) {
  return (
    <div className="mb-6">
      <div className="mb-2 flex items-center gap-2 text-primary">
        <Icon className="h-5 w-5" />
        {eyebrow && (
          <span className="text-xs font-bold tracking-wide">{eyebrow}</span>
        )}
      </div>
      <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
        {title}
      </h2>
      {description && (
        <p className="mt-2 text-sm leading-7 text-slate-500">{description}</p>
      )}
    </div>
  )
}

export default function HeartResults() {
  const { t } = useLanguage()
  const router = useRouter()
  const [results, setResults] = useState<HeartPredictionResult | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    const stored = sessionStorage.getItem("heartResults")

    if (stored) {
      try {
        const parsed = JSON.parse(stored)
        setResults(parsed)
      } catch {
        router.replace("/heart-assessment")
      }
    } else {
      router.replace("/heart-assessment")
    }

    setIsLoading(false)
  }, [router])

  const highRisk = results?.prediction === 1

  const probabilityDisease = results
    ? Number(results.probability_disease) * 100
    : 0

  const probabilityNoDisease = results
    ? Number(results.probability_no_disease) * 100
    : 0

  const confidence = results?.confidence != null
    ? Number(results.confidence)
    : null

  const threshold = results?.threshold_used ?? 0.415

  const recommendations = useMemo(() => {
    if (!results) return []

    return Array.isArray(results.recommendations)
      ? results.recommendations
      : []
  }, [results])

  const nextSteps = highRisk
    ? [
      "Schedule an appointment with a heart specialist to review the assessment and your risk factors.",
      "Discuss with your doctor whether additional tests, such as an ECG or exercise test, are appropriate for your situation.",
      "Monitor blood pressure, cholesterol, and blood glucose according to your doctor's guidance.",
      "Follow a balanced diet and suitable physical activity plan after consulting your doctor.",
      "Do not start or stop any medicine based only on this electronic assessment.",
    ]
    : [
      "Keep up with routine checkups and follow your doctor's advice.",
      "Follow a balanced diet and maintain regular physical activity suitable for you.",
      "Monitor blood pressure, cholesterol, and blood glucose regularly.",
      "Avoid smoking and aim for adequate sleep.",
      "Contact a doctor if new symptoms appear or your health changes.",
    ]

  const handlePrint = () => {
    window.print()
  }

  if (isLoading || !results) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="text-center">
          <div className="mx-auto mb-4 h-11 w-11 animate-spin rounded-full border-4 border-primary/20 border-t-primary" />
          <p className="text-sm font-medium text-slate-600">
            {t("Preparing your health report...")}
          </p>
        </div>
      </div>
    )
  }

  const riskColor = highRisk ? "red" : "green"
  const accentText = highRisk ? "text-red-700" : "text-emerald-700"
  const accentBg = highRisk ? "bg-red-50" : "bg-emerald-50"
  const accentBorder = highRisk ? "border-red-200" : "border-emerald-200"

  const riskTitle = highRisk ? t("Elevated risk indicators") : t("Low risk indicators")

  const riskDescription = highRisk
    ? t("The assessment indicates signs that warrant consulting a specialist to evaluate your risk factors more closely.")
    : t("The assessment indicates a lower likelihood based on the information entered. Continue to take care of your heart health.")

  return (
    <div className="min-h-screen bg-[#f7f9fc]">
      <SiteHeader />

      <PageHero
        crumbs={[
          { label: t("Home"), href: "/" },
          { label: t("Heart health assessment"), href: "/heart-assessment" },
          { label: t("Results report") },
        ]}
        badge={t("Health assessment report")}
        title={t("Heart health assessment result")}
        description={t("Review your assessment summary, estimated probabilities, recommendations, and suggested next steps for your heart health.")}
      />

      <main className="container mx-auto max-w-6xl px-4 py-8 sm:py-12">
        {/* Report heading */}
        <div className="mb-6 flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10">
              <HeartPulse className="h-6 w-6 text-primary" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-400">
                {t("SHIFAI HEALTH REPORT")}
              </p>
              <h2 className="mt-1 text-lg font-bold text-slate-900">
                {t("Heart disease risk assessment report")}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {t("Digital report based on the information you entered")}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 print:hidden">
            <Button
              variant="outline"
              onClick={handlePrint}
              className="gap-2 border-slate-200"
            >
              <Printer className="h-4 w-4" />
              {t("Print report")}
            </Button>
            <Button asChild className="gap-2">
              <Link href="/heart-assessment">
                <Activity className="h-4 w-4" />
                {t("New assessment")}
              </Link>
            </Button>
          </div>
        </div>

        {/* Main result */}
        <Card className={`mb-6 overflow-hidden rounded-2xl border ${accentBorder} shadow-sm`}>
          <div className={`h-1.5 w-full ${highRisk ? "bg-red-500" : "bg-emerald-500"}`} />
          <CardContent className="p-6 sm:p-8">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-start gap-4">
                <div className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${accentBg}`}>
                  {highRisk ? (
                    <AlertTriangle className={`h-7 w-7 ${accentText}`} />
                  ) : (
                    <CheckCircle2 className={`h-7 w-7 ${accentText}`} />
                  )}
                </div>

                <div>
                  <p className="mb-2 text-sm font-semibold text-slate-500">
                    {t("Assessment result summary")}
                  </p>
                  <h1 className={`text-2xl font-extrabold sm:text-3xl ${accentText}`}>
                    {riskTitle}
                  </h1>
                  <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-600">
                    {riskDescription}
                  </p>
                  <div className={`mt-4 inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-bold ${accentBg} ${accentText}`}>
                    <span className={`h-2 w-2 rounded-full ${highRisk ? "bg-red-500" : "bg-emerald-500"}`} />
                    {highRisk ? t("Consulting a specialist is recommended") : t("Continue monitoring your health")}
                  </div>
                </div>
              </div>

              <div className={`min-w-[180px] rounded-2xl p-5 text-center ${accentBg}`}>
                <p className="text-xs font-semibold text-slate-500">
                  {t("Estimated probability of heart disease")}
                </p>
                <p className={`mt-2 text-4xl font-extrabold tabular-nums ${accentText}`}>
                  {probabilityDisease.toFixed(1)}%
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  {t("Based on the model result")}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Metrics */}
        <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Card className="rounded-2xl border-slate-200 shadow-sm">
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-50">
                  <TrendingUp className="h-5 w-5 text-red-600" />
                </div>
                <span className="text-xs font-medium text-slate-400">01</span>
              </div>
              <p className="mt-4 text-sm font-medium text-slate-500">
                {t("Probability of heart disease")}
              </p>
              <p className="mt-1 text-3xl font-extrabold text-slate-900 tabular-nums">
                {probabilityDisease.toFixed(1)}%
              </p>
              <p className="mt-2 text-xs leading-5 text-slate-500">
                {t("The probability estimated by the model for indicators associated with heart disease.")}
              </p>
            </CardContent>
          </Card>

          <Card className="rounded-2xl border-slate-200 shadow-sm">
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50">
                  <TrendingDown className="h-5 w-5 text-emerald-600" />
                </div>
                <span className="text-xs font-medium text-slate-400">02</span>
              </div>
              <p className="mt-4 text-sm font-medium text-slate-500">
                {t("Probability of no heart disease")}
              </p>
              <p className="mt-1 text-3xl font-extrabold text-slate-900 tabular-nums">
                {probabilityNoDisease.toFixed(1)}%
              </p>
              <p className="mt-2 text-xs leading-5 text-slate-500">
                {t("The corresponding probability based on the information analyzed.")}
              </p>
            </CardContent>
          </Card>

          <Card className="rounded-2xl border-slate-200 shadow-sm sm:col-span-2 lg:col-span-1">
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50">
                  <Activity className="h-5 w-5 text-blue-600" />
                </div>
                <span className="text-xs font-medium text-slate-400">03</span>
              </div>
              <p className="mt-4 text-sm font-medium text-slate-500">
                {t("Model confidence")}
              </p>
              <p className="mt-1 text-3xl font-extrabold text-slate-900 tabular-nums">
                {confidence != null && Number.isFinite(confidence)
                  ? `${confidence.toFixed(1)}%`
                  : t("Not available")}
              </p>
              <p className="mt-2 text-xs leading-5 text-slate-500">
                {t("The confidence score returned by the model; it does not guarantee that the result is correct.")}
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.55fr_1fr]">
          {/* Main content */}
          <div className="space-y-6">
            {/* Probability breakdown */}
            <Card className="rounded-2xl border-slate-200 shadow-sm">
              <CardContent className="p-6 sm:p-7">
                <SectionTitle
                  icon={Activity}
                  eyebrow={t("Result analysis")}
                  title={t("Assessment probability breakdown")}
                  description={t("The chart below shows the probabilities returned by the model for each outcome.")}
                />

                <div className="space-y-6">
                  <ProbabilityBar
                    label={t("Probability of heart disease")}
                    value={probabilityDisease}
                    color="red"
                    description={t("The probability associated with the class representing heart disease.")}
                  />
                  <ProbabilityBar
                    label={t("Probability of no heart disease")}
                    value={probabilityNoDisease}
                    color="green"
                    description={t("The probability associated with the class representing no heart disease.")}
                  />
                </div>

                <div className="mt-6 flex items-start gap-3 rounded-xl bg-blue-50 p-4">
                  <Info className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" />
                  <p className="text-xs leading-6 text-blue-900">
                    {t("These probabilities are generated by the model from the information entered. They do not confirm or rule out disease. A medical interpretation requires review by a doctor and appropriate tests.")}
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Assessment interpretation */}
            <Card className="rounded-2xl border-slate-200 shadow-sm">
              <CardContent className="p-6 sm:p-7">
                <SectionTitle
                  icon={ClipboardCheck}
                  eyebrow={t("Result interpretation")}
                  title={t("Health assessment summary")}
                  description={t("This summary shows the result returned by the system for your information.")}
                />

                <div className={`rounded-xl border p-5 ${accentBorder} ${accentBg}`}>
                  <div className="mb-3 flex items-center gap-2">
                    {highRisk ? (
                      <AlertTriangle className={`h-5 w-5 ${accentText}`} />
                    ) : (
                      <CheckCircle2 className={`h-5 w-5 ${accentText}`} />
                    )}
                    <h3 className={`font-bold ${accentText}`}>
                      {riskTitle}
                    </h3>
                  </div>
                  <p className="text-sm leading-7 text-slate-700">
                    {translateDiagnosis(results.diagnosis, t) ||
                      t("The information has been analyzed. Review the probability summary and recommendations below.")}
                  </p>
                </div>

                <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-sm font-bold text-slate-800">
                    {t("How is the assessment result determined?")}
                  </p>
                  <p className="mt-2 text-sm leading-7 text-slate-600">
                    {t("The model compares its calculated probabilities with the threshold used for this assessment. The displayed result is an automated classification of the information entered, not a medical diagnosis or comprehensive evaluation of your health.")}
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4">
                    <span className="text-xs text-slate-500">
                      {t("Model threshold")}
                    </span>
                    <span className="rounded-lg bg-white px-3 py-1.5 text-sm font-bold text-slate-800">
                      {Number(threshold).toFixed(3)}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Personalized recommendations */}
            {recommendations.length > 0 && (
              <Card className="rounded-2xl border-slate-200 shadow-sm">
                <CardContent className="p-6 sm:p-7">
                  <SectionTitle
                    icon={Stethoscope}
                    eyebrow={t("Assessment recommendations")}
                    title={t("Recommendations related to your result")}
                    description={t("The following recommendations were returned by the system based on your assessment result.")}
                  />
                  <CheckList items={recommendations} t={t} />
                </CardContent>
              </Card>
            )}

            {/* Next steps */}
            <Card className="rounded-2xl border-slate-200 shadow-sm">
              <CardContent className="p-6 sm:p-7">
                <SectionTitle
                  icon={ArrowLeft}
                  eyebrow={t("Follow-up steps")}
                  title={t("What is the next step?")}
                  description={t("Practical steps to help you follow your heart health responsibly.")}
                />

                <div className="space-y-5">
                  {nextSteps.map((step, index) => (
                    <div key={index} className="flex gap-4">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
                        {index + 1}
                      </div>
                      <p className="pt-1 text-sm leading-7 text-slate-700">
                        {t(step)}
                      </p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Sidebar */}
          <aside className="space-y-6">
            {/* Current classification */}
            <Card className="rounded-2xl border-slate-200 shadow-sm">
              <CardContent className="p-6">
                <SectionTitle
                  icon={Heart}
                  title={t("Result classification")}
                  description={t("The classification returned by the model.")}
                />

                <div className={`rounded-xl p-5 text-center ${accentBg}`}>
                  <div className={`mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-white`}>
                    {highRisk ? (
                      <AlertTriangle className={`h-6 w-6 ${accentText}`} />
                    ) : (
                      <ShieldCheck className={`h-6 w-6 ${accentText}`} />
                    )}
                  </div>
                  <p className={`text-lg font-extrabold ${accentText}`}>
                    {highRisk ? t("High-risk result") : t("Low-risk result")}
                  </p>
                  <p className="mt-2 text-xs leading-6 text-slate-600">
                    {highRisk
                      ? t("A specialist review is recommended to evaluate your risk factors.")
                      : t("The result does not replace routine follow-up or medical review if symptoms appear.")}
                  </p>
                </div>

                <div className="mt-5 space-y-3">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="text-slate-500">{t("Recorded result")}</span>
                    <span className="font-bold text-slate-800">
                      {highRisk ? t("1 - High") : t("0 - Low")}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="text-slate-500">{t("Risk level")}</span>
                    <span className="font-bold text-slate-800">
                      {t(results.risk_level || (highRisk ? "High" : "Low"))}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* All probabilities */}
            {results.all_probabilities &&
              Object.keys(results.all_probabilities).length > 0 && (
                <Card className="rounded-2xl border-slate-200 shadow-sm">
                  <CardContent className="p-6">
                    <SectionTitle
                      icon={Activity}
                      title={t("Probability details")}
                      description={t("Details for the categories returned by the model.")}
                    />

                    <div className="space-y-3">
                      {Object.entries(results.all_probabilities).map(
                        ([key, value]) => {
                          const prob = Number(value) * 100
                          const isCurrent =
                            (key === "1" && highRisk) ||
                            (key === "0" && !highRisk)

                          const label =
                            key === "1"
                              ? t("Heart disease present")
                              : key === "0"
                                ? t("No heart disease detected")
                                : key.replace(/_/g, " ")

                          return (
                            <div
                              key={key}
                              className={`rounded-xl border p-4 ${isCurrent
                                  ? `${accentBorder} ${accentBg}`
                                  : "border-slate-100 bg-slate-50"
                                }`}
                            >
                              <div className="flex items-center justify-between gap-3">
                                <span className="text-sm font-semibold text-slate-700">
                                  {label}
                                </span>
                                <span
                                  className={`text-lg font-extrabold tabular-nums ${isCurrent ? accentText : "text-slate-700"
                                    }`}
                                >
                                  {Number.isFinite(prob)
                                    ? `${prob.toFixed(1)}%`
                                    : "—"}
                                </span>
                              </div>
                              {isCurrent && (
                                <p className={`mt-2 text-xs font-semibold ${accentText}`}>
                                  <CheckCircle2 className="ms-1 inline h-3.5 w-3.5" />
                                  {t("Current classification")}
                                </p>
                              )}
                            </div>
                          )
                        },
                      )}
                    </div>
                  </CardContent>
                </Card>
              )}

            {/* Medical follow-up */}
            <Card className="rounded-2xl border-slate-200 shadow-sm">
              <CardContent className="p-6">
                <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10">
                  <UserRound className="h-5 w-5 text-primary" />
                </div>
                <h3 className="text-lg font-bold text-slate-900">
                  {t("Follow-up with a specialist")}
                </h3>
                <p className="mt-2 text-sm leading-7 text-slate-600">
                  {t("A doctor is qualified to assess risk factors, review your medical history, and request appropriate tests when needed.")}
                </p>
                <Button asChild className="mt-5 w-full gap-2">
                  <Link href="/contact">
                    {t("Contact a specialist")}
                    <ChevronLeft className="h-4 w-4" />
                  </Link>
                </Button>
              </CardContent>
            </Card>

            {/* Emergency warning */}
            <Card className="rounded-2xl border border-red-200 bg-red-50 shadow-none">
              <CardContent className="p-5">
                <div className="flex items-center gap-2 text-red-700">
                  <AlertCircle className="h-5 w-5 shrink-0" />
                  <h3 className="font-bold">{t("When do you need immediate help?")}</h3>
                </div>
                <p className="mt-3 text-sm leading-7 text-red-900">
                  {t("If you have chest pain or pressure, severe shortness of breath, fainting, or sudden concerning symptoms, call emergency services or go to the emergency department immediately. Do not wait for this electronic assessment.")}
                </p>
              </CardContent>
            </Card>
          </aside>
        </div>

        {/* Important information */}
        <Card className="mt-8 overflow-hidden rounded-2xl border-slate-200 shadow-sm">
          <CardContent className="p-6 sm:p-7">
            <div className="flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50">
                <Info className="h-5 w-5 text-amber-600" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {t("Important information about your result")}
                </h2>
                <div className="mt-3 space-y-2 text-sm leading-7 text-slate-600">
                  <p>
                    {t("The displayed result is an automated preliminary assessment based on the information entered and is not a confirmed medical diagnosis.")}
                  </p>
                  <p>
                    {t("A lower probability does not rule out a health problem, and a higher probability does not necessarily confirm heart disease.")}
                  </p>
                  <p>
                    {t("Do not make treatment decisions based only on this result, and do not start or stop medicine without consulting a qualified doctor.")}
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Actions */}
        <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm print:hidden">
          <div className="text-center">
            <h2 className="text-xl font-bold text-slate-900">
              {t("Continue your health follow-up with ShifAI")}
            </h2>
            <p className="mt-2 text-sm leading-7 text-slate-500">
              {t("You can repeat the assessment, explore other health services, or contact a specialist to review your result.")}
            </p>
          </div>

          <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
            <Button asChild className="gap-2">
              <Link href="/heart-assessment">
                <HeartPulse className="h-4 w-4" />
                {t("Reassess heart health")}
              </Link>
            </Button>

            <Button asChild variant="outline" className="gap-2">
              <Link href="/services">
                {t("Explore health services")}
                <ArrowLeft className="h-4 w-4" />
              </Link>
            </Button>

            <Button
              variant="outline"
              onClick={handlePrint}
              className="gap-2"
            >
              <Download className="h-4 w-4" />
              {t("Save report PDF")}
            </Button>
          </div>
        </div>

        {/* Disclaimer */}
        <div className="mx-auto mt-8 max-w-4xl rounded-xl border border-slate-200 bg-slate-100/70 p-5 text-center">
          <div className="mb-2 flex items-center justify-center gap-2 text-slate-700">
            <ShieldCheck className="h-4 w-4" />
            <strong className="text-sm">{t("Medical disclaimer")}</strong>
          </div>
          <p className="text-xs leading-6 text-slate-500">
            {t("This assessment provides health insights and does not replace professional medical advice.")}
          </p>
        </div>

        <div className="mt-6 flex justify-center print:hidden">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 transition hover:text-primary"
          >
            <ArrowRight className="h-4 w-4" />
            {t("Back to Home")}
          </Link>
        </div>
      </main>

      <style jsx global>{`
        @media print {
          body {
            background: white !important;
          }

          header,
          nav,
          footer {
            display: none !important;
          }

          .print\\:hidden {
            display: none !important;
          }

          main {
            max-width: 100% !important;
            padding: 12px !important;
          }

          section,
          article,
          [class*="rounded-2xl"] {
            break-inside: avoid;
          }

          * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        }
      `}</style>
    </div>
  )
}
