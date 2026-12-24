
"use client"

import { useEffect, useState, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import {
  AlertTriangle,
  BarChart3,
  Bone,
  CheckCircle2,
  ClipboardList,
  Info,
  ShieldCheck,
  Stethoscope,
  Activity,
  CalendarCheck,
  ImageIcon,
  ArrowRight,
  RefreshCw,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { SiteHeader } from "@/components/site-header"
import { PageHero } from "@/components/page-hero"
import { useLanguage } from "@/lib/i18n"

type ProbabilityMap = Record<string, number>

interface InjuryInformation {
  location?: string
  painLevel?: string
  swelling?: string
  mechanism?: string
  symptoms?: string
}

interface XRayResult {
  success?: boolean
  diagnosis: string
  disease?: string
  label?: number
  confidence: number
  severity?: string
  treatment?: string
  all_probabilities?: ProbabilityMap
  probability_fracture?: number
  probability_no_fracture?: number
  stage?: string
  clinical_tier?: string
  clinical_action?: string
  needs_radiologist_review?: boolean
  notes?: string
  type?: string
  uploadedImage?: string
  injuryInformation?: InjuryInformation
  completedAt?: string
}

function isFractureDetected(diagnosis?: string) {
  const text = (diagnosis || "").trim().toLowerCase()

  if (
    text.includes("no fracture") ||
    text.includes("not fractured") ||
    text.includes("without fracture") ||
    text.includes("no evidence of fracture") ||
    text.includes("no_fracture")
  ) {
    return false
  }

  return text.includes("fracture")
}

function toPercent(value?: number, digits = 1, t?: (text: string) => string) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return t ? t("N/A") : "N/A"
  }

  const percentValue = value <= 1 ? value * 100 : value

  return `${Math.max(0, Math.min(100, percentValue)).toFixed(digits)}٪`
}

function getProgressWidth(value?: number) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "0%"
  }

  const percentValue = value <= 1 ? value * 100 : value

  return `${Math.max(0, Math.min(100, percentValue))}%`
}

function getProbability(
  results: XRayResult,
  key: "fracture" | "no_fracture"
) {
  if (key === "fracture") {
    return (
      results.probability_fracture ??
      results.all_probabilities?.["Fracture"] ??
      results.all_probabilities?.["fracture"]
    )
  }

  return (
    results.probability_no_fracture ??
    results.all_probabilities?.["No Fracture"] ??
    results.all_probabilities?.["no_fracture"] ??
    results.all_probabilities?.["not fractured"]
  )
}

function getProbabilityEntries(results: XRayResult) {
  if (
    results.all_probabilities &&
    Object.keys(results.all_probabilities).length > 0
  ) {
    return Object.entries(results.all_probabilities)
  }

  const fallback: ProbabilityMap = {}

  if (typeof results.probability_fracture === "number") {
    fallback.Fracture = results.probability_fracture
  }

  if (typeof results.probability_no_fracture === "number") {
    fallback["No Fracture"] = results.probability_no_fracture
  }

  return Object.entries(fallback)
}

function translateDiagnosis(
  diagnosis?: string,
  disease?: string,
  t?: (text: string) => string,
) {
  const value = (diagnosis || disease || "").trim()
  const normalized = value.toLowerCase()

  if (!value) return t ? t("Result unavailable") : "Result unavailable"

  if (
    normalized.includes("no fracture") ||
    normalized.includes("not fractured") ||
    normalized.includes("without fracture") ||
    normalized.includes("no evidence of fracture") ||
    normalized.includes("no_fracture")
  ) {
    return t ? t("No clear evidence of fracture") : "No clear evidence of fracture"
  }

  if (
    normalized.includes("fracture suspected") ||
    normalized.includes("suspected fracture")
  ) {
    return t ? t("Fracture suspected") : "Fracture suspected"
  }

  if (
    normalized.includes("fracture detected") ||
    normalized === "fracture"
  ) {
    return t ? t("Possible fracture indicators") : "Possible fracture indicators"
  }

  return value
}

function translateProbabilityLabel(
  label: string,
  t?: (text: string) => string,
) {
  const normalized = label.toLowerCase()

  if (
    normalized.includes("no fracture") ||
    normalized.includes("not fractured") ||
    normalized.includes("no_fracture")
  ) {
    return t ? t("No fracture") : "No fracture"
  }

  if (normalized.includes("fracture")) {
    return t ? t("Fracture") : "Fracture"
  }

  return label
}

function translateInjuryLocation(
  value?: string,
  t?: (text: string) => string,
) {
  const options: Record<string, string> = {
    wrist: "Wrist",
    hand: "Hand",
    arm: "Arm",
    elbow: "Elbow",
    shoulder: "Shoulder",
    rib: "Ribs",
    hip: "Hip",
    leg: "Leg",
    ankle: "Ankle",
    foot: "Foot",
    other: "Other location",
  }

  const result = value ? options[value.toLowerCase()] || value : "Not specified"
  return t ? t(result) : result
}

function translatePainLevel(
  value?: string,
  t?: (text: string) => string,
) {
  const options: Record<string, string> = {
    mild: "Mild",
    moderate: "Moderate",
    severe: "Severe",
  }

  const result = value ? options[value.toLowerCase()] || value : "Not specified"
  return t ? t(result) : result
}

function translateSwelling(
  value?: string,
  t?: (text: string) => string,
) {
  const options: Record<string, string> = {
    yes: "Yes",
    no: "No",
    unknown: "Not sure",
  }

  const result = value ? options[value.toLowerCase()] || value : "Not specified"
  return t ? t(result) : result
}

function translateMechanism(
  value?: string,
  t?: (text: string) => string,
) {
  const options: Record<string, string> = {
    fall: "Fall",
    sports: "Sports injury",
    accident: "Accident",
    direct_impact: "Direct impact",
    unknown: "Unknown cause",
  }

  const result = value ? options[value.toLowerCase()] || value : "Not specified"
  return t ? t(result) : result
}

function translateSeverity(
  value?: string,
  t?: (text: string) => string,
) {
  if (!value) return t ? t("Not specified") : "Not specified"

  const normalized = value.toLowerCase().trim()

  const options: Record<string, string> = {
    mild: "Mild",
    low: "Low",
    moderate: "Moderate",
    medium: "Moderate",
    severe: "Severe",
    high: "High",
    critical: "Critical",
    normal: "Normal",
  }

  const result = options[normalized] || value
  return t ? t(result) : result
}

function translateClinicalTier(
  value?: string,
  t?: (text: string) => string,
) {
  if (!value) return t ? t("Not specified") : "Not specified"

  const normalized = value.toLowerCase().trim()

  const options: Record<string, string> = {
    low: "Low risk level",
    moderate: "Moderate risk level",
    high: "High risk level",
    critical: "Urgent attention required",
    routine: "Routine follow-up",
    urgent: "Urgent medical evaluation needed",
    emergency: "Emergency condition",
  }

  const result = options[normalized] || value
  return t ? t(result) : result
}

function formatDate(value?: string, locale = "en-US") {
  if (!value) return null

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) return null

  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date)
}

function generateRecommendations(
  results: XRayResult,
  t: (text: string) => string,
) {
  const recommendations: string[] = []

  if (results.clinical_action) {
    recommendations.push(results.clinical_action)
  }

  if (isFractureDetected(results.diagnosis)) {
    recommendations.push(
      t("Arrange radiology or orthopedic review as soon as possible."),
      t("Avoid moving or loading the affected area until assessed by a qualified clinician."),
      t("Seek urgent care if there is severe pain, deformity, numbness, open wound, or reduced circulation.")
    )
  } else {
    recommendations.push(
      t("No fracture was detected by the AI model."),
      t("No fracture evidence does not completely rule out injury."),
      t("Use routine follow-up if symptoms persist or worsen.")
    )
  }

  if (results.treatment) {
    recommendations.push(results.treatment)
  }

  return Array.from(new Set(recommendations))
}

function InfoBlock({
  label,
  children,
  tone = "neutral",
}: {
  label: string
  children: ReactNode
  tone?: "neutral" | "info" | "warn" | "ok"
}) {
  const tones = {
    neutral: "border-gray-200 bg-white",
    info: "border-blue-200 bg-blue-50",
    warn: "border-orange-200 bg-orange-50",
    ok: "border-green-200 bg-green-50",
  }

  return (
    <div className={`rounded-xl border p-4 ${tones[tone]}`}>
      <p className="text-xs font-medium text-gray-500">{label}</p>
      <div className="mt-1 break-words text-sm font-semibold leading-6 text-gray-900">
        {children}
      </div>
    </div>
  )
}

function SectionHeading({
  icon,
  title,
  description,
}: {
  icon: ReactNode
  title: string
  description?: string
}) {
  return (
    <div className="mb-5 flex items-start gap-3">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
        {icon}
      </div>

      <div>
        <h2 className="text-lg font-bold text-secondary">{title}</h2>

        {description && (
          <p className="mt-1 text-sm leading-6 text-gray-500">
            {description}
          </p>
        )}
      </div>
    </div>
  )
}

function ResultMetric({
  label,
  value,
  description,
  tone = "neutral",
}: {
  label: string
  value: string
  description?: string
  tone?: "neutral" | "danger" | "success"
}) {
  const colors = {
    neutral: "text-secondary",
    danger: "text-red-700",
    success: "text-green-700",
  }

  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-4">
      <p className="text-xs leading-5 text-gray-500">{label}</p>
      <p className={`mt-2 text-2xl font-bold ${colors[tone]}`}>
        {value}
      </p>

      {description && (
        <p className="mt-1 text-xs leading-5 text-gray-400">
          {description}
        </p>
      )}
    </div>
  )
}

export default function XRayResults() {
  const { t, locale } = useLanguage()
  const router = useRouter()

  const [results, setResults] = useState<XRayResult | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    try {
      const storedResults = sessionStorage.getItem("xrayResults")

      if (!storedResults) {
        router.replace("/x-ray")
        return
      }

      const parsedResults = JSON.parse(storedResults) as XRayResult

      if (!parsedResults || typeof parsedResults !== "object") {
        router.replace("/x-ray")
        return
      }

      setResults(parsedResults)
    } catch (error) {
      console.error("Failed to load X-ray results:", error)
      router.replace("/x-ray")
    } finally {
      setIsLoading(false)
    }
  }, [router])

  if (isLoading || !results) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted/40 px-4">
        <div className="text-center">
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-2 border-gray-200 border-t-primary" />
          <p className="text-sm text-gray-600">
            {t("Preparing your X-ray report...")}
          </p>
        </div>
      </div>
    )
  }

  const fractureDetected = isFractureDetected(results.diagnosis)
  const fractureProbability = getProbability(results, "fracture")
  const noFractureProbability = getProbability(results, "no_fracture")
  const probabilityEntries = getProbabilityEntries(results)
  const recommendations = generateRecommendations(results, t)
  const injury = results.injuryInformation
  const completedDate = formatDate(results.completedAt, locale)

  return (
    <div className="min-h-screen bg-muted/40">
      <SiteHeader activeHref="/x-ray" />

      <PageHero
        crumbs={[
          { label: "Home", href: "/" },
          { label: "X-ray Assessment", href: "/x-ray" },
          { label: "Results" },
        ]}
        badge="AI-assisted fracture screening"
        title="X-ray Fracture Detection Results"
        description="Review the X-ray analysis summary, probability indicators, recommendations, and injury information you recorded."
        highlights={[
          "Analysis summary",
          "Probability indicators",
          "Recommendations and next steps",
        ]}
      />

      <main className="container mx-auto max-w-6xl px-4 py-8 sm:py-10">
        <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-xl font-bold text-secondary">
              {t("X-ray assessment report")}
            </h2>

            {completedDate && (
              <p className="mt-1 flex items-center gap-2 text-xs text-gray-500">
                <CalendarCheck className="h-4 w-4" />
                {t("X-ray assessment date")}: {completedDate}
              </p>
            )}
          </div>

          <Button
            variant="outline"
            onClick={() => router.push("/x-ray")}
            className="w-full sm:w-auto"
          >
            <RefreshCw className="ml-2 h-4 w-4" />
            {t("Assess a new image")}
          </Button>
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-[1.65fr_1fr]">
          <div className="min-w-0 space-y-6">
            {/* Main result */}
            <Card className="overflow-hidden rounded-2xl border shadow-sm">
              <CardContent className="p-5 sm:p-7">
                <div
                  className={`rounded-2xl border p-5 sm:p-6 ${fractureDetected
                      ? "border-red-200 bg-red-50"
                      : "border-green-200 bg-green-50"
                    }`}
                >
                  <div className="flex items-start gap-4">
                    <div
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${fractureDetected ? "bg-red-100" : "bg-green-100"
                        }`}
                    >
                      {fractureDetected ? (
                        <AlertTriangle className="h-6 w-6 text-red-700" />
                      ) : (
                        <CheckCircle2 className="h-6 w-6 text-green-700" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-gray-500">
                        {t("Analysis summary")}
                      </p>

                      <h1
                        className={`mt-2 text-xl font-bold leading-8 sm:text-2xl ${fractureDetected ? "text-red-900" : "text-green-900"
                          }`}
                      >
                        {translateDiagnosis(
                          results.diagnosis,
                          results.disease,
                          t,
                        )}
                      </h1>

                      <p
                        className={`mt-3 text-sm leading-7 ${fractureDetected ? "text-red-800" : "text-green-800"
                          }`}
                      >
                        {fractureDetected
                          ? t("The image contains possible fracture indicators. A qualified clinician should review the X-ray and symptoms to confirm the result and determine the next step.")
                          : t("The analysis did not detect clear fracture indicators. This does not completely rule out injury, especially if pain or symptoms persist.")}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-5 grid gap-3 sm:grid-cols-3">
                  <ResultMetric
                    label={t("Model confidence")}
                    value={toPercent(results.confidence, 1, t)}
                    description={t("An indicator of the model's confidence in its output")}
                  />

                  <ResultMetric
                    label={t("Probability of fracture")}
                    value={toPercent(fractureProbability, 1, t)}
                    tone="danger"
                    description={t("Based on X-ray analysis")}
                  />

                  <ResultMetric
                    label={t("Probability of no fracture")}
                    value={toPercent(noFractureProbability, 1, t)}
                    tone="success"
                    description={t("Based on X-ray analysis")}
                  />
                </div>

                <div className="mt-4 flex items-start gap-2 rounded-xl bg-blue-50 p-4">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
                  <p className="text-xs leading-6 text-blue-900">
                    {t("These percentages are indicators from AI analysis and are not a confirmed diagnosis. Model confidence does not necessarily represent the true probability of injury.")}
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Medical follow-up */}
            <Card className="rounded-2xl border shadow-sm">
              <CardContent className="p-5 sm:p-6">
                <SectionHeading
                  icon={<ShieldCheck className="h-5 w-5" />}
                  title={t("Clinical interpretation and follow-up")}
                  description={t("Additional information to help you understand the next step after the result.")}
                />

                <div className="grid gap-3 sm:grid-cols-2">
                  {results.clinical_tier && (
                    <InfoBlock label={t("Assessment level")} tone="info">
                      {translateClinicalTier(results.clinical_tier, t)}
                    </InfoBlock>
                  )}

                  {results.severity && (
                    <InfoBlock label={t("Severity according to analysis")}>
                      {translateSeverity(results.severity, t)}
                    </InfoBlock>
                  )}

                  {results.clinical_action && (
                    <div className="sm:col-span-2">
                      <InfoBlock label={t("Suggested action")} tone="info">
                        {results.clinical_action}
                      </InfoBlock>
                    </div>
                  )}

                  {typeof results.needs_radiologist_review === "boolean" && (
                    <div className="sm:col-span-2">
                      <InfoBlock
                        label={t("Radiologist review")}
                        tone={
                          results.needs_radiologist_review ? "warn" : "ok"
                        }
                      >
                        {results.needs_radiologist_review
                          ? t("The system recommends radiologist review to assess the image and confirm the result.")
                          : t("The system did not require additional review, but clinical judgment still applies.")}
                      </InfoBlock>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Injury details */}
            {injury && (
              <Card className="rounded-2xl border shadow-sm">
                <CardContent className="p-5 sm:p-6">
                  <SectionHeading
                    icon={<ClipboardList className="h-5 w-5" />}
                    title={t("Injury details")}
                    description={t("Information you recorded before the X-ray assessment.")}
                  />

                  <div className="grid gap-3 sm:grid-cols-2">
                    <InfoBlock label={t("Injury location")}>
                      {translateInjuryLocation(injury.location, t)}
                    </InfoBlock>

                    <InfoBlock label={t("Pain level")}>
                      {translatePainLevel(injury.painLevel, t)}
                    </InfoBlock>

                    <InfoBlock label={t("Is there swelling?")}>
                      {translateSwelling(injury.swelling, t)}
                    </InfoBlock>

                    <InfoBlock label={t("Mechanism of injury")}>
                      {translateMechanism(injury.mechanism, t)}
                    </InfoBlock>
                  </div>

                  {injury.symptoms?.trim() && (
                    <div className="mt-3">
                      <InfoBlock label={t("Additional symptoms or details")}>
                        {injury.symptoms}
                      </InfoBlock>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Probability breakdown */}
            {probabilityEntries.length > 0 && (
              <Card className="rounded-2xl border shadow-sm">
                <CardContent className="p-5 sm:p-6">
                  <SectionHeading
                    icon={<BarChart3 className="h-5 w-5" />}
                    title={t("Analysis result details")}
                    description={t("Distribution of indicators returned by the X-ray analysis.")}
                  />

                  <div className="space-y-5">
                    {probabilityEntries.map(([label, value]) => {
                      const normalizedLabel = label.toLowerCase()

                      const isFracture =
                        normalizedLabel.includes("fracture") &&
                        !normalizedLabel.includes("no") &&
                        !normalizedLabel.includes("not") &&
                        !normalizedLabel.includes("without")

                      return (
                        <div key={label}>
                          <div className="mb-2 flex items-center justify-between gap-3">
                            <span className="text-sm font-medium text-gray-700">
                              {translateProbabilityLabel(label, t)}
                            </span>

                            <span className="text-sm font-bold text-secondary">
                              {toPercent(value, 1, t)}
                            </span>
                          </div>

                          <div className="h-3 overflow-hidden rounded-full bg-gray-100">
                            <div
                              className={`h-full rounded-full transition-all ${isFracture ? "bg-red-500" : "bg-green-500"
                                }`}
                              style={{ width: getProgressWidth(value) }}
                            />
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  <p className="mt-5 rounded-xl bg-gray-50 p-3 text-xs leading-6 text-gray-500">
                    {t("These numbers show model outputs and do not replace a radiologist's report or clinical assessment.")}
                  </p>
                </CardContent>
              </Card>
            )}

            {/* Recommendations */}
            <Card className="rounded-2xl border shadow-sm">
              <CardContent className="p-5 sm:p-6">
                <SectionHeading
                  icon={<Stethoscope className="h-5 w-5" />}
                  title={t("What is the next step?")}
                  description={t("General guidance to help you handle the result safely.")}
                />

                <ul className="space-y-4">
                  {recommendations.map((recommendation, index) => (
                    <li key={index} className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                        <CheckCircle2 className="h-4 w-4" />
                      </span>

                      <p className="text-sm leading-7 text-gray-700">
                        {t(recommendation)}
                      </p>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>

            {/* Additional notes */}
            {results.notes && (
              <Card className="rounded-2xl border border-blue-100 shadow-sm">
                <CardContent className="p-5 sm:p-6">
                  <div className="flex items-start gap-3">
                    <Info className="mt-1 h-5 w-5 shrink-0 text-blue-700" />

                    <div>
                      <h2 className="font-bold text-secondary">
                        {t("Additional notes")}
                      </h2>

                      <p className="mt-2 whitespace-pre-line text-sm leading-7 text-gray-700">
                        {t(results.notes)}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Emergency warning */}
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />

                <div>
                  <h2 className="font-bold text-amber-900">
                    {t("When should you seek urgent medical care?")}
                  </h2>

                  <p className="mt-2 text-sm leading-7 text-amber-800">
                    {t("If you have severe pain, visible deformity, an open wound, numbness, coldness, or a change in limb color, seek urgent medical care. Do not rely only on the analysis result in these situations.")}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Sidebar */}
          <aside className="space-y-5">
            {/* X-ray image */}
            <Card className="overflow-hidden rounded-2xl border shadow-sm">
              <CardContent className="p-5">
                <SectionHeading
                  icon={<Bone className="h-5 w-5" />}
                  title={t("X-ray image")}
                  description={t("The image used for the assessment.")}
                />

                <div className="flex aspect-square items-center justify-center overflow-hidden rounded-xl border bg-gray-950">
                  {results.uploadedImage ? (
                    <img
                      src={results.uploadedImage}
                      alt={t("Analyzed X-ray image")}
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <div className="px-5 text-center text-gray-400">
                      <ImageIcon className="mx-auto mb-3 h-10 w-10" />

                      <p className="text-sm leading-6">
                        {t("The X-ray preview is not available in this report.")}
                      </p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Quick summary */}
            <Card className="rounded-2xl border shadow-sm">
              <CardContent className="p-5">
                <SectionHeading
                  icon={<Activity className="h-5 w-5" />}
                  title={t("Quick summary")}
                />

                <div className="space-y-3">
                  <InfoBlock label={t("Assessment result")}>
                    {translateDiagnosis(results.diagnosis, results.disease, t)}
                  </InfoBlock>

                  <InfoBlock label={t("Model confidence")}>
                    {toPercent(results.confidence, 1, t)}
                  </InfoBlock>

                  <InfoBlock
                    label={t("Radiologist review")}
                    tone={
                      results.needs_radiologist_review
                        ? "warn"
                        : "neutral"
                    }
                  >
                    {typeof results.needs_radiologist_review === "boolean"
                      ? results.needs_radiologist_review
                        ? t("Recommended")
                        : t("Not required")
                      : t("Not specified")}
                  </InfoBlock>
                </div>
              </CardContent>
            </Card>

            {/* About */}
            <Card className="rounded-2xl border shadow-sm">
              <CardContent className="p-5">
                <SectionHeading
                  icon={<ShieldCheck className="h-5 w-5" />}
                  title={t("About X-ray assessment")}
                />

                <div className="space-y-3 text-sm leading-7 text-gray-600">
                  <p>
                    {t("The platform uses AI to analyze the X-ray and identify indicators that may be associated with a fracture.")}
                  </p>

                  <p>
                    {t("The assessment provides an initial supportive reading, but it does not replace a radiologist's review or clinical examination.")}
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Privacy */}
            <div className="rounded-2xl border border-gray-200 bg-white p-5">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <ShieldCheck className="h-5 w-5" />
                </div>

                <h3 className="font-bold text-secondary">
                  {t("Session information")}
                </h3>
              </div>

              <p className="mt-3 text-sm leading-7 text-gray-600">
                {t("This report is temporarily stored in your current session. If you leave or start a new session, you may need to repeat the assessment to view the result again.")}
              </p>
            </div>
          </aside>
        </div>

        {/* Actions */}
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Button
            onClick={() => router.push("/x-ray")}
            className="min-h-11"
          >
            <RefreshCw className="ml-2 h-4 w-4" />
            {t("Assess a new X-ray image")}
          </Button>

          <Button
            variant="outline"
            onClick={() => router.push("/dashboard")}
            className="min-h-11"
          >
            <ArrowRight className="ml-2 h-4 w-4" />
            {t("Back to dashboard")}
          </Button>
        </div>

        {/* Medical disclaimer */}
        <div className="mx-auto mt-8 max-w-3xl rounded-2xl border border-gray-200 bg-white p-5 text-center">
          <p className="text-xs leading-7 text-gray-500">
            {t("This assessment provides health insights and does not replace professional medical advice.")}
          </p>
        </div>
      </main>
    </div>
  )
}
