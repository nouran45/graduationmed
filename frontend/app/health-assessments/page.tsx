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
        title: "فاحص الأمراض الجلدية",
        description:
            "ارفع صورة للمنطقة المصابة من الجلد للحصول على تحليل بمساعدة الذكاء الاصطناعي يساعد في تحديد العلامات الجلدية المحتملة وتقديم معلومات أولية حول الحالة.",
        href: "/skin-prediction",
        category: "Skin assessment",
        label: "تحليل الجلد",
        icon: Scan,
        accent: "rose",
        available: true,
    },
    {
        title: "تحليل الأشعة السينية",
        description:
            "ارفع صورة أشعة سينية للحصول على فحص بمساعدة الذكاء الاصطناعي، يساعد في تحديد العلامات التي قد تتطلب مراجعة طبية إضافية.",
        href: "/x-ray",
        category: "Medical imaging",
        label: "تحليل الصور",
        icon: ScanLine,
        accent: "sky",
        available: true,
    },
    {
        title: "تقييمات التحاليل الطبية",
        description:
            "أدخل نتائج بعض القياسات المخبرية واستكشف رؤى مدعومة بالذكاء الاصطناعي حول المؤشرات الصحية المرتبطة بها.",
        href: "/lab-assessments",
        category: "Laboratory",
        label: "تحليل النتائج المخبرية",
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
    "All assessments": "جميع التقييمات",
    "Skin assessment": "فحص الجلد",
    "Medical imaging": "التصوير الطبي",
    "Laboratory": "التحاليل المخبرية",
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
            {/* Shared header with navigation */}
            <SiteHeader />

            {/* Hero */}
            <section className="relative isolate overflow-hidden bg-secondary">
                <div className="pointer-events-none absolute -right-24 -top-40 h-[440px] w-[440px] rounded-full bg-primary/15 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-48 -left-24 h-[380px] w-[380px] rounded-full bg-cyan-400/10 blur-3xl" />
                <div className="relative mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:px-8 lg:py-24">
                    <div>
                        <div className="inline-flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3.5 py-2 text-[11px] font-bold uppercase tracking-[0.16em] text-primary">
                            <Sparkles className="h-3.5 w-3.5" />
                            مركز ShifAI الصحي
                        </div>
                        <h1 className="mt-6 max-w-3xl text-4xl font-bold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-6xl">
                            افهم صحتك.
                            <span className="block text-primary">تقييم واحد في كل مرة.</span>
                        </h1>
                        <p className="mt-6 max-w-2xl text-sm leading-7 text-gray-300 sm:text-base sm:leading-8">
                            استكشف الأدوات الصحية المدعومة بالذكاء الاصطناعي لفحص الجلد، وتحليل صور الأشعة السينية، ومراجعة نتائج التحاليل الطبية.
                            اختر التقييم الذي ترغب في البدء به.
                        </p>
                        <div className="mt-8 flex flex-wrap gap-3">
                            <a
                                href="#assessments"
                                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-bold text-white shadow-lg shadow-primary/20 transition hover:-translate-y-0.5 hover:bg-primary/90"
                            >
                                استكشف التقييمات <ArrowRight className="h-4 w-4" />
                            </a>
                            <Link
                                href="/"
                                className="inline-flex h-12 items-center justify-center rounded-xl border border-white/20 px-5 text-sm font-semibold text-white transition hover:bg-white/10"
                            >
                                العودة إلى الرئيسية
                            </Link>
                        </div>
                        <div className="mt-9 flex flex-wrap gap-x-6 gap-y-3 text-xs text-gray-400">
                            <span className="inline-flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-primary" />دخول آمن إلى حسابك</span>
                            <span className="inline-flex items-center gap-2"><Brain className="h-4 w-4 text-primary" />رؤى بمساعدة الذكاء الاصطناعي</span>
                            <span className="inline-flex items-center gap-2"><ClipboardList className="h-4 w-4 text-primary" />ثلاثة أنواع من التقييمات</span>
                        </div>
                    </div>

                    <div className="mx-auto w-full max-w-md">
                        <div className="rounded-3xl border border-white/10 bg-white/[0.06] p-5 shadow-2xl backdrop-blur">
                            <div className="flex items-center justify-between border-b border-white/10 pb-4">
                                <div>
                                    <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-gray-400">مساحتك الصحية</p>
                                    <p className="mt-1 text-lg font-bold text-white">اختر نقطة البداية</p>
                                </div>
                                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/15 text-primary">
                                    <Activity className="h-5 w-5" />
                                </div>
                            </div>
                            <div className="mt-5 space-y-3">
                                {[
                                    { icon: Scan, title: "فحص الجلد", subtitle: "حلّل صورة للمنطقة الجلدية" },
                                    { icon: ScanLine, title: "الصور الطبية", subtitle: "حلّل صورة أشعة سينية" },
                                    { icon: FlaskConical, title: "نتائج التحاليل", subtitle: "راجع القياسات المخبرية" },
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
                                        تقدم هذه الأدوات تقييمات إرشادية مدعومة بالذكاء الاصطناعي لأغراض معلوماتية، ولا تُغني عن الاستشارة الطبية المتخصصة أو التشخيص.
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
                        <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">استكشف الأدوات</p>
                        <h2 className="mt-3 text-3xl font-bold tracking-tight text-secondary sm:text-4xl">التقييمات الصحية</h2>
                        <p className="mt-3 text-sm leading-7 text-gray-500 sm:text-base">
                            اختر الأداة التي تناسب المعلومات التي ترغب في استكشافها. لكل تقييم خطوات إرشادية خاصة به.
                        </p>
                    </div>
                    <div className="rounded-2xl border border-gray-200 bg-white px-4 py-3">
                        <p className="text-xs text-gray-400">أدوات التقييم المتاحة</p>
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
                            placeholder="ابحث عن تقييم..."
                            aria-label="ابحث عن التقييمات الصحية"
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
                                    {filterLabels[filter]}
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
                                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-gray-400">
                                        {filterLabels[assessment.category]}
                                    </p>
                                    <h3 className="mt-2 text-xl font-bold tracking-tight text-secondary">{assessment.title}</h3>
                                    <p className="mt-3 text-sm leading-7 text-gray-500">{assessment.description}</p>
                                </div>
                                <div className="relative mt-7 border-t border-gray-100 pt-5">
                                    <Link
                                        href={assessment.href}
                                        className="inline-flex w-full items-center justify-between rounded-xl bg-primary/5 px-4 py-3 text-sm font-bold text-primary transition group-hover:bg-primary group-hover:text-white"
                                    >
                                        ابدأ التقييم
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
                        <h3 className="mt-4 text-lg font-bold text-secondary">لا توجد تقييمات مطابقة</h3>
                        <p className="mt-2 text-sm text-gray-500">جرّب كلمة بحث أخرى أو اختر فئة مختلفة.</p>
                        <button
                            type="button"
                            onClick={() => {
                                setSearch("")
                                setActiveFilter("All assessments")
                            }}
                            className="mt-5 text-sm font-bold text-primary hover:underline"
                        >
                            مسح عوامل التصفية
                        </button>
                    </div>
                )}
            </section>

            {/* How to use */}
            <section className="border-y border-gray-100 bg-white">
                <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8">
                    <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:items-center">
                        <div>
                            <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">خطوات بسيطة</p>
                            <h2 className="mt-3 text-3xl font-bold tracking-tight text-secondary">كيف تعمل تقييمات ShifAI؟</h2>
                            <p className="mt-4 text-sm leading-7 text-gray-500">
                                ترشدك كل أداة خلال المعلومات المطلوبة، ثم تعرض نتيجة مدعومة بالذكاء الاصطناعي لتتمكن من مراجعتها.
                            </p>
                        </div>
                        <div className="grid gap-4 sm:grid-cols-3">
                            {[
                                { number: "01", title: "اختر الأداة", text: "اختر التقييم المناسب بناءً على صور الجلد أو الأشعة أو نتائج التحاليل.", icon: ClipboardList },
                                { number: "02", title: "أدخل المعلومات", text: "اتبع الخطوات الإرشادية وأدخل المعلومات المطلوبة أو ارفع الصور والتقارير.", icon: Activity },
                                { number: "03", title: "راجع النتائج", text: "اطّلع على النتيجة وناقش أي مخاوف صحية مع مختص مؤهل.", icon: CheckCircle2 },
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
                        <h2 className="font-bold text-secondary">معلومات صحية مهمة</h2>
                        <p className="mt-2 text-sm leading-7 text-gray-600">
                            تهدف تقييمات ShifAI إلى تقديم معلومات وفحوصات أولية بمساعدة الذكاء الاصطناعي. وهي لا تُعد تشخيصًا طبيًا
                            ولا ينبغي أن تحل محل الاستشارة أو التشخيص أو العلاج الذي يقدمه مختص رعاية صحية مؤهل. إذا كنت تعاني من
                            أعراض شديدة أو طارئة، فاطلب الرعاية الطبية فورًا.
                        </p>
                    </div>
                    <Link href="/pharmacy" className="inline-flex shrink-0 items-center gap-2 text-sm font-bold text-primary hover:underline">
                        استكشف الصيدلية <ArrowRight className="h-4 w-4" />
                    </Link>
                </div>
            </section>

            <footer className="bg-secondary">
                <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-7 text-xs text-gray-400 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
                    <Link href="/" className="font-semibold text-white hover:text-primary">ShifAI</Link>
                    <p>معلومات صحية بمساعدة الذكاء الاصطناعي، ولا تُغني عن الرعاية الطبية المتخصصة.</p>
                    <Link href="/privacy" className="hover:text-white">سياسة الخصوصية</Link>
                </div>
            </footer>
        </main>
    )
}