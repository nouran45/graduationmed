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
    accent: "rose" | "sky" | "violet" | "amber"
}

const ASSESSMENTS: Assessment[] = [
    {
        title: "تقييم مخاطر أمراض القلب",
        description:
            "قيّم احتمالية الإصابة بأمراض القلب والأوعية الدموية من خلال تحليل 11 مؤشرًا صحيًا، منها ضغط الدم والكوليسترول ومعدل ضربات القلب وألم الصدر مع المجهود البدني.",
        features: ["العمر والنوع", "ضغط الدم", "الكوليسترول", "معدل ضربات القلب", "انخفاض مقطع ST", "نوع ألم الصدر"],
        href: "/heart-assessment",
        tag: "مدعوم بالذكاء الاصطناعي",
        icon: HeartPulse,
        accent: "rose",
    },
    {
        title: "تقييم صحة السكري",
        description:
            "راجع نتائج تحاليل السكر أو أدخل قياساتك بنفسك علشان تحصل على تقييم مبدئي لمستوى السكر في الدم ومخاطر الإصابة بالسكري.",
        features: ["الهيموجلوبين السكري HbA1c", "جلوكوز البلازما", "رفع تقرير التحاليل"],
        href: "/diabetes-prediction",
        tag: "3 طرق للتقييم",
        icon: FlaskConical,
        accent: "sky",
    },
    {
        title: "تقييم مخاطر أمراض الكلى",
        description:
            "قيّم احتمالية الإصابة بمرض الكلى المزمن باستخدام 19 مؤشرًا صحيًا، منها كرياتينين الدم واليوريا والهيموجلوبين ونتائج تحليل البول، للمساعدة في الكشف المبكر.",
        features: ["كرياتينين الدم", "يوريا الدم", "الهيموجلوبين", "ضغط الدم", "الكثافة النوعية للبول", "الألبومين"],
        href: "/kidney-prediction",
        tag: "مدعوم بالذكاء الاصطناعي",
        icon: Activity,
        accent: "violet",
    },
    {
        title: "الكشف عن فقر الدم",
        description:
            "حلّل مؤشرات صورة الدم الكاملة باستخدام الذكاء الاصطناعي، زي الهيموجلوبين وMCH وMCHC وMCV، للمساعدة في تحديد أنواع فقر الدم وعرض توصيات مناسبة.",
        features: ["الهيموجلوبين (g/L)", "MCH", "MCHC", "MCV", "النوع"],
        href: "/anemia-prediction",
        tag: "مدعوم بالذكاء الاصطناعي",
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
    return (
        <div className="min-h-screen bg-[#f7faf9] text-secondary">
            <SiteHeader activeHref="/lab-assessments" />

            <PageHero
                crumbs={[{ label: "الرئيسية", href: "/" }, { label: "التقييمات المعملية" }]}
                badge="فحوصات مبدئية بناءً على نتائج التحاليل"
                title="التقييمات المعملية"
                description="اختار التقييم اللي يناسبك وراجع المؤشرات والقياسات المطلوبة. كل أداة هتساعدك تدخل بياناتك خطوة بخطوة، وتعرضلك نتيجة تقدر تناقشها مع طبيبك."
                highlights={[
                    "تقييمات مبدئية لصحة القلب والسكري والكلى وفقر الدم",
                    "إمكانية إدخال النتائج أو رفع تقرير التحاليل",
                    "نتائج تقدر تراجعها مع طبيبك",
                ]}
            />

            <main className="container mx-auto max-w-6xl px-4 py-10">
                {/* Disclaimer banner */}
                <div
                    role="note"
                    className="mb-8 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"
                >
                    <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                    <p className="leading-6">
                        الأدوات دي مخصصة للفحص المبدئي وتقديم معلومات استرشادية فقط، ومش بديل عن التشخيص الطبي المتخصص. احرص دايمًا على مراجعة نتائجك مع طبيب أو متخصص مؤهل في الرعاية الصحية.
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
                                <p className="font-semibold text-secondary">إدخال سريع لنتائج السكر</p>
                                <p className="mt-1 text-sm text-gray-500">
                                    أدخل نتيجة HbA1c أو جلوكوز البلازما من تقرير التحاليل من غير ما تسيب الصفحة.
                                </p>
                            </div>
                        </div>
                        <ChevronDown className="h-5 w-5 shrink-0 text-gray-400 transition-transform group-open:rotate-180" />
                    </summary>
                    <div className="border-t border-gray-100 bg-sky-50/20 p-6">
                        <div className="mx-auto max-w-2xl">
                            <p className="mb-4 text-sm leading-6 text-gray-600">
                                راجع قياساتك كويس قبل ما تحفظها في سجلك الطبي.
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
                                                            {assessment.title}
                                                        </h2>
                                                        <span className={`mt-2 inline-block rounded-full px-3 py-1 text-xs font-semibold ${style.pill}`}>
                                                            {assessment.tag}
                                                        </span>
                                                    </div>
                                                </div>
                                                <ArrowRight className="mt-1 h-5 w-5 shrink-0 text-gray-300 opacity-0 transition-all group-hover:translate-x-1 group-hover:opacity-100" />
                                            </div>
                                        </div>

                                        <div className="flex flex-1 flex-col bg-white px-6 py-5">
                                            <p className="mb-5 text-sm leading-7 text-gray-600">
                                                {assessment.description}
                                            </p>

                                            <div className="mt-auto flex flex-wrap gap-2">
                                                {assessment.features.map((feature) => (
                                                    <span
                                                        key={feature}
                                                        className="rounded-full border border-gray-100 bg-[#f7faf9] px-3 py-1.5 text-xs font-medium text-gray-600"
                                                    >
                                                        {feature}
                                                    </span>
                                                ))}
                                            </div>

                                            <div className="mt-6 flex items-center justify-between border-t border-gray-100 pt-5">
                                                <span className="text-sm font-bold text-secondary">
                                                    ابدأ التقييم
                                                </span>
                                                <span className="inline-flex items-center gap-2 rounded-xl bg-primary/5 px-4 py-2.5 text-sm font-bold text-primary transition group-hover:bg-primary group-hover:text-white">
                                                    ابدأ الآن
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

                <p className="mx-auto mt-10 max-w-3xl text-center text-xs leading-6 text-gray-500">
                    <strong className="font-semibold text-gray-600">إخلاء المسؤولية الطبية:</strong>{" "}
                    نتائج الفحوصات والتقييمات دي استرشادية، ولازم تناقشها مع طبيبك أو فريق الرعاية الصحية علشان يقدر يقيّم حالتك ويحدد الخطوات المناسبة ليك.
                </p>
            </main>
        </div>
    )
}