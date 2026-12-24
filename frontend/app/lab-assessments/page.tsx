"use client"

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
import { useLanguage } from "@/lib/i18n"

type Assessment = {
    title: string
    description: string
    features: string[]
    href: string
    tag: string
    icon: LucideIcon
    accent: "rose" | "sky" | "violet" | "amber"
}

const ASSESSMENTS: Assessment[] = [
    {
        title: "Heart Disease Risk",
        description:
            "Assess potential cardiovascular risk by reviewing 11 health indicators, including blood pressure, cholesterol, heart rate, and exertional chest pain.",
        features: ["Age & sex", "Blood pressure", "Cholesterol", "Max heart rate", "ST depression", "Chest pain type"],
        href: "/heart-assessment",
        tag: "AI-assisted",
        icon: HeartPulse,
        accent: "rose",
    },
    {
        title: "Diabetes Health Center",
        description:
            "Review a laboratory report or enter blood test measurements.",
        features: ["HbA1c", "Plasma glucose", "Report upload"],
        href: "/diabetes-prediction",
        tag: "Three assessment methods",
        icon: FlaskConical,
        accent: "sky",
    },
    {
        title: "Kidney Disease Risk",
        description:
            "Assess chronic kidney disease risk using 19 health indicators, including serum creatinine, urea, hemoglobin, and urinalysis results to support early screening.",
        features: ["Serum creatinine", "Blood urea", "Hemoglobin", "Blood pressure", "Specific gravity", "Albumin"],
        href: "/kidney-prediction",
        tag: "AI-assisted",
        icon: Activity,
        accent: "violet",
    },
    {
        title: "Anemia Detection",
        description:
            "Review complete blood count indicators such as hemoglobin, MCH, MCHC, and MCV to help identify anemia patterns and present relevant guidance.",
        features: ["Hemoglobin (g/L)", "MCH", "MCHC", "MCV", "Gender"],
        href: "/anemia-prediction",
        tag: "AI-assisted",
        icon: Droplets,
        accent: "amber",
    },
]

const accentStyles: Record<
    Assessment["accent"],
    { icon: string; glow: string; pill: string; hover: string }
> = {
    rose: {
        icon: "bg-rose-50 text-rose-600 group-hover:bg-rose-100",
        glow: "from-rose-500/10",
        pill: "bg-rose-50 text-rose-700",
        hover: "group-hover:border-rose-200",
    },
    sky: {
        icon: "bg-sky-50 text-sky-600 group-hover:bg-sky-100",
        glow: "from-sky-500/10",
        pill: "bg-sky-50 text-sky-700",
        hover: "group-hover:border-sky-200",
    },
    violet: {
        icon: "bg-violet-50 text-violet-600 group-hover:bg-violet-100",
        glow: "from-violet-500/10",
        pill: "bg-violet-50 text-violet-700",
        hover: "group-hover:border-violet-200",
    },
    amber: {
        icon: "bg-amber-50 text-amber-600 group-hover:bg-amber-100",
        glow: "from-amber-500/10",
        pill: "bg-amber-50 text-amber-700",
        hover: "group-hover:border-amber-200",
    },
}

export default function LabAssessmentsPage() {
    const { t } = useLanguage()
    return (
        <div className="min-h-screen bg-[#f7faf9] text-secondary">
            <SiteHeader activeHref="/lab-assessments" />

            <PageHero
                crumbs={[{ label: "Home", href: "/" }, { label: "Lab Assessments" }]}
                badge="Laboratory-based screening"
                title="Laboratory Assessments"
                description="Choose an assessment to review its questions and supported measurements. Each tool guides you step by step and presents a result you can discuss with your care team."
                highlights={[
                    "Initial screening for heart, diabetes, kidney, and anemia concerns",
                    "Enter results or upload a laboratory report",
                    "Results to review with your clinician",
                ]}
            />

            <main className="container mx-auto max-w-6xl px-4 py-10">
                {/* Disclaimer banner */}
                <div
                    role="note"
                    className="mb-8 flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700"
                >
                    <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                    <p className="leading-6">
                        {t("This assessment provides health insights and does not replace professional medical advice.")}
                    </p>
                </div>

                {/* Quick diabetes entry */}
                <details className="group mb-8 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-5 transition-colors hover:bg-sky-50/40 [&::-webkit-details-marker]:hidden">
                        <div className="flex items-center gap-3">
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                                <FlaskConical className="h-5 w-5" />
                            </div>
                            <div>
                                <p className="font-semibold text-secondary">{t("Quick entry: HbA1c or plasma glucose")}</p>
                                <p className="mt-1 text-sm text-gray-500">
                                    {t("Enter HbA1c or plasma glucose results from your laboratory report without leaving this page.")}
                                </p>
                            </div>
                        </div>
                        <ChevronDown className="h-5 w-5 shrink-0 text-gray-400 transition-transform group-open:rotate-180" />
                    </summary>
                    <div className="border-t border-gray-100 bg-sky-50/20 p-6">
                        <div className="mx-auto max-w-2xl">
                            <p className="mb-4 text-sm leading-6 text-gray-600">
                                {t("Review your measurements carefully before saving them to your health record.")}
                            </p>
                            <DiabetesRiskPredictor laboratoryOnly />
                        </div>
                    </div>
                </details>

                {/* Assessment cards */}
                <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                    {ASSESSMENTS.map((assessment) => {
                        const Icon = assessment.icon
                        const style = accentStyles[assessment.accent]

                        return (
                            <Link
                                key={assessment.href}
                                href={assessment.href}
                                className="group block rounded-2xl focus:outline-none focus-visible:ring-4 focus-visible:ring-primary/20"
                            >
                                <Card
                                    className={`relative h-full overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm transition duration-300 group-hover:-translate-y-1 group-hover:shadow-xl ${style.hover}`}
                                >
                                    <CardContent className="flex h-full flex-col p-0">
                                        <div className="relative border-b border-gray-100 bg-[#fbfcfc] px-6 pb-5 pt-6">
                                            <div className={`pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b ${style.glow} to-transparent opacity-0 transition-opacity group-hover:opacity-100`} />

                                            <div className="relative flex items-start justify-between gap-4">
                                                <div className="flex items-center gap-4">
                                                    <div className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl transition ${style.icon}`}>
                                                        <Icon className="h-7 w-7" />
                                                    </div>
                                                    <div>
                                                        <h2 className="text-lg font-bold text-secondary transition-colors group-hover:text-primary">
                                                            {t(assessment.title)}
                                                        </h2>
                                                        <span className={`mt-2 inline-block rounded-full px-3 py-1 text-xs font-semibold ${style.pill}`}>
                                                            {t(assessment.tag)}
                                                        </span>
                                                    </div>
                                                </div>
                                                <ArrowRight className="mt-1 h-5 w-5 shrink-0 text-gray-300 opacity-0 transition-all group-hover:translate-x-1 group-hover:opacity-100" />
                                            </div>
                                        </div>

                                        <div className="flex flex-1 flex-col bg-white px-6 py-5">
                                            <p className="mb-5 text-sm leading-7 text-gray-600">
                                                {t(assessment.description)}
                                            </p>

                                            <div className="mt-auto flex flex-wrap gap-2">
                                                {assessment.features.map((feature) => (
                                                    <span
                                                        key={feature}
                                                        className="rounded-full border border-gray-100 bg-[#f7faf9] px-3 py-1.5 text-xs font-medium text-gray-600"
                                                    >
                                                        {t(feature)}
                                                    </span>
                                                ))}
                                            </div>

                                            <div className="mt-6 flex items-center justify-between border-t border-gray-100 pt-5">
                                                <span className="text-sm font-bold text-secondary">
                                                    {t("Start assessment")}
                                                </span>
                                                <span className="inline-flex items-center gap-2 rounded-xl bg-primary/5 px-4 py-2.5 text-sm font-bold text-primary transition group-hover:bg-primary group-hover:text-white">
                                                    {t("Start now")}
                                                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                                                </span>
                                            </div>
                                        </div>
                                    </CardContent>
                                </Card>
                            </Link>
                        )
                    })}
                </div>

            </main>
        </div>
    )
}