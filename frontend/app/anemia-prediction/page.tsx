"use client"

import { useState } from "react"
import type { ReactNode } from "react"
import { useRouter } from "next/navigation"
import { AlertTriangle, CheckCircle2, ClipboardList, Droplets, Lock } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { SiteHeader } from "@/components/site-header"
import { PageHero } from "@/components/page-hero"

const inputClass =
  "w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-secondary shadow-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"

const BEFORE_YOU_BEGIN = [
  "Have your recent complete blood count (CBC) report nearby",
  "Use values from a recent test, ideally within the last few months",
  "Enter values exactly as they appear on your report",
  "Check the units on your report match the units shown in each field",
]

const REFERENCE_RANGES = [
  { label: "Hemoglobin", range: "Men 130–170 g/L · Women 120–150 g/L" },
  { label: "MCH", range: "27–31 pg" },
  { label: "MCHC", range: "32–36 g/dL" },
  { label: "MCV", range: "80–100 fL" },
]

function Field({
  id,
  label,
  hint,
  children,
}: {
  id: string
  label: string
  hint: string
  children: ReactNode
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-secondary">
        {label}
      </label>
      {children}
      <p className="mt-1.5 text-xs leading-5 text-gray-500">{hint}</p>
    </div>
  )
}

export default function AnemiaPrediction() {
  const router = useRouter()
  const [formData, setFormData] = useState({
    gender: "",
    hemoglobin: "",
    mch: "",
    mchc: "",
    mcv: "",
  })

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    try {
      // Convert form data to numbers
      const apiData = {
        gender: formData.gender,
        hemoglobin: Number(formData.hemoglobin),
        mch: Number(formData.mch),
        mchc: Number(formData.mchc),
        mcv: Number(formData.mcv),
      }

      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000"}/predict-anemia`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          },
          body: JSON.stringify(apiData),
        }
      )

      if (!response.ok) {
        throw new Error(`API error: ${response.status}`)
      }

      const result = await response.json()

      sessionStorage.setItem("anemiaResults", JSON.stringify(result))
      router.push("/anemia-prediction/results")
    } catch (caught) {
      console.error("Submission error:", caught)
      setError("We could not analyse your results. Please check your values and try again.")
    } finally {
      setLoading(false)
    }
  }

  const handleInputChange = (field: string, value: string) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }))
  }

  const isFormValid = () => {
    return formData.gender && formData.hemoglobin && formData.mch && formData.mchc && formData.mcv
  }

  return (
    <div className="min-h-screen bg-muted/40">
      <SiteHeader activeHref="/lab-assessments" />

      <PageHero
        crumbs={[
          { label: "Home", href: "/" },
          { label: "Lab Assessments", href: "/lab-assessments" },
          { label: "Anemia Assessment" },
        ]}
        badge="Laboratory-based screening"
        title="Anemia Assessment"
        description="Enter your complete blood count (CBC) parameters to evaluate your risk of anemia and identify the patterns that may point to its type."
        highlights={[
          "Uses hemoglobin, MCH, MCHC and MCV",
          "Gender-specific reference ranges",
          "Clear explanation of what your results may indicate",
        ]}
      />

      <main className="container mx-auto max-w-6xl px-4 py-10">
        <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
          <div className="space-y-6">
            <Card className="overflow-hidden rounded-2xl border shadow-sm">
              <CardHeader className="border-b bg-muted/30">
                <CardTitle className="flex items-center gap-2 text-lg text-secondary">
                  <Droplets className="h-5 w-5 text-primary" />
                  Blood test parameters
                </CardTitle>
                <CardDescription>
                  Enter your CBC values below. Reference ranges may vary between laboratories.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-6">
                <form onSubmit={handleSubmit} className="space-y-6">
                  {error && (
                    <div
                      role="alert"
                      className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
                    >
                      {error}
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                    <Field
                      id="gender"
                      label="Gender"
                      hint="Gender-specific reference ranges are used for accurate assessment."
                    >
                      <select
                        id="gender"
                        className={inputClass}
                        value={formData.gender}
                        onChange={(e) => handleInputChange("gender", e.target.value)}
                        required
                      >
                        <option value="">Choose gender</option>
                        <option value="male">Male</option>
                        <option value="female">Female</option>
                      </select>
                    </Field>

                    <Field
                      id="hemoglobin"
                      label="Hemoglobin (g/L)"
                      hint="Normal range: men 130–170 g/L, women 120–150 g/L."
                    >
                      <input
                        id="hemoglobin"
                        type="number"
                        className={inputClass}
                        placeholder="e.g., 135"
                        value={formData.hemoglobin}
                        onChange={(e) => handleInputChange("hemoglobin", e.target.value)}
                        required
                      />
                    </Field>

                    <Field
                      id="mch"
                      label="MCH, mean corpuscular hemoglobin (pg)"
                      hint="Normal range: 27–31 pg. Average hemoglobin in each red blood cell."
                    >
                      <input
                        id="mch"
                        type="number"
                        step="0.1"
                        className={inputClass}
                        placeholder="e.g., 27.5"
                        value={formData.mch}
                        onChange={(e) => handleInputChange("mch", e.target.value)}
                        required
                      />
                    </Field>

                    <Field
                      id="mchc"
                      label="MCHC, mean corpuscular hemoglobin concentration (g/dL)"
                      hint="Normal range: 32–36 g/dL. Hemoglobin concentration in red blood cells."
                    >
                      <input
                        id="mchc"
                        type="number"
                        step="0.1"
                        className={inputClass}
                        placeholder="e.g., 33.5"
                        value={formData.mchc}
                        onChange={(e) => handleInputChange("mchc", e.target.value)}
                        required
                      />
                    </Field>

                    <Field
                      id="mcv"
                      label="MCV, mean corpuscular volume (fL)"
                      hint="Normal range: 80–100 fL. Average size of red blood cells."
                    >
                      <input
                        id="mcv"
                        type="number"
                        className={inputClass}
                        placeholder="e.g., 88"
                        value={formData.mcv}
                        onChange={(e) => handleInputChange("mcv", e.target.value)}
                        required
                      />
                    </Field>

                    <div>
                      <p className="mb-1.5 text-sm font-medium text-secondary">Parameter interpretation guide</p>
                      <div className="rounded-lg border bg-muted/40 p-3 text-sm leading-6 text-gray-600">
                        <p>
                          <strong className="text-secondary">Low MCV + low MCH:</strong> microcytic hypochromic
                          anemia
                        </p>
                        <p>
                          <strong className="text-secondary">High MCV:</strong> macrocytic anemia
                        </p>
                        <p>
                          <strong className="text-secondary">Normal MCV:</strong> normocytic anemia
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex justify-end border-t pt-6">
                    <Button
                      type="submit"
                      className="bg-primary px-8 text-white hover:bg-primary/90"
                      disabled={!isFormValid() || loading}
                    >
                      {loading ? (
                        <>
                          <div className="mr-2 h-4 w-4 animate-spin rounded-full border-b-2 border-white" />
                          Analyzing...
                        </>
                      ) : (
                        "Analyze blood parameters"
                      )}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>

            <Card className="rounded-2xl border shadow-sm">
              <CardContent className="p-6">
                <h2 className="font-semibold text-secondary">About anemia detection</h2>
                <div className="mt-3 space-y-3 text-sm leading-6 text-gray-600">
                  <p>
                    <strong className="text-secondary">Anemia</strong> is a medical condition characterized by a
                    deficiency in the number or quality of red blood cells, leading to reduced oxygen-carrying
                    capacity of the blood. This assessment analyzes key Complete Blood Count (CBC) parameters to
                    evaluate your risk of anemia and identify potential types.
                  </p>
                  <p>
                    The parameters we analyze include hemoglobin levels (oxygen-carrying protein), Mean
                    Corpuscular Hemoglobin (MCH, the average hemoglobin per red blood cell), Mean Corpuscular
                    Hemoglobin Concentration (MCHC, the hemoglobin concentration in red blood cells), and Mean
                    Corpuscular Volume (MCV, the average red blood cell size).
                  </p>
                  <p>
                    These values help differentiate between various types of anemia including iron-deficiency
                    anemia, vitamin B12 deficiency, folate deficiency anemia, and hemolytic anemias.
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>

          <aside className="space-y-6">
            <Card className="rounded-2xl border shadow-sm">
              <CardContent className="p-6">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10">
                    <ClipboardList className="h-5 w-5 text-primary" />
                  </div>
                  <h2 className="font-semibold text-secondary">Before you begin</h2>
                </div>
                <ul className="mt-4 space-y-2.5">
                  {BEFORE_YOU_BEGIN.map((tip) => (
                    <li key={tip} className="flex gap-2.5 text-sm leading-5 text-gray-600">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                      {tip}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>

            <Card className="rounded-2xl border shadow-sm">
              <CardContent className="p-6">
                <h2 className="font-semibold text-secondary">Typical reference ranges</h2>
                <dl className="mt-4 divide-y text-sm">
                  {REFERENCE_RANGES.map((item) => (
                    <div key={item.label} className="flex justify-between gap-4 py-2.5">
                      <dt className="font-medium text-secondary">{item.label}</dt>
                      <dd className="text-right text-gray-600">{item.range}</dd>
                    </div>
                  ))}
                </dl>
              </CardContent>
            </Card>

            <Card className="rounded-2xl border shadow-sm">
              <CardContent className="p-6">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10">
                    <Lock className="h-5 w-5 text-primary" />
                  </div>
                  <h2 className="font-semibold text-secondary">Your privacy</h2>
                </div>
                <p className="mt-3 text-sm leading-6 text-gray-600">
                  Your health information is transmitted securely and is never shared publicly.
                </p>
              </CardContent>
            </Card>

            <div role="note" className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
              <div className="flex gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                <div>
                  <p className="text-sm font-semibold text-amber-900">When to seek urgent care</p>
                  <p className="mt-1 text-sm leading-5 text-amber-800">
                    Severe shortness of breath, chest pain, fainting, a rapid heartbeat at rest, or
                    black or bloody stools need immediate medical attention. Contact a healthcare
                    professional or emergency services instead of using this tool.
                  </p>
                </div>
              </div>
            </div>
          </aside>
        </div>

        <p className="mx-auto mt-10 max-w-3xl text-center text-xs leading-5 text-gray-500">
          <strong className="font-semibold text-gray-600">Medical disclaimer:</strong> This tool is
          for informational purposes only and is not a substitute for professional medical advice.
          Always consult a healthcare professional for proper diagnosis and treatment. Reference
          ranges may vary between laboratories.
        </p>
      </main>
    </div>
  )
}