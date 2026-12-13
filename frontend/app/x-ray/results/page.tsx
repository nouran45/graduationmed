"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import {
  AlertTriangle,
  BarChart3,
  Bone,
  Brain,
  CheckCircle2,
  Info,
  ShieldCheck,
  Stethoscope,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { SiteHeader } from "@/components/site-header"
import { PageHero } from "@/components/page-hero"

type ProbabilityMap = Record<string, number>

interface StageEEnsembleInfo {
  efficientnet_weight?: number
  swin_weight?: number
  efficientnet_p_not_fractured?: number
  swin_p_not_fractured?: number
  raw_ensemble_p_not_fractured?: number
  calibrated_p_not_fractured?: number
  temperature_T?: number
  decision_threshold?: number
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
  ensemble?: StageEEnsembleInfo
  notes?: string
  type?: string
  uploadedImage?: string
}

function isFractureDetected(diagnosis?: string) {
  const text = (diagnosis || "").trim().toLowerCase()
  return text === "fracture" || text.includes("fracture suspected")
}

function toPercent(value?: number, digits = 1) {
  if (typeof value !== "number" || Number.isNaN(value)) {
    return "N/A"
  }

  const percentValue = value <= 1 ? value * 100 : value
  return `${percentValue.toFixed(digits)}%`
}

function toFixedSafe(value?: number, digits = 3) {
  if (typeof value !== "number" || Number.isNaN(value)) {
    return "N/A"
  }

  return value.toFixed(digits)
}

function getProbability(results: XRayResult, key: "fracture" | "no_fracture") {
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
  if (results.all_probabilities && Object.keys(results.all_probabilities).length > 0) {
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

function generateRecommendations(results: XRayResult) {
  const recommendations: string[] = []

  if (results.clinical_action) {
    recommendations.push(results.clinical_action)
  }

  if (isFractureDetected(results.diagnosis)) {
    recommendations.push(
      "Arrange radiology or orthopedic review as soon as possible.",
      "Avoid moving or loading the affected area until assessed by a qualified clinician.",
      "Seek urgent care if there is severe pain, deformity, numbness, open wound, or reduced circulation."
    )
  } else {
    recommendations.push(
      "No fracture was detected by the AI model.",
      "If pain, swelling, deformity, or loss of function exists, clinical examination is still recommended.",
      "Use routine follow-up if symptoms persist or worsen."
    )
  }

  if (results.treatment) {
    recommendations.push(results.treatment)
  }

  return Array.from(new Set(recommendations))
}

function generateSummary(results: XRayResult) {
  const confidence = toPercent(results.confidence, 1)
  const tier = results.clinical_tier ? ` Clinical tier: ${results.clinical_tier}.` : ""
  const action = results.clinical_action ? ` Recommended action: ${results.clinical_action}.` : ""

  if (isFractureDetected(results.diagnosis)) {
    return `The Stage E X-ray model detected a possible fracture with ${confidence} confidence.${tier}${action}`
  }

  return `The Stage E X-ray model classified the image as no fracture with ${confidence} confidence.${tier}${action}`
}

function InfoBlock({
  label,
  children,
  tone = "neutral",
}: {
  label: string
  children: React.ReactNode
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
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</p>
      <div className="mt-1 font-semibold text-gray-900">{children}</div>
    </div>
  )
}

function CardTitleRow({ icon, title }: { icon: React.ReactNode; title: string }) {
  return (
    <div className="mb-4 flex items-center gap-2">
      {icon}
      <h3 className="text-lg font-bold text-secondary">{title}</h3>
    </div>
  )
}

export default function XRayResults() {
  const router = useRouter()
  const [results, setResults] = useState<XRayResult | null>(null)

  useEffect(() => {
    const storedResults = sessionStorage.getItem("xrayResults")

    if (!storedResults) {
      router.push("/x-ray")
      return
    }

    try {
      setResults(JSON.parse(storedResults))
    } catch (error) {
      console.error("Failed to parse X-ray results:", error)
      router.push("/x-ray")
    }
  }, [router])

  if (!results) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted/40">
        <div className="text-center">
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-b-2 border-primary" />
          <p className="text-gray-600">Loading X-ray results...</p>
        </div>
      </div>
    )
  }

  const fractureDetected = isFractureDetected(results.diagnosis)
  const fractureProbability = getProbability(results, "fracture")
  const noFractureProbability = getProbability(results, "no_fracture")
  const probabilityEntries = getProbabilityEntries(results)
  const recommendations = generateRecommendations(results)

  return (
    <div className="min-h-screen bg-muted/40">
      <SiteHeader activeHref="/x-ray" />

      <PageHero
        crumbs={[
          { label: "Home", href: "/" },
          { label: "X-ray Analysis", href: "/x-ray" },
          { label: "Results" },
        ]}
        badge="AI-assisted fracture screening"
        title="X-ray Fracture Detection Results"
        description="Screening report generated by the Stage E EfficientNetB0 + Swin-T ensemble. Review it with a qualified clinician."
      />

      <main className="container mx-auto max-w-6xl px-4 py-10">
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            {/* Main diagnosis */}
            <Card className="overflow-hidden rounded-2xl border shadow-sm">
              <CardContent className="p-6">
                <div
                  className={`rounded-xl border p-5 ${fractureDetected ? "border-red-200 bg-red-50" : "border-green-200 bg-green-50"
                    }`}
                >
                  <div className="flex items-start gap-4">
                    <div
                      className={`rounded-full p-3 ${fractureDetected ? "bg-red-100" : "bg-green-100"}`}
                    >
                      {fractureDetected ? (
                        <AlertTriangle className="h-8 w-8 text-red-700" />
                      ) : (
                        <CheckCircle2 className="h-8 w-8 text-green-700" />
                      )}
                    </div>

                    <div className="flex-1">
                      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                        Main diagnosis
                      </p>
                      <h2
                        className={`mt-1 text-3xl font-bold ${fractureDetected ? "text-red-900" : "text-green-900"
                          }`}
                      >
                        {results.diagnosis || results.disease || "No diagnosis returned"}
                      </h2>
                      <p
                        className={`mt-3 leading-relaxed ${fractureDetected ? "text-red-800" : "text-green-800"
                          }`}
                      >
                        {generateSummary(results)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-6 grid gap-4 md:grid-cols-3">
                  <div className="rounded-xl border bg-white p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Confidence</p>
                    <p className="mt-1 text-2xl font-bold text-secondary">{toPercent(results.confidence, 1)}</p>
                  </div>
                  <div className="rounded-xl border bg-white p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                      Probability of fracture
                    </p>
                    <p className="mt-1 text-2xl font-bold text-red-700">{toPercent(fractureProbability, 1)}</p>
                  </div>
                  <div className="rounded-xl border bg-white p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                      Probability of no fracture
                    </p>
                    <p className="mt-1 text-2xl font-bold text-green-700">{toPercent(noFractureProbability, 1)}</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Clinical interpretation */}
            <Card className="rounded-2xl border shadow-sm">
              <CardContent className="p-6">
                <CardTitleRow
                  icon={<ShieldCheck className="h-5 w-5 text-primary" />}
                  title="Clinical interpretation"
                />

                <div className="space-y-4">
                  {results.clinical_tier && <InfoBlock label="Clinical tier" tone="info">{results.clinical_tier}</InfoBlock>}

                  {results.clinical_action && (
                    <InfoBlock label="Suggested clinical action">{results.clinical_action}</InfoBlock>
                  )}

                  {typeof results.needs_radiologist_review === "boolean" && (
                    <InfoBlock
                      label="Radiologist review"
                      tone={results.needs_radiologist_review ? "warn" : "ok"}
                    >
                      {results.needs_radiologist_review
                        ? "Recommended / required"
                        : "Not required by AI result, but clinical judgment still applies"}
                    </InfoBlock>
                  )}

                  {results.severity && <InfoBlock label="Severity">{results.severity}</InfoBlock>}
                </div>
              </CardContent>
            </Card>

            {/* Recommendations */}
            <Card className="rounded-2xl border shadow-sm">
              <CardContent className="p-6">
                <CardTitleRow
                  icon={<Stethoscope className="h-5 w-5 text-primary" />}
                  title="Recommendations"
                />

                <ul className="space-y-3">
                  {recommendations.map((recommendation, index) => (
                    <li key={index} className="flex items-start gap-3">
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                      <span className="leading-relaxed text-gray-700">{recommendation}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>

            {results.notes && (
              <Card className="rounded-2xl border shadow-sm">
                <CardContent className="p-6">
                  <div className="flex items-start gap-3">
                    <Info className="mt-0.5 h-5 w-5 shrink-0 text-blue-700" />
                    <div>
                      <h3 className="mb-2 text-lg font-bold text-secondary">Important note</h3>
                      <p className="leading-relaxed text-gray-700">{results.notes}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>

          <aside className="space-y-6">
            {/* Uploaded X-ray */}
            <Card className="rounded-2xl border shadow-sm">
              <CardContent className="p-6">
                <CardTitleRow icon={<Bone className="h-5 w-5 text-primary" />} title="Uploaded X-ray" />

                <div className="aspect-square overflow-hidden rounded-xl border bg-gray-100">
                  {results.uploadedImage ? (
                    <img
                      src={results.uploadedImage}
                      alt="Uploaded X-ray"
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center p-4 text-center text-sm text-gray-400">
                      Uploaded image preview was not saved for this report.
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Probability breakdown */}
            <Card className="rounded-2xl border shadow-sm">
              <CardContent className="p-6">
                <CardTitleRow
                  icon={<BarChart3 className="h-5 w-5 text-primary" />}
                  title="Probability breakdown"
                />

                <div className="space-y-4">
                  {probabilityEntries.length > 0 ? (
                    probabilityEntries.map(([label, value]) => (
                      <div key={label}>
                        <div className="mb-1 flex justify-between text-sm">
                          <span className="font-medium text-gray-700">{label}</span>
                          <span className="font-semibold">{toPercent(value, 1)}</span>
                        </div>

                        <div className="h-2 overflow-hidden rounded-full bg-gray-200">
                          <div
                            className={`h-full ${label.toLowerCase().includes("fracture") && !label.toLowerCase().includes("no")
                                ? "bg-red-500"
                                : "bg-green-500"
                              }`}
                            style={{ width: toPercent(value, 1) }}
                          />
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-gray-500">No probability breakdown returned.</p>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Model information */}
            <Card className="rounded-2xl border shadow-sm">
              <CardContent className="p-6">
                <CardTitleRow icon={<Brain className="h-5 w-5 text-primary" />} title="Model information" />

                <div className="space-y-3 text-sm text-gray-700">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Model version</p>
                    <p className="font-semibold text-gray-900">
                      {results.stage || "Stage E — EfficientNetB0 + Swin-T ensemble"}
                    </p>
                  </div>

                  <div className="border-t pt-3">
                    <p className="mb-2 font-semibold text-gray-900">Internal held-out test performance</p>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-lg bg-muted/50 p-2.5">
                        <p className="text-xs text-gray-500">Accuracy</p>
                        <p className="font-bold">99.01%</p>
                      </div>
                      <div className="rounded-lg bg-muted/50 p-2.5">
                        <p className="text-xs text-gray-500">AUC</p>
                        <p className="font-bold">0.9968</p>
                      </div>
                      <div className="rounded-lg bg-muted/50 p-2.5">
                        <p className="text-xs text-gray-500">Missed fractures</p>
                        <p className="font-bold">4</p>
                      </div>
                      <div className="rounded-lg bg-muted/50 p-2.5">
                        <p className="text-xs text-gray-500">Test set</p>
                        <p className="font-bold">506</p>
                      </div>
                    </div>

                    <p className="mt-2 text-xs text-gray-500">
                      Internal test set only; external validation is still required.
                    </p>
                  </div>

                  {results.ensemble && (
                    <div className="border-t pt-3">
                      <p className="mb-2 font-semibold text-gray-900">Ensemble details</p>
                      <div className="space-y-1">
                        <p>
                          <strong>EfficientNet weight:</strong> {toFixedSafe(results.ensemble.efficientnet_weight)}
                        </p>
                        <p>
                          <strong>Swin-T weight:</strong> {toFixedSafe(results.ensemble.swin_weight)}
                        </p>
                        <p>
                          <strong>Temperature T:</strong> {toFixedSafe(results.ensemble.temperature_T)}
                        </p>
                        <p>
                          <strong>Decision threshold:</strong> {toFixedSafe(results.ensemble.decision_threshold)}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </aside>
        </div>

        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Button onClick={() => router.push("/x-ray")} className="bg-primary text-white hover:bg-primary/90">
            Analyze another X-ray
          </Button>

          <Button
            variant="outline"
            onClick={() => router.push("/dashboard")}
            className="border-secondary text-secondary hover:bg-secondary hover:text-white"
          >
            Go to dashboard
          </Button>
        </div>

        <p className="mx-auto mt-10 max-w-3xl text-center text-xs leading-5 text-gray-500">
          <strong className="font-semibold text-gray-600">Medical disclaimer:</strong> This tool is
          for informational purposes only and is not a substitute for professional medical advice,
          radiologist reporting, or clinical diagnosis. Always consult a qualified healthcare
          professional for proper diagnosis and treatment.
        </p>
      </main>
    </div>
  )
}