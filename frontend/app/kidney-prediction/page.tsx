"use client"
import { AlertTriangle, CheckCircle2, ClipboardList, Lock } from "lucide-react"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { KidneyDiseasePredictor } from "@/components/kidney-disease-predictor"
import { SiteHeader } from "@/components/site-header"
import { PageHero } from "@/components/page-hero"
import { useLanguage } from "@/lib/i18n"

const BEFORE_YOU_BEGIN = [
    "Prepare your most recent medical test results",
    "Use your latest blood pressure readings if available",
    "Enter values exactly as they appear on your test report",
    "Leave a field blank only if you do not know its value",
]

export default function KidneyPredictionPage() {
    const { t } = useLanguage()

    return (
        <div className="min-h-screen bg-muted/40">
            <SiteHeader activeHref="/kidney-prediction" />

            <PageHero
                crumbs={[
                    { label: t("Home"), href: "/" },
                    { label: t("Laboratory assessments"), href: "/lab-assessments" },
                    { label: t("Kidney health assessment") },
                ]}
                badge={t("Preliminary health risk assessment")}
                title={t("Kidney disease risk assessment")}
                description={t("Assess your likelihood of kidney disease using medical indicators and laboratory test results. This assessment helps identify potential risk factors and provides personalized recommendations to discuss with your doctor.")}
                highlights={[
                    t("Based on medical indicators and laboratory results"),
                    t("Helps identify potential risk factors early"),
                    t("Provides personalized recommendations with your results"),
                ]}
            />

            <main className="container mx-auto max-w-6xl px-4 py-10">
                {/* قبل ما تبدأ */}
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
                                {t("Your health data is transmitted securely and is not shared publicly.")}
                            </p>
                        </CardContent>
                    </Card>
                </div>

                {/* نموذج التقييم */}
                <Card className="overflow-hidden rounded-2xl border shadow-sm">
                    <CardHeader className="border-b bg-muted/30">
                        <CardTitle className="text-lg text-secondary">{t("Your health information")}</CardTitle>
                        <CardDescription>{t("Complete the required information to receive a risk assessment.")}</CardDescription>
                    </CardHeader>
                    <CardContent className="p-6">
                        <KidneyDiseasePredictor />
                    </CardContent>
                </Card>

                {/* Urgent care guidance */}
                <div role="note" className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-5">
                    <div className="flex gap-3">
                        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                        <div>
                            <p className="text-sm font-semibold text-amber-900">{t("When should you seek urgent medical care?")}</p>
                            <p className="mt-1 text-sm leading-5 text-amber-800">
                                {t("If you have severe swelling, a marked decrease in urine, chest pain, confusion, or difficulty breathing, contact a doctor or emergency services immediately instead of using this tool.")}
                            </p>
                        </div>
                    </div>
                </div>

                {/* Medical disclaimer */}
                <p className="mx-auto mt-10 max-w-3xl text-center text-xs leading-5 text-gray-500">
                    {t("For informational purposes only; not a diagnosis or a substitute for professional medical advice.")}
                </p>
            </main>
        </div>
    )
}