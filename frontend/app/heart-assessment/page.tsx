"use client"

import { useState } from "react"
import type { ReactNode } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { AlertTriangle, CheckCircle2, ClipboardList, Heart, Lock } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { SiteHeader } from "@/components/site-header"
import { PageHero } from "@/components/page-hero"
import { useLanguage } from "@/lib/i18n"
import {
  predictHeartDisease,
  HeartPredictionInput,
  HeartPredictionResult,
} from "@/components/heart-disease-predictor"

const inputClass =
  "w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-secondary shadow-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"

const BEFORE_YOU_BEGIN = [
  "Prepare your latest blood pressure and cholesterol measurements before you begin.",
  "Use the highest heart rate from your most recent stress test or exercise test, if available.",
  "Enter values exactly as they appear on your medical report.",
  "All fields marked with * are required.",
]

function Field({
  id,
  label,
  children,
}: {
  id: string
  label: string
  children: ReactNode
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-secondary">
        {label} *
      </label>
      {children}
    </div>
  )
}

function FormSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-4">
      <legend className="mb-1 w-full border-b pb-2 text-xs font-semibold uppercase tracking-wider text-gray-500">
        {title}
      </legend>
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">{children}</div>
    </fieldset>
  )
}

export default function HeartAssessment() {
  const { t } = useLanguage()
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [results, setResults] = useState<HeartPredictionResult | null>(null)

  // Default form state: 11 features, no ca, no thal
  const [formData, setFormData] = useState<HeartPredictionInput>({
    age: 50,
    trestbps: 120,
    chol: 200,
    thalach: 150,
    oldpeak: 1.0,
    fbs: 0,
    sex: 0,
    cp: 0,
    restecg: 0,
    exang: 0,
    slope: 1,
  })

  const handleInputChange = (field: keyof HeartPredictionInput, value: number) => {
    setFormData((prev) => ({ ...prev, [field]: value }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError("")
    try {
      const result = await predictHeartDisease(formData)
      setResults(result)
      sessionStorage.setItem("heartResults", JSON.stringify(result))
    } catch (err) {
      setError(t(err instanceof Error ? err.message : "Unable to analyze the data. Please try again."))
    } finally {
      setLoading(false)
    }
  }

  const handleViewResults = () => {
    router.push("/heart-assessment/heart-results")
  }

  // ── Results summary screen ─────────────────────────────────────────
  if (results) {
    const highRisk = results.prediction === 1

    return (
      <div className="min-h-screen bg-muted/40">
        <SiteHeader />
        <PageHero
          crumbs={[
            { label: t("Home"), href: "/" },
            { label: t("Laboratory assessments"), href: "/lab-assessments" },
            { label: t("Heart health assessment"), href: "/heart-assessment" },
            { label: t("Results summary") },
          ]}
          badge={t("Assessment complete")}
          title={t("Heart disease risk assessment summary")}
          description={t("This is a brief summary of your assessment result. Open the detailed report to review the probabilities and recommendations for you.")}
        />

        <main className="container mx-auto max-w-3xl px-4 py-10">
          <Card className="overflow-hidden rounded-2xl border shadow-sm">
            <CardContent className="p-8 text-center">
              <div
                className={`mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full ${highRisk ? "bg-red-100" : "bg-green-100"
                  }`}
              >
                {highRisk ? (
                  <AlertTriangle className="h-8 w-8 text-red-600" />
                ) : (
                  <CheckCircle2 className="h-8 w-8 text-green-600" />
                )}
              </div>

              <h2 className={`text-2xl font-bold ${highRisk ? "text-red-600" : "text-green-600"}`}>
                {highRisk ? t("High probability of heart disease") : t("Low probability of heart disease")}
              </h2>

              <div className="my-5 text-5xl font-bold tracking-tight text-secondary">
                {(results.probability_disease * 100).toFixed(1)}%
              </div>
              <p className="text-sm text-gray-600">{t("Probability of heart disease")}</p>
              <p className="mt-2 text-sm text-gray-500">
                {t("Risk level")}: <strong className="text-secondary">{t(results.risk_level)}</strong>
              </p>

              <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
                <Button onClick={handleViewResults} className="bg-primary text-white hover:bg-primary/90">
                  {t("View detailed results")}
                </Button>
                <Button variant="outline" onClick={() => setResults(null)}>
                  {t("Start a new assessment")}
                </Button>
                <Button asChild variant="outline">
                  <Link href="/services">{t("Back to services")}</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </main>
      </div>
    )
  }

  // ── Form screen ────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-muted/40">
      <SiteHeader />

      <PageHero
        crumbs={[
          { label: t("Home"), href: "/" },
          { label: t("Laboratory assessments"), href: "/lab-assessments" },
          { label: t("Heart health assessment") },
        ]}
        badge={t("Heart disease risk screening")}
        title={t("Assess your likelihood of heart disease")}
        description={t("Assess your likelihood of heart disease by analyzing cardiovascular health indicators with machine learning. Enter your measurements for a comprehensive risk analysis.")}
        highlights={[
          t("Analysis of 11 health indicators"),
          t("View probability and risk level with each result"),
          t("Recommendations to discuss with your doctor"),
        ]}
      />

      <main className="container mx-auto max-w-6xl px-4 py-10">
        <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
          <Card className="overflow-hidden rounded-2xl border shadow-sm">
            <CardHeader className="border-b bg-muted/30">
              <CardTitle className="text-lg text-secondary">{t("Health indicators")}</CardTitle>
              <CardDescription>{t("Complete all required information to receive your assessment result.")}</CardDescription>
            </CardHeader>
            <CardContent className="p-6">
              <form onSubmit={handleSubmit} className="space-y-8">
                {error && (
                  <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                    {error}
                  </div>
                )}

                <FormSection title={t("Personal information")}>
                  <Field id="age" label={t("Age (years)")}>
                    <input
                      id="age"
                      type="number"
                      min="1"
                      max="120"
                      value={formData.age}
                      onChange={(e) => handleInputChange("age", parseInt(e.target.value) || 0)}
                      className={inputClass}
                      required
                    />
                  </Field>

                  <Field id="sex" label={t("Sex")}>
                    <select
                      id="sex"
                      value={formData.sex}
                      onChange={(e) => handleInputChange("sex", parseInt(e.target.value) as 0 | 1)}
                      className={inputClass}
                      required
                    >
                      <option value={0}>{t("Female")}</option>
                      <option value={1}>{t("Male")}</option>
                    </select>
                  </Field>
                </FormSection>

                <FormSection title={t("Vital signs and blood tests")}>
                  <Field id="trestbps" label={t("Resting blood pressure (mmHg)")}>
                    <input
                      id="trestbps"
                      type="number"
                      min="60"
                      max="250"
                      value={formData.trestbps}
                      onChange={(e) => handleInputChange("trestbps", parseInt(e.target.value) || 0)}
                      className={inputClass}
                      required
                    />
                  </Field>

                  <Field id="chol" label={t("Cholesterol (mg/dL)")}>
                    <input
                      id="chol"
                      type="number"
                      min="50"
                      max="700"
                      value={formData.chol}
                      onChange={(e) => handleInputChange("chol", parseInt(e.target.value) || 0)}
                      className={inputClass}
                      required
                    />
                  </Field>

                  <Field id="fbs" label={t("Is fasting blood sugar above 120 mg/dL?")}>
                    <select
                      id="fbs"
                      value={formData.fbs}
                      onChange={(e) => handleInputChange("fbs", parseInt(e.target.value) as 0 | 1)}
                      className={inputClass}
                      required
                    >
                      <option value={0}>{t("No")}</option>
                      <option value={1}>{t("Yes")}</option>
                    </select>
                  </Field>

                  <Field id="thalach" label={t("Maximum recorded heart rate (beats/minute)")}>
                    <input
                      id="thalach"
                      type="number"
                      min="50"
                      max="250"
                      value={formData.thalach}
                      onChange={(e) => handleInputChange("thalach", parseInt(e.target.value) || 0)}
                      className={inputClass}
                      required
                    />
                  </Field>
                </FormSection>

                <FormSection title={t("Symptoms and heart tests")}>
                  <Field id="cp" label={t("Type of chest pain")}>
                    <select
                      id="cp"
                      value={formData.cp}
                      onChange={(e) => handleInputChange("cp", parseInt(e.target.value))}
                      className={inputClass}
                      required
                    >
                      <option value={0}>{t("Typical angina")}</option>
                      <option value={1}>{t("Atypical angina")}</option>
                      <option value={2}>{t("Non-anginal chest pain")}</option>
                      <option value={3}>{t("Asymptomatic")}</option>
                    </select>
                  </Field>

                  <Field id="exang" label={t("Do you experience chest pain during physical exertion?")}>
                    <select
                      id="exang"
                      value={formData.exang}
                      onChange={(e) => handleInputChange("exang", parseInt(e.target.value) as 0 | 1)}
                      className={inputClass}
                      required
                    >
                      <option value={0}>{t("No")}</option>
                      <option value={1}>{t("Yes")}</option>
                    </select>
                  </Field>

                  <Field id="restecg" label={t("Resting electrocardiogram (ECG) results")}>
                    <select
                      id="restecg"
                      value={formData.restecg}
                      onChange={(e) => handleInputChange("restecg", parseInt(e.target.value))}
                      className={inputClass}
                      required
                    >
                      <option value={0}>{t("Normal")}</option>
                      <option value={1}>{t("ST-T wave abnormality")}</option>
                      <option value={2}>{t("Left ventricular hypertrophy")}</option>
                    </select>
                  </Field>

                  <Field id="oldpeak" label={t("ST segment depression (Oldpeak)")}>
                    <input
                      id="oldpeak"
                      type="number"
                      step="0.1"
                      min="0.0"
                      max="10.0"
                      value={formData.oldpeak}
                      onChange={(e) => handleInputChange("oldpeak", parseFloat(e.target.value) || 0)}
                      className={inputClass}
                      required
                    />
                  </Field>

                  <Field id="slope" label={t("ST segment slope")}>
                    <select
                      id="slope"
                      value={formData.slope}
                      onChange={(e) => handleInputChange("slope", parseInt(e.target.value))}
                      className={inputClass}
                      required
                    >
                      <option value={0}>{t("Upsloping")}</option>
                      <option value={1}>{t("Flat")}</option>
                      <option value={2}>{t("Downsloping")}</option>
                    </select>
                  </Field>
                </FormSection>

                <div className="flex flex-col gap-3 border-t pt-6 sm:flex-row sm:justify-end">
                  <Button asChild variant="outline">
                    <Link href="/services">{t("Back to services")}</Link>
                  </Button>
                  <Button
                    type="submit"
                    disabled={loading}
                    className="bg-primary px-8 text-white hover:bg-primary/90"
                  >
                    {loading ? (
                      <>
                        <div className="mr-2 h-4 w-4 animate-spin rounded-full border-b-2 border-white" />
                        {t("Analyzing your information...")}
                      </>
                    ) : (
                      t("Assess your likelihood of heart disease")
                    )}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <aside className="space-y-6">
            <Card className="rounded-2xl border shadow-sm">
              <CardContent className="p-6">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10">
                    <ClipboardList className="h-5 w-5 text-primary" />
                  </div>
                  <h2 className="font-semibold text-secondary">{t("Before you begin")}</h2>
                </div>
                <ul className="mt-4 space-y-2.5">
                  {BEFORE_YOU_BEGIN.map((tip) => (
                    <li key={tip} className="flex gap-2.5 text-sm leading-5 text-gray-600">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                      {t(tip)}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>

            <Card className="rounded-2xl border shadow-sm">
              <CardContent className="p-6">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10">
                    <Lock className="h-5 w-5 text-primary" />
                  </div>
                  <h2 className="font-semibold text-secondary">{t("Your data privacy")}</h2>
                </div>
                <p className="mt-3 text-sm leading-6 text-gray-600">
                  {t("Your health information is transmitted securely and is not shared publicly.")}
                </p>
              </CardContent>
            </Card>

            <div role="note" className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
              <div className="flex gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                <div>
                  <p className="text-sm font-semibold text-amber-900">{t("When should you seek urgent medical care?")}</p>
                  <p className="mt-1 text-sm leading-5 text-amber-800">
                    {t("Chest pain or pressure, shortness of breath, fainting, or pain spreading to your arm or jaw may be signs of a heart emergency. Call emergency services immediately; do not use this tool instead of seeking medical help.")}
                  </p>
                </div>
              </div>
            </div>
          </aside>
        </div>

        <p className="mx-auto mt-10 max-w-3xl text-center text-xs leading-5 text-gray-500">
          <strong className="font-semibold text-gray-600">{t("Medical disclaimer:")}</strong>{" "}
          {t("This assessment is for informational purposes only and is not a medical diagnosis or a substitute for professional medical advice. Always consult a qualified healthcare professional about your health.")}
        </p>
      </main>
    </div>
  )
}