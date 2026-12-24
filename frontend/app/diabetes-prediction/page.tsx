
"use client"

import { AlertTriangle, CheckCircle2, ClipboardList, Lock } from "lucide-react"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { DiabetesRiskPredictor } from "@/components/diabetes-risk-predictor"
import { SiteHeader } from "@/components/site-header"
import { PageHero } from "@/components/page-hero"
import { useLanguage } from "@/lib/i18n"

const BEFORE_YOU_BEGIN = [
  "Prepare your latest blood test report before you begin.",
  "Upload a test report or enter your results manually.",
  "Enter each value exactly as it appears on the report.",
  "Leave a field blank if you don't know its value.",
]

export default function DiabetesPage() {
  const { t } = useLanguage()

  return (
    <div className="min-h-screen bg-muted/40">
      <SiteHeader activeHref="/diabetes-prediction" />

      <PageHero
        breadcrumbLabel={t("Breadcrumb")}
        crumbs={[
          { label: t("Home"), href: "/" },
          { label: t("Laboratory assessments"), href: "/lab-assessments" },
          { label: t("Diabetes risk assessment") },
        ]}
        badge={t("Initial health risk screening")}
        title={t("Diabetes risk assessment")}
        description={t("Understand your blood glucose test results by entering laboratory results or uploading your latest report. This assessment helps identify potential risk factors and offers guidance to discuss with your doctor.")}
        highlights={[
          t("Assessment based on laboratory results"),
          t("Enter results manually or upload a test report"),
          t("Guidance based on your assessment result"),
        ]}
      />

      <main className="container mx-auto max-w-6xl px-4 py-10">
        <div className="mb-6 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
          <Card className="rounded-2xl border shadow-sm">
            <CardContent className="p-6">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10">
                  <ClipboardList className="h-5 w-5 text-primary" />
                </div>
                <h2 className="font-semibold text-secondary">{t("Before you begin")}</h2>
              </div>

              <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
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
                {t("Your health information is processed securely and is not public or shared openly.")}
              </p>
            </CardContent>
          </Card>
        </div>

        {/* نموذج التقييم */}
        <Card className="overflow-hidden rounded-2xl border shadow-sm">
          <CardHeader className="border-b bg-muted/30">
            <CardTitle className="text-lg text-secondary">{t("Your health information")}</CardTitle>
            <CardDescription>
              {t("Enter your laboratory results or upload a test report to complete the assessment.")}
            </CardDescription>
          </CardHeader>
          <CardContent className="p-6">
            <DiabetesRiskPredictor laboratoryOnly />
          </CardContent>
        </Card>

        <div role="note" className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <div className="flex gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <div>
              <p className="text-sm font-semibold text-amber-900">{t("When should you seek urgent medical care?")}</p>
              <p className="mt-1 text-sm leading-5 text-amber-800">
                {t("If you have severe thirst, persistent vomiting, confusion, unusual drowsiness, fruity-smelling breath, or difficulty breathing, seek emergency medical care immediately. Do not rely on this tool in these situations.")}
              </p>
            </div>
          </div>
        </div>

        <p className="mx-auto mt-10 max-w-3xl text-center text-xs leading-5 text-gray-500">
          <strong className="font-semibold text-gray-600">{t("Medical disclaimer:")}</strong>{" "}
          {t("This assessment is for initial health risk screening and informational purposes only. It is not a medical diagnosis or a substitute for medical tests or advice from a qualified healthcare professional. Always discuss blood glucose test results and appropriate next steps with a qualified healthcare professional.")}
        </p>
      </main>
    </div>
  )
}
