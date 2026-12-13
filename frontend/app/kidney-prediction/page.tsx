import { AlertTriangle, CheckCircle2, ClipboardList, Lock } from "lucide-react"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { KidneyDiseasePredictor } from "@/components/kidney-disease-predictor"
import { SiteHeader } from "@/components/site-header"
import { PageHero } from "@/components/page-hero"

const BEFORE_YOU_BEGIN = [
    "Have your most recent lab results nearby",
    "Use recent blood pressure readings if you have them",
    "Enter values exactly as they appear on your report",
    "Leave a field blank only if you do not know the value",
]

export default function KidneyPredictionPage() {
    return (
        <div className="min-h-screen bg-muted/40">
            <SiteHeader activeHref="/kidney-prediction" />

            <PageHero
                crumbs={[
                    { label: "Home", href: "/" },
                    { label: "Lab Assessments", href: "/lab-assessments" },
                    { label: "Kidney Assessment" },
                ]}
                badge="Clinical risk screening"
                title="Kidney Disease Risk Assessment"
                description="Evaluate your risk of developing kidney disease using clinical parameters and laboratory values. The assessment highlights potential risk factors and provides personalised recommendations to discuss with your clinician."
                highlights={[
                    "Based on clinical parameters and lab values",
                    "Identifies potential risk factors early",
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
                        <CardDescription>Complete the fields below to receive your risk assessment.</CardDescription>
                    </CardHeader>
                    <CardContent className="p-6">
                        <KidneyDiseasePredictor />
                    </CardContent>
                </Card>

                {/* Urgent care */}
                <div role="note" className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-5">
                    <div className="flex gap-3">
                        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                        <div>
                            <p className="text-sm font-semibold text-amber-900">When to seek urgent care</p>
                            <p className="mt-1 text-sm leading-5 text-amber-800">
                                If you experience severe swelling, a sharp drop in urine output, chest pain, confusion,
                                or difficulty breathing, contact a healthcare professional or emergency services
                                immediately instead of using this tool.
                            </p>
                        </div>
                    </div>
                </div>

                {/* Disclaimer */}
                <p className="mx-auto mt-10 max-w-3xl text-center text-xs leading-5 text-gray-500">
                    <strong className="font-semibold text-gray-600">Medical disclaimer:</strong> This assessment
                    estimates risk for informational purposes only. It is not a diagnosis and is not a substitute
                    for professional medical advice, diagnosis, or treatment. Always consult a qualified
                    healthcare professional about your kidney health.
                </p>
            </main>
        </div>
    )
}