"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import {
    ArrowRight,
    Brain,
    CheckCircle2,
    ClipboardList,
    FlaskConical,
    Activity,
    ScanLine,
    Search,
    ShieldCheck,
    Sparkles,
    Info,
    Scan,
} from "lucide-react"

import { useLanguage } from "@/lib/i18n"
import { SiteHeader } from "@/components/site-header"

type Assessment = {
    title: string
    description: string
    href: string
    category: "Medical imaging" | "Laboratory" | "Skin assessment"
    label: string
    icon: typeof ScanLine
    accent: string
    available: boolean
}

const assessments: Assessment[] = [
    {
        title: "Skin Disease Checker",
        description:
            "Upload an image of the affected skin area for AI-assisted analysis that helps identify possible skin signs and provides preliminary information about the condition.",
        href: "/skin-checker",
        category: "Skin assessment",
        label: "Skin analysis",
        icon: Scan,
        accent: "rose",
        available: true,
    },
    {
        title: "X-ray Analysis",
        description:
            "Upload an X-ray for AI-assisted screening that helps identify signs that may require further medical review.",
        href: "/x-ray",
        category: "Medical imaging",
        label: "Image Analysis",
        icon: ScanLine,
        accent: "sky",
        available: true,
    },
    {
        title: "Lab Assessments",
        description:
            "Enter selected laboratory measurements and explore AI-assisted insights into related health indicators.",
        href: "/lab-assessments",
        category: "Laboratory",
        label: "Laboratory results analysis",
        icon: FlaskConical,
        accent: "violet",
        available: true,
    },
]

const filters = [
    "All assessments",
    "Skin assessment",
    "Medical imaging",
    "Laboratory",
] as const

const accentStyles: Record<string, { icon: string; glow: string; pill: string }> = {
    rose: {
        icon: "bg-rose-50 text-rose-600 group-hover:bg-rose-100",
        glow: "from-rose-500/10",
        pill: "bg-rose-50 text-rose-700",
    },
    sky: {
        icon: "bg-sky-50 text-sky-600 group-hover:bg-sky-100",
        glow: "from-sky-500/10",
        pill: "bg-sky-50 text-sky-700",
    },
    violet: {
        icon: "bg-violet-50 text-violet-600 group-hover:bg-violet-100",
        glow: "from-violet-500/10",
        pill: "bg-violet-50 text-violet-700",
    },
    amber: {
        icon: "bg-amber-50 text-amber-600 group-hover:bg-amber-100",
        glow: "from-amber-500/10",
        pill: "bg-amber-50 text-amber-700",
    },
}

const filterLabels: Record<(typeof filters)[number], string> = {
    "All assessments": "All assessments",
    "Skin assessment": "Skin assessment",
    "Medical imaging": "Medical imaging",
    "Laboratory": "Laboratory",
}

export default function HealthAssessmentsPage() {
    const { t, language } = useLanguage()
    const [activeFilter, setActiveFilter] = useState<(typeof filters)[number]>("All assessments")
    const [search, setSearch] = useState("")

    const visibleAssessments = useMemo(() => {
        const term = search.trim().toLowerCase()
        return assessments.filter((assessment) => {
            const matchesFilter =
                activeFilter === "All assessments" || assessment.category === activeFilter
            const matchesSearch =
                !term ||
                `${t(assessment.title)} ${t(assessment.description)} ${t(assessment.category)} ${t(assessment.label)}`
                    .toLowerCase()
                    .includes(term)
            return matchesFilter && matchesSearch
        })
    }, [activeFilter, search, t, language])

    return (
        <main dir={language === "ar" ? "rtl" : "ltr"} lang={language} className="min-h-screen bg-[#f7faf9] text-secondary">
            {/* Shared header with navigation */}
            <SiteHeader />

            {/* Hero */}
            <section className="relative isolate overflow-hidden bg-secondary">
                <div className="pointer-events-none absolute -right-24 -top-40 h-[440px] w-[440px] rounded-full bg-primary/15 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-48 -left-24 h-[380px] w-[380px] rounded-full bg-cyan-400/10 blur-3xl" />
                <div className="relative mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:px-8 lg:py-24">
                    <div>
                        <div className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3.5 py-2 text-[11px] font-bold uppercase tracking-[0.16em] text-primary">
                            <Sparkles className="h-3.5 w-3.5" /> {t("ShifAI Health Hub")} </div>
                        <h1 className="mt-6 max-w-3xl text-4xl font-bold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-6xl"> {t("Understand your health.")} <span className="block text-primary"> {t("One assessment at a time.")} </span>
                        </h1>
                        <p className="mt-6 max-w-2xl text-sm leading-7 text-gray-300 sm:text-base sm:leading-8"> {t("Explore AI-assisted health tools for skin screening, X-ray analysis and laboratory results. Choose the assessment you want to start with.")} </p>
                        <div className="mt-8 flex flex-wrap gap-3">
                            <a
                                href="#assessments"
                                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-bold text-white shadow-lg shadow-primary/20 transition hover:-translate-y-0.5 hover:bg-primary/90"
                            > {t("Explore assessments")} <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                            </a>
                            <Link
                                href="/"
                                className="inline-flex h-12 items-center justify-center rounded-xl border border-white/20 px-5 text-sm font-semibold text-white transition hover:bg-white/10"
                            > {t("Back to Home")} </Link>
                        </div>
                        <div className="mt-9 flex flex-wrap gap-x-6 gap-y-3 text-xs text-gray-400">
                            <span className="inline-flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-primary" /> {t("Secure account access")} </span>
                            <span className="inline-flex items-center gap-2"><Brain className="h-4 w-4 text-primary" /> {t("AI-assisted insights")} </span>
                            <span className="inline-flex items-center gap-2"><ClipboardList className="h-4 w-4 text-primary" /> {t("Three types of assessments")} </span>
                        </div>
                    </div>

                    <div className="mx-auto w-full max-w-md">
                        <div className="rounded-3xl border border-white/10 bg-white/[0.06] p-5 shadow-2xl backdrop-blur">
                            <div className="flex items-center justify-between border-b border-white/10 pb-4">
                                <div>
                                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-gray-400"> {t("Your health workspace")} </p>
                                    <p className="mt-1 text-lg font-bold text-white"> {t("Choose your starting point")} </p>
                                </div>
                                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/15 text-primary">
                                    <Activity className="h-5 w-5" />
                                </div>
                            </div>
                            <div className="mt-5 space-y-3">
                                {[
                                    { icon: Scan, title: "Skin check", subtitle: "Analyze an image of your skin" },
                                    { icon: ScanLine, title: "Medical images", subtitle: "Analyze an X-ray image" },
                                    { icon: FlaskConical, title: "Laboratory Results", subtitle: "Review laboratory measurements" },
                                ].map(({ icon: Icon, title, subtitle }, index) => (
                                    <div key={title} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.045] p-3.5">
                                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/15 text-primary">
                                            <Icon className="h-5 w-5" />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="text-sm font-semibold text-white">{t(title)}</p>
                                            <p className="mt-0.5 text-xs text-gray-400">{t(subtitle)}</p>
                                        </div>
                                        <span className="text-xs font-bold text-primary">0{index + 1}</span>
                                    </div>
                                ))}
                            </div>
                            <div className="mt-5 rounded-2xl bg-primary/10 p-4">
                                <div className="flex items-start gap-3">
                                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                                    <p className="text-xs leading-5 text-gray-300"> {t("These tools provide informational AI-assisted assessments and do not replace professional medical advice or diagnosis.")} </p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* Assessment catalogue */}
            <section id="assessments" className="mx-auto max-w-7xl scroll-mt-8 px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
                <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
                    <div className="max-w-2xl">
                        <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary"> {t("Explore the tools")} </p>
                        <h2 className="mt-3 text-3xl font-bold tracking-tight text-secondary sm:text-4xl"> {t("Health Assessments")} </h2>
                        <p className="mt-3 text-sm leading-7 text-gray-500 sm:text-base"> {t("Choose the tool that matches the information you want to explore. Each assessment has its own guided steps.")} </p>
                    </div>
                    <div className="rounded-2xl border border-gray-200 bg-white px-4 py-3">
                        <p className="text-xs text-gray-400"> {t("Available assessment tools")} </p>
                        <p className="mt-0.5 text-2xl font-extrabold text-secondary">{assessments.length}</p>
                    </div>
                </div>

                {/* Search */}
                <div className="mt-9 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="relative w-full lg:max-w-sm">
                        <Search className="pointer-events-none absolute start-4 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                        <input
                            type="search"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder={t("Search for an assessment...")}
                            aria-label={t("Search health assessments")}
                            className="h-12 w-full rounded-xl border border-gray-200 bg-white ps-11 pe-4 text-sm text-secondary outline-none transition placeholder:text-gray-400 focus:border-primary focus:ring-4 focus:ring-primary/10"
                        />
                    </div>
                    <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
                        {filters.map((filter) => {
                            const active = activeFilter === filter
                            return (
                                <button
                                    key={filter}
                                    type="button"
                                    onClick={() => setActiveFilter(filter)}
                                    className={`shrink-0 rounded-full px-4 py-2.5 text-xs font-semibold transition ${active
                                            ? "bg-secondary text-white shadow-sm"
                                            : "border border-gray-200 bg-white text-gray-500 hover:border-primary/40 hover:text-primary"
                                        }`}
                                >
                                    {t(filterLabels[filter])}
                                </button>
                            )
                        })}
                    </div>
                </div>

                {/* Cards */}
                <div className="mt-8 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                    {visibleAssessments.map((assessment) => {
                        const Icon = assessment.icon
                        const style = accentStyles[assessment.accent]
                        return (
                            <article
                                key={assessment.href}
                                className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white p-6 shadow-sm transition duration-300 hover:-translate-y-1 hover:border-primary/30 hover:shadow-xl sm:p-7"
                            >
                                <div className={`pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b ${style.glow} to-transparent opacity-0 transition-opacity group-hover:opacity-100`} />
                                <div className="relative flex items-start justify-between gap-3">
                                    <div className={`flex h-12 w-12 items-center justify-center rounded-2xl transition ${style.icon}`}>
                                        <Icon className="h-6 w-6" />
                                    </div>
                                    <span className={`rounded-full px-3 py-1.5 text-[10px] font-bold ${style.pill}`}>
                                        {t(assessment.label)}
                                    </span>
                                </div>
                                <div className="relative mt-6 flex-1">
                                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-gray-400">
                                        {t(filterLabels[assessment.category])}
                                    </p>
                                    <h3 className="mt-2 text-xl font-bold tracking-tight text-secondary">{t(assessment.title)}</h3>
                                    <p className="mt-3 text-sm leading-7 text-gray-500">{t(assessment.description)}</p>
                                </div>
                                <div className="relative mt-7 border-t border-gray-100 pt-5">
                                    <Link
                                        href={assessment.href}
                                        className="inline-flex w-full items-center justify-between rounded-xl bg-primary/5 px-4 py-3 text-sm font-bold text-primary transition group-hover:bg-primary group-hover:text-white"
                                    > {t("Start Assessment")} <ArrowRight className="h-4 w-4 rtl:rotate-180 transition-transform group-hover:translate-x-1 rtl:group-hover:-translate-x-1" />
                                    </Link>
                                </div>
                            </article>
                        )
                    })}
                </div>

                {visibleAssessments.length === 0 && (
                    <div className="mt-8 rounded-2xl border border-dashed border-gray-300 bg-white px-6 py-14 text-center">
                        <Search className="mx-auto h-8 w-8 text-gray-300" />
                        <h3 className="mt-4 text-lg font-bold text-secondary"> {t("No matching assessments")} </h3>
                        <p className="mt-2 text-sm text-gray-500"> {t("Try another search term or choose a different category.")} </p>
                        <button
                            type="button"
                            onClick={() => {
                                setSearch("")
                                setActiveFilter("All assessments")
                            }}
                            className="mt-5 text-sm font-bold text-primary hover:underline"
                        > {t("Clear filters")} </button>
                    </div>
                )}
            </section>

            {/* How to use */}
            <section className="border-y border-gray-100 bg-white">
                <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
                    <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:items-center">
                        <div>
                            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary"> {t("Simple steps")} </p>
                            <h2 className="mt-3 text-3xl font-bold tracking-tight text-secondary"> {t("How do ShifAI assessments work?")} </h2>
                            <p className="mt-4 text-sm leading-7 text-gray-500"> {t("Each tool guides you through the required information and then presents an AI-assisted result for you to review.")} </p>
                        </div>
                        <div className="grid gap-4 sm:grid-cols-3">
                            {[
                                { number: "01", title: "Choose the tool", text: "Choose the appropriate assessment based on skin images, X-rays or laboratory results.", icon: ClipboardList },
                                { number: "02", title: "Enter information", text: "Follow the guided steps and enter the required information or upload images and reports.", icon: Activity },
                                { number: "03", title: "Review results", text: "Review the result and discuss any health concerns with a qualified professional.", icon: CheckCircle2 },
                            ].map(({ number, title, text, icon: Icon }) => (
                                <div key={number} className="rounded-2xl border border-gray-100 bg-[#f8faf9] p-5">
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs font-extrabold tracking-widest text-primary">{number}</span>
                                        <Icon className="h-5 w-5 text-primary" />
                                    </div>
                                    <h3 className="mt-6 text-sm font-bold text-secondary">{t(title)}</h3>
                                    <p className="mt-2 text-xs leading-6 text-gray-500">{t(text)}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </section>

            {/* Disclaimer / next step */}
            <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
                <div className="flex flex-col gap-5 rounded-2xl border border-primary/15 bg-primary/[0.045] p-5 sm:flex-row sm:items-start sm:p-7">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-primary shadow-sm">
                        <ShieldCheck className="h-5 w-5" />
                    </div>
                    <div className="flex-1">
                        <h2 className="font-bold text-secondary"> {t("Important health information")} </h2>
                        <p className="mt-2 text-sm leading-7 text-gray-600"> {t("ShifAI assessments provide preliminary AI-assisted information and screening. They are not a medical diagnosis and should not replace consultation, diagnosis or treatment by a qualified healthcare professional. If you experience severe or urgent symptoms, seek immediate medical care.")} </p>
                    </div>
                    <Link href="/pharmacy" className="inline-flex shrink-0 items-center gap-2 text-sm font-bold text-primary hover:underline"> {t("Explore Pharmacy")} <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                    </Link>
                </div>
            </section>

            <footer className="bg-secondary">
                <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-7 text-xs text-gray-400 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
                    <Link href="/" className="font-semibold text-white hover:text-primary">ShifAI</Link>
                    <p> {t("AI-assisted health information does not replace professional medical care.")} </p>
                    <Link href="/privacy" className="hover:text-white"> {t("Privacy Policy")} </Link>
                </div>
            </footer>
        </main>
    )
}