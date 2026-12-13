"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Activity, AlertTriangle, CheckCircle2, Stethoscope } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { SiteHeader } from "@/components/site-header"
import { PageHero } from "@/components/page-hero"
import { HeartPredictionResult } from "@/components/heart-disease-predictor"

function CheckList({ items }: { items: string[] }) {
  return (
    <ul className="space-y-3">
      {items.map((item, index) => (
        <li key={index} className="flex items-start gap-3">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
          <span className="leading-relaxed text-gray-700">{item}</span>
        </li>
      ))}
    </ul>
  )
}

export default function HeartResults() {
  const router = useRouter()
  const [results, setResults] = useState<HeartPredictionResult | null>(null)

  useEffect(() => {
    const stored = sessionStorage.getItem("heartResults")
    if (stored) {
      try {
        setResults(JSON.parse(stored))
      } catch {
        router.push("/heart-assessment")
      }
    } else {
      router.push("/heart-assessment")
    }
  }, [router])

  if (!results) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted/40">
        <div className="text-center">
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-b-2 border-primary" />
          <p className="text-gray-600">Loading results...</p>
        </div>
      </div>
    )
  }

  const highRisk = results.prediction === 1
  const accentText = highRisk ? "text-red-600" : "text-green-600"

  const nextSteps = highRisk
    ? [
      "Schedule an appointment with a cardiologist",
      "Consider cardiac stress testing and an ECG",
      "Monitor blood pressure and cholesterol regularly",
      "Adopt a heart-healthy diet and exercise routine",
    ]
    : [
      "Continue regular health check-ups",
      "Maintain healthy lifestyle habits",
      "Monitor cardiovascular risk factors annually",
      "Consult a doctor if symptoms develop",
    ]

  return (
    <div className="min-h-screen bg-muted/40">
      <SiteHeader />

      <PageHero
        crumbs={[
          { label: "Home", href: "/" },
          { label: "Heart Assessment", href: "/heart-assessment" },
          { label: "Results" },
        ]}
        badge="AI-powered cardiovascular analysis"
        title="Heart Disease Risk Results"
        description="Your personalised report, including probability, model confidence and recommendations to discuss with a healthcare professional."
      />

      <main className="container mx-auto max-w-6xl px-4 py-10">
        {/* Metric cards */}
        <div className="mb-6 grid gap-6 md:grid-cols-3">
          <Card className="rounded-2xl border shadow-sm">
            <CardContent className="p-6 text-center">
              <div className="mb-3 flex justify-center">
                {highRisk ? (
                  <AlertTriangle className="h-8 w-8 text-red-600" />
                ) : (
                  <CheckCircle2 className="h-8 w-8 text-green-600" />
                )}
              </div>
              <h3 className={`text-2xl font-bold ${accentText}`}>{highRisk ? "High risk" : "Low risk"}</h3>
              <p className="mt-1 text-sm text-gray-500">{results.risk_level}</p>
              <p className="mt-1 text-sm text-gray-600">Heart disease risk</p>
            </CardContent>
          </Card>

          <Card className="rounded-2xl border shadow-sm">
            <CardContent className="p-6 text-center">
              <div className={`text-4xl font-bold ${accentText}`}>
                {(results.probability_disease * 100).toFixed(1)}%
              </div>
              <h3 className="mt-2 text-lg font-semibold text-secondary">Disease probability</h3>
              <p className="mt-1 text-sm text-gray-500">
                No disease: {(results.probability_no_disease * 100).toFixed(1)}%
              </p>
            </CardContent>
          </Card>

          <Card className="rounded-2xl border shadow-sm">
            <CardContent className="p-6 text-center">
              <div className="mb-3 flex justify-center">
                <Activity className="h-8 w-8 text-primary" />
              </div>
              <h3 className="text-2xl font-bold text-secondary">
                {results.confidence != null ? `${Number(results.confidence).toFixed(1)}%` : "N/A"}
              </h3>
              <p className="mt-1 text-sm text-gray-600">Model confidence</p>
              <p className="mt-1 text-xs text-gray-400">Threshold: {results.threshold_used ?? 0.415}</p>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
          <div className="space-y-6">
            <Card className="rounded-2xl border shadow-sm">
              <CardContent className="p-6">
                <h2 className="mb-4 text-xl font-bold text-secondary">Risk assessment summary</h2>
                <p className="mb-5 leading-relaxed text-gray-700">{results.diagnosis}</p>
                <div className="rounded-xl border border-primary/20 bg-primary/5 p-4">
                  <h3 className="mb-1 text-sm font-semibold text-secondary">Important note</h3>
                  <p className="text-sm leading-6 text-gray-700">
                    This AI analysis is for preliminary assessment only. Always consult a
                    cardiologist or healthcare professional for definitive diagnosis and treatment
                    planning.
                    {highRisk &&
                      " If you experience chest pain, shortness of breath, or other cardiac symptoms, seek immediate medical attention."}
                  </p>
                </div>
              </CardContent>
            </Card>

            {results.recommendations && results.recommendations.length > 0 && (
              <Card className="rounded-2xl border shadow-sm">
                <CardContent className="p-6">
                  <div className="mb-4 flex items-center gap-2">
                    <Stethoscope className="h-5 w-5 text-primary" />
                    <h2 className="text-xl font-bold text-secondary">Personalised recommendations</h2>
                  </div>
                  <CheckList items={results.recommendations} />
                </CardContent>
              </Card>
            )}

            <Card className="rounded-2xl border shadow-sm">
              <CardContent className="p-6">
                <h2 className="mb-4 text-xl font-bold text-secondary">Recommended next steps</h2>
                <CheckList items={nextSteps} />
              </CardContent>
            </Card>
          </div>

          <aside className="space-y-6">
            {results.all_probabilities && Object.keys(results.all_probabilities).length > 0 && (
              <Card className="rounded-2xl border shadow-sm">
                <CardContent className="p-6">
                  <h2 className="mb-4 text-lg font-bold text-secondary">Detailed probabilities</h2>
                  <div className="space-y-3">
                    {Object.entries(results.all_probabilities).map(([key, value]) => {
                      const prob = value as number
                      const label =
                        key === "1"
                          ? "Heart disease present"
                          : key === "0"
                            ? "No heart disease"
                            : key.replace(/_/g, " ")
                      const isCurrent = (key === "1" && highRisk) || (key === "0" && !highRisk)

                      return (
                        <div
                          key={key}
                          className={`rounded-xl p-4 text-center ${isCurrent ? "border border-primary/20 bg-primary/5" : "bg-muted/50"
                            }`}
                        >
                          <div
                            className={`text-2xl font-bold ${isCurrent ? accentText : "text-gray-500"
                              }`}
                          >
                            {prob.toFixed(1)}%
                          </div>
                          <div className="mt-1 text-sm capitalize text-gray-600">{label}</div>
                          {isCurrent && (
                            <div className="mt-1 text-xs font-medium text-primary">Current assessment</div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </CardContent>
              </Card>
            )}
          </aside>
        </div>

        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Button asChild className="bg-primary text-white hover:bg-primary/90">
            <Link href="/heart-assessment">New assessment</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/contact">Consult a cardiologist</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/services">Back to services</Link>
          </Button>
        </div>

        <p className="mx-auto mt-10 max-w-3xl text-center text-xs leading-5 text-gray-500">
          <strong className="font-semibold text-gray-600">Medical disclaimer:</strong> This tool is
          for informational purposes only and is not a substitute for professional medical advice.
          Always consult a healthcare professional for proper diagnosis and treatment of heart
          conditions.
        </p>
      </main>
    </div>
  )
}