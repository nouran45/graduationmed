import Link from "next/link"
import type { LucideIcon } from "lucide-react"
import {
    Activity,
    AlertCircle,
    ArrowRight,
    ChevronDown,
    Droplets,
    FlaskConical,
    HeartPulse,
} from "lucide-react"

import { Card, CardContent } from "@/components/ui/card"
import { DiabetesRiskPredictor } from "@/components/diabetes-risk-predictor"
import { SiteHeader } from "@/components/site-header"
import { PageHero } from "@/components/page-hero"

type Assessment = {
    title: string
    description: string
    features: string[]
    href: string
    tag: string
    icon: LucideIcon
    color: string
    bg: string
    border: string
    badge: string
}

const ASSESSMENTS: Assessment[] = [
    {
        title: "Heart Disease Risk",
        description:
            "Assess your cardiovascular risk using 11 clinical indicators including blood pressure, cholesterol, ST depression, and exercise-induced angina.",
        features: ["Age & sex", "Blood pressure", "Cholesterol", "Max heart rate", "ST depression", "Chest pain type"],
        href: "/heart-assessment",
        tag: "AI-powered",
        icon: HeartPulse,
        color: "text-red-600",
        bg: "bg-red-50",
        border: "border-red-200",
        badge: "bg-red-100 text-red-700",
    },
    {
        title: "Diabetes Health Center",
        description: "Review a laboratory report or enter blood test measurements.",
        features: ["HbA1c", "Plasma glucose", "Report upload"],
        href: "/diabetes-prediction",
        tag: "Three assessment methods",
        icon: FlaskConical,
        color: "text-blue-600",
        bg: "bg-blue-50",
        border: "border-blue-200",
        badge: "bg-blue-100 text-blue-700",
    },
    {
        title: "Kidney Disease Risk",
        description:
            "Comprehensive chronic kidney disease risk evaluation using 19 clinical parameters including serum creatinine, blood urea, hemoglobin, and urinalysis markers for early-stage detection.",
        features: ["Serum creatinine", "Blood urea", "Hemoglobin", "Blood pressure", "Specific gravity", "Albumin"],
        href: "/kidney-prediction",
        tag: "AI-powered",
        icon: Activity,
        color: "text-purple-600",
        bg: "bg-purple-50",
        border: "border-purple-200",
        badge: "bg-purple-100 text-purple-700",
    },
    {
        title: "Anemia Detection",
        description:
            "AI-powered analysis of complete blood count parameters (hemoglobin, MCH, MCHC, and MCV) to detect anemia types and provide personalised treatment recommendations.",
        features: ["Hemoglobin (g/L)", "MCH", "MCHC", "MCV", "Gender"],
        href: "/anemia-prediction",
        tag: "AI-powered",
        icon: Droplets,
        color: "text-orange-600",
        bg: "bg-orange-50",
        border: "border-orange-200",
        badge: "bg-orange-100 text-orange-700",
    },
]

export default function LabAssessmentsPage() {
    return (
        <div className="min-h-screen bg-muted/40">
            <SiteHeader activeHref="/lab-assessments" />

            <PageHero
                crumbs={[{ label: "Home", href: "/" }, { label: "Lab Assessments" }]}
                badge="Laboratory-based screening"
                title="Laboratory Assessments"
                description="Choose an assessment to review its questions and supported measurements. Each tool guides you step by step and presents a result you can discuss with your care team."
                highlights={[
                    "Heart, diabetes, kidney and anemia screening",
                    "Enter values or upload a lab report",
                    "Results to review with your clinician",
                ]}
            />

            <main className="container mx-auto max-w-6xl px-4 py-10">
                {/* Disclaimer banner */}
                <div role="note" className="mb-8 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                    <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                    <p>
                        These tools are for informational screening only and are not a substitute for professional
                        medical diagnosis. Always consult a qualified healthcare provider with your results.
                    </p>
                </div>

                {/* Quick diabetes entry */}
                <details className="group mb-8 overflow-hidden rounded-2xl border bg-white shadow-sm">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-5 [&::-webkit-details-marker]:hidden">
                        <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
                                <FlaskConical className="h-5 w-5 text-primary" />
                            </div>
                            <div>
                                <p className="font-semibold text-secondary">Quick entry: HbA1c or plasma glucose</p>
                                <p className="text-sm text-gray-500">Enter measurements from a lab report without leaving this page.</p>
                            </div>
                        </div>
                        <ChevronDown className="h-5 w-5 shrink-0 text-gray-400 transition-transform group-open:rotate-180" />
                    </summary>
                    <div className="border-t bg-muted/20 p-6">
                        <div className="mx-auto max-w-2xl">
                            <p className="mb-4 text-sm text-gray-600">
                                Review your measurements before saving them to your patient history.
                            </p>
                            <DiabetesRiskPredictor laboratoryOnly />
                        </div>
                    </div>
                </details>

                {/* Assessment cards */}
                <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                    {ASSESSMENTS.map((assessment) => {
                        const Icon = assessment.icon

                        return (
                            <Link
                                key={assessment.href}
                                href={assessment.href}
                                className="group block rounded-2xl focus:outline-none focus-visible:ring-4 focus-visible:ring-primary/20"
                            >
                                <Card className="h-full overflow-hidden rounded-2xl border shadow-sm transition-all duration-200 group-hover:-translate-y-1 group-hover:shadow-lg">
                                    <CardContent className="flex h-full flex-col p-0">
                                        <div className={`${assessment.bg} ${assessment.border} border-b px-6 pb-5 pt-6`}>
                                            <div className="flex items-start justify-between gap-4">
                                                <div className="flex items-center gap-4">
                                                    <div
                                                        className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border bg-white ${assessment.border}`}
                                                    >
                                                        <Icon className={`h-7 w-7 ${assessment.color}`} />
                                                    </div>
                                                    <div>
                                                        <h2 className={`text-lg font-bold ${assessment.color}`}>{assessment.title}</h2>
                                                        <span
                                                            className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-medium ${assessment.badge}`}
                                                        >
                                                            {assessment.tag}
                                                        </span>
                                                    </div>
                                                </div>
                                                <ArrowRight
                                                    className={`mt-1 h-5 w-5 shrink-0 opacity-0 transition-all group-hover:translate-x-1 group-hover:opacity-100 ${assessment.color}`}
                                                />
                                            </div>
                                        </div>

                                        <div className="flex flex-1 flex-col bg-white px-6 py-5">
                                            <p className="mb-5 text-sm leading-relaxed text-gray-600">{assessment.description}</p>

                                            <div className="mt-auto flex flex-wrap gap-2">
                                                {assessment.features.map((feature) => (
                                                    <span key={feature} className="rounded-full bg-muted px-2.5 py-1 text-xs text-gray-600">
                                                        {feature}
                                                    </span>
                                                ))}
                                            </div>

                                            <div className={`mt-5 flex items-center gap-1.5 text-sm font-medium ${assessment.color}`}>
                                                Start assessment
                                                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                                            </div>
                                        </div>
                                    </CardContent>
                                </Card>
                            </Link>
                        )
                    })}
                </div>

                <p className="mx-auto mt-10 max-w-3xl text-center text-xs leading-5 text-gray-500">
                    <strong className="font-semibold text-gray-600">Medical disclaimer:</strong> Discuss screening
                    results and laboratory measurements with your care team.
                </p>
            </main>
        </div>
    )
}