"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import {
    ArrowRight,
    Brain,
    CheckCircle2,
    ChevronRight,
    ClipboardList,
    FlaskConical,
    HeartPulse,
    Activity,
    ScanLine,
    Search,
    ShieldCheck,
    Sparkles,
    Stethoscope,
    Droplets,
    Heart,
    Info,
} from "lucide-react"

type Assessment = {
    title: string
    description: string
    href: string
    category: "General health" | "Medical imaging" | "Laboratory" | "Risk assessment"
    label: string
    icon: typeof HeartPulse
    accent: string
    available: boolean
}

const assessments: Assessment[] = [
    {
        title: "Symptom Checker",
        description:
            "Describe the symptoms you are experiencing and receive an AI-assisted assessment to help you understand possible health concerns.",
        href: "/symptom-checker",
        category: "General health",
        label: "Symptom assessment",
        icon: HeartPulse,
        accent: "rose",
        available: true,
    },
    {
        title: "X-ray Analysis",
        description:
            "Upload an X-ray image for AI-assisted screening that can help identify signs that may require further clinical review.",
        href: "/x-ray",
        category: "Medical imaging",
        label: "Image analysis",
        icon: ScanLine,
        accent: "sky",
        available: true,
    },
    {
        title: "Lab Assessments",
        description:
            "Enter selected laboratory measurements and explore AI-assisted insights about the health indicators they may relate to.",
        href: "/lab-assessments",
        category: "Laboratory",
        label: "Laboratory insights",
        icon: FlaskConical,
        accent: "violet",
        available: true,
    },
    
]

const filters = [
    "All assessments",
    "General health",
    "Medical imaging",
    "Laboratory",
    "Risk assessment",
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

export default function HealthAssessmentsPage() {
    const [activeFilter, setActiveFilter] = useState<(typeof filters)[number]>("All assessments")
    const [search, setSearch] = useState("")

    const visibleAssessments = useMemo(() => {
        const term = search.trim().toLowerCase()
        return assessments.filter((assessment) => {
            const matchesFilter =
                activeFilter === "All assessments" || assessment.category === activeFilter
            const matchesSearch =
                !term ||
                `${assessment.title} ${assessment.description} ${assessment.category} ${assessment.label}`
                    .toLowerCase()
                    .includes(term)
            return matchesFilter && matchesSearch
        })
    }, [activeFilter, search])

    return (
        <main className="min-h-screen bg-[#f7faf9] text-secondary">
            {/* Page header */}
            <header className="border-b border-gray-100 bg-white">
                <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
                    <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-gray-500 transition hover:text-primary">
                        <ChevronRight className="h-4 w-4 rotate-180" />
                        Back to ShifAI
                    </Link>
                    <Link
                        href="/pharmacy"
                        className="inline-flex items-center gap-2 rounded-xl border border-gray-200 px-3.5 py-2 text-xs font-semibold text-secondary transition hover:border-primary hover:text-primary sm:text-sm"
                    >
                        <Stethoscope className="h-4 w-4" />
                        Visit Pharmacy
                    </Link>
                </div>
            </header>

            {/* Hero */}
            <section className="relative isolate overflow-hidden bg-secondary">
                <div className="pointer-events-none absolute -right-24 -top-40 h-[440px] w-[440px] rounded-full bg-primary/15 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-48 -left-24 h-[380px] w-[380px] rounded-full bg-cyan-400/10 blur-3xl" />
                <div className="relative mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:px-8 lg:py-24">
                    <div>
                        <div className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3.5 py-2 text-[11px] font-bold uppercase tracking-[0.16em] text-primary">
                            <Sparkles className="h-3.5 w-3.5" />
                            ShifAI health hub
                        </div>
                        <h1 className="mt-6 max-w-3xl text-4xl font-bold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-6xl">
                            Understand your health.
                            <span className="block text-primary">One assessment at a time.</span>
                        </h1>
                        <p className="mt-6 max-w-2xl text-sm leading-7 text-gray-300 sm:text-base sm:leading-8">
                            Explore AI-assisted health tools for symptoms, medical images, laboratory results, and selected health risks.
                            Choose an assessment to get started.
                        </p>
                        <div className="mt-8 flex flex-wrap gap-3">
                            <a
                                href="#assessments"
                                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-bold text-white shadow-lg shadow-primary/20 transition hover:-translate-y-0.5 hover:bg-primary/90"
                            >
                                Explore assessments <ArrowRight className="h-4 w-4" />
                            </a>
                            <Link
                                href="/"
                                className="inline-flex h-12 items-center justify-center rounded-xl border border-white/20 px-5 text-sm font-semibold text-white transition hover:bg-white/10"
                            >
                                Back to home
                            </Link>
                        </div>
                        <div className="mt-9 flex flex-wrap gap-x-6 gap-y-3 text-xs text-gray-400">
                            <span className="inline-flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-primary" />Private account access</span>
                            <span className="inline-flex items-center gap-2"><Brain className="h-4 w-4 text-primary" />AI-assisted insights</span>
                            <span className="inline-flex items-center gap-2"><ClipboardList className="h-4 w-4 text-primary" />Multiple assessment types</span>
                        </div>
                    </div>

                    <div className="mx-auto w-full max-w-md">
                        <div className="rounded-3xl border border-white/10 bg-white/[0.06] p-5 shadow-2xl backdrop-blur">
                            <div className="flex items-center justify-between border-b border-white/10 pb-4">
                                <div>
                                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-gray-400">Your health workspace</p>
                                    <p className="mt-1 text-lg font-bold text-white">Choose your starting point</p>
                                </div>
                                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/15 text-primary">
                                    <Activity className="h-5 w-5" />
                                </div>
                            </div>
                            <div className="mt-5 space-y-3">
                                {[
                                    { icon: HeartPulse, title: "Symptoms", subtitle: "Explore symptoms" },
                                    { icon: ScanLine, title: "Medical images", subtitle: "Analyze an X-ray" },
                                    { icon: FlaskConical, title: "Lab results", subtitle: "Review measurements" },
                                ].map(({ icon: Icon, title, subtitle }, index) => (
                                    <div key={title} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.045] p-3.5">
                                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/15 text-primary">
                                            <Icon className="h-5 w-5" />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="text-sm font-semibold text-white">{title}</p>
                                            <p className="mt-0.5 text-xs text-gray-400">{subtitle}</p>
                                        </div>
                                        <span className="text-xs font-bold text-primary">0{index + 1}</span>
                                    </div>
                                ))}
                            </div>
                            <div className="mt-5 rounded-2xl bg-primary/10 p-4">
                                <div className="flex items-start gap-3">
                                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                                    <p className="text-xs leading-5 text-gray-300">
                                        These tools provide informational, AI-assisted assessments. They do not replace professional medical advice or diagnosis.
                                    </p>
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
                        <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Explore the tools</p>
                        <h2 className="mt-3 text-3xl font-bold tracking-tight text-secondary sm:text-4xl">Health assessments</h2>
                        <p className="mt-3 text-sm leading-7 text-gray-500 sm:text-base">
                            Select the tool that best matches the information you want to explore. Each assessment has its own guided workflow.
                        </p>
                    </div>
                    <div className="rounded-2xl border border-gray-200 bg-white px-4 py-3">
                        <p className="text-xs text-gray-400">Available assessment tools</p>
                        <p className="mt-0.5 text-2xl font-extrabold text-secondary">{assessments.length}</p>
                    </div>
                </div>

                {/* Search */}
                <div className="mt-9 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="relative w-full lg:max-w-sm">
                        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                        <input
                            type="search"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Search assessments..."
                            aria-label="Search health assessments"
                            className="h-12 w-full rounded-xl border border-gray-200 bg-white pl-11 pr-4 text-sm text-secondary outline-none transition placeholder:text-gray-400 focus:border-primary focus:ring-4 focus:ring-primary/10"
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
                                    {filter}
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
                                        {assessment.label}
                                    </span>
                                </div>
                                <div className="relative mt-6 flex-1">
                                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-gray-400">{assessment.category}</p>
                                    <h3 className="mt-2 text-xl font-bold tracking-tight text-secondary">{assessment.title}</h3>
                                    <p className="mt-3 text-sm leading-7 text-gray-500">{assessment.description}</p>
                                </div>
                                <div className="relative mt-7 border-t border-gray-100 pt-5">
                                    <Link
                                        href={assessment.href}
                                        className="inline-flex w-full items-center justify-between rounded-xl bg-primary/5 px-4 py-3 text-sm font-bold text-primary transition group-hover:bg-primary group-hover:text-white"
                                    >
                                        Start assessment
                                        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                                    </Link>
                                </div>
                            </article>
                        )
                    })}
                </div>

                {visibleAssessments.length === 0 && (
                    <div className="mt-8 rounded-2xl border border-dashed border-gray-300 bg-white px-6 py-14 text-center">
                        <Search className="mx-auto h-8 w-8 text-gray-300" />
                        <h3 className="mt-4 text-lg font-bold text-secondary">No matching assessments</h3>
                        <p className="mt-2 text-sm text-gray-500">Try another search term or choose a different category.</p>
                        <button
                            type="button"
                            onClick={() => {
                                setSearch("")
                                setActiveFilter("All assessments")
                            }}
                            className="mt-5 text-sm font-bold text-primary hover:underline"
                        >
                            Clear filters
                        </button>
                    </div>
                )}
            </section>

            {/* How to use */}
            <section className="border-y border-gray-100 bg-white">
                <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
                    <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:items-center">
                        <div>
                            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">A simple process</p>
                            <h2 className="mt-3 text-3xl font-bold tracking-tight text-secondary">How ShifAI assessments work</h2>
                            <p className="mt-4 text-sm leading-7 text-gray-500">
                                Each tool guides you through the information it needs and presents an AI-assisted result for you to review.
                            </p>
                        </div>
                        <div className="grid gap-4 sm:grid-cols-3">
                            {[
                                { number: "01", title: "Choose a tool", text: "Select an assessment based on your symptoms, image, or health data.", icon: ClipboardList },
                                { number: "02", title: "Enter information", text: "Follow the guided steps and provide the requested information.", icon: Activity },
                                { number: "03", title: "Review insights", text: "Read the result and discuss health concerns with a qualified professional.", icon: CheckCircle2 },
                            ].map(({ number, title, text, icon: Icon }) => (
                                <div key={number} className="rounded-2xl border border-gray-100 bg-[#f8faf9] p-5">
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs font-extrabold tracking-widest text-primary">{number}</span>
                                        <Icon className="h-5 w-5 text-primary" />
                                    </div>
                                    <h3 className="mt-6 text-sm font-bold text-secondary">{title}</h3>
                                    <p className="mt-2 text-xs leading-6 text-gray-500">{text}</p>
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
                        <h2 className="font-bold text-secondary">Important health information</h2>
                        <p className="mt-2 text-sm leading-7 text-gray-600">
                            ShifAI assessments are intended for informational and AI-assisted screening purposes. They are not a diagnosis
                            and should not replace advice, diagnosis, or treatment from a qualified healthcare professional. If you have
                            urgent or severe symptoms, seek immediate medical care.
                        </p>
                    </div>
                    <Link href="/pharmacy" className="inline-flex shrink-0 items-center gap-2 text-sm font-bold text-primary hover:underline">
                        Explore pharmacy <ArrowRight className="h-4 w-4" />
                    </Link>
                </div>
            </section>

            <footer className="bg-secondary">
                <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-7 text-xs text-gray-400 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
                    <Link href="/" className="font-semibold text-white hover:text-primary">ShifAI</Link>
                    <p>AI-assisted health information. Not a substitute for professional medical care.</p>
                    <Link href="/privacy" className="hover:text-white">Privacy Policy</Link>
                </div>
            </footer>
        </main>
    )
}
