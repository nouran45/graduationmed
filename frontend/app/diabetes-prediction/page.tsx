import { AlertTriangle, CheckCircle2, ClipboardList, Lock } from "lucide-react"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { DiabetesRiskPredictor } from "@/components/diabetes-risk-predictor"
import { SiteHeader } from "@/components/site-header"
import { PageHero } from "@/components/page-hero"

const BEFORE_YOU_BEGIN = [
  "Have your most recent blood test report nearby",
  "Upload the report, or enter the values by hand",
  "Enter values exactly as they appear on your report",
  "Leave a field blank only if you do not know the value",
]

export default function DiabetesPage() {
  return (
    <div className="min-h-screen bg-muted/40">
      <SiteHeader activeHref="/diabetes-prediction" />

      <PageHero
        crumbs={[
          { label: "Home", href: "/" },
          { label: "Lab Assessments", href: "/lab-assessments" },
          { label: "Diabetes Assessment" },
        ]}
        badge="Clinical risk screening"
        title="Diabetes Assessment"
        description="Understand your blood sugar results by entering laboratory measurements or uploading a recent blood test report. The assessment highlights potential risk factors and provides personalised recommendations to discuss with your clinician."
        highlights={[
          "Based on laboratory measurements",
          "Enter values or upload a blood test report",
          "Personalised recommendations with your result",
        ]}
      />

      <main className="container mx-auto max-w-6xl px-4 py-10">
        {/* Before you begin */}
        <div className="mb-6 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
          <Card className="rounded-2xl border shadow-sm">
            <CardContent className="p-6">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10">
                  <ClipboardList className="h-5 w-5 text-primary" />
                </div>
                <h2 className="font-semibold text-secondary">Before you begin</h2>
              </div>

              <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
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
        </div>

        {/* Assessment form */}
        <Card className="overflow-hidden rounded-2xl border shadow-sm">
          <CardHeader className="border-b bg-muted/30">
            <CardTitle className="text-lg text-secondary">Your health information</CardTitle>
            <CardDescription>
              Enter your laboratory measurements or upload a report to receive your assessment.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-6">
            <DiabetesRiskPredictor laboratoryOnly />
          </CardContent>
        </Card>

        {/* Urgent care */}
        <div role="note" className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <div className="flex gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <div>
              <p className="text-sm font-semibold text-amber-900">When to seek urgent care</p>
              <p className="mt-1 text-sm leading-5 text-amber-800">
                If you experience extreme thirst, persistent vomiting, confusion, unusual drowsiness,
                fruity-smelling breath, or difficulty breathing, contact a healthcare professional or
                emergency services immediately instead of using this tool.
              </p>
            </div>
          </div>
        </div>

        {/* Disclaimer */}
        <p className="mx-auto mt-10 max-w-3xl text-center text-xs leading-5 text-gray-500">
          <strong className="font-semibold text-gray-600">Medical disclaimer:</strong> This assessment
          supports clinical screening for informational purposes only. It is not a diagnosis and does not
          replace a confirmed medical diagnosis or professional medical advice. Always consult a qualified
          healthcare professional about your blood sugar.
        </p>
      </main>
    </div>
  )
}