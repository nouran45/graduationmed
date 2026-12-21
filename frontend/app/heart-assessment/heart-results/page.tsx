
"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ClipboardCheck,
  Download,
  Heart,
  HeartPulse,
  Info,
  Printer,
  ShieldCheck,
  Stethoscope,
  TrendingDown,
  TrendingUp,
  UserRound,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { SiteHeader } from "@/components/site-header"
import { PageHero } from "@/components/page-hero"
import { HeartPredictionResult } from "@/components/heart-disease-predictor"

function CheckList({ items }: { items: string[] }) {
  return (
    <ul className="space-y-4">
      {items.map((item, index) => (
        <li key={index} className="flex items-start gap-3">
          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10">
            <CheckCircle2 className="h-4 w-4 text-primary" />
          </span>
          <span className="text-sm leading-7 text-slate-700">{item}</span>
        </li>
      ))}
    </ul>
  )
}

function ProbabilityBar({
  label,
  value,
  color,
  description,
}: {
  label: string
  value: number
  color: "red" | "green"
  description: string
}) {
  const safeValue = Math.min(100, Math.max(0, value))
  const barColor = color === "red" ? "bg-red-500" : "bg-emerald-500"

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-semibold text-slate-700">{label}</span>
        <span className="text-sm font-bold tabular-nums text-slate-900">
          {safeValue.toFixed(1)}%
        </span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full transition-all duration-700 ${barColor}`}
          style={{ width: `${safeValue}%` }}
        />
      </div>
      <p className="text-xs leading-5 text-slate-500">{description}</p>
    </div>
  )
}

function SectionTitle({
  icon: Icon,
  eyebrow,
  title,
  description,
}: {
  icon: React.ElementType
  eyebrow?: string
  title: string
  description?: string
}) {
  return (
    <div className="mb-6">
      <div className="mb-2 flex items-center gap-2 text-primary">
        <Icon className="h-5 w-5" />
        {eyebrow && (
          <span className="text-xs font-bold tracking-wide">{eyebrow}</span>
        )}
      </div>
      <h2 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
        {title}
      </h2>
      {description && (
        <p className="mt-2 text-sm leading-7 text-slate-500">{description}</p>
      )}
    </div>
  )
}

export default function HeartResults() {
  const router = useRouter()
  const [results, setResults] = useState<HeartPredictionResult | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    const stored = sessionStorage.getItem("heartResults")

    if (stored) {
      try {
        const parsed = JSON.parse(stored)
        setResults(parsed)
      } catch {
        router.replace("/heart-assessment")
      }
    } else {
      router.replace("/heart-assessment")
    }

    setIsLoading(false)
  }, [router])

  const highRisk = results?.prediction === 1

  const probabilityDisease = results
    ? Number(results.probability_disease) * 100
    : 0

  const probabilityNoDisease = results
    ? Number(results.probability_no_disease) * 100
    : 0

  const confidence = results?.confidence != null
    ? Number(results.confidence)
    : null

  const threshold = results?.threshold_used ?? 0.415

  const recommendations = useMemo(() => {
    if (!results) return []

    return Array.isArray(results.recommendations)
      ? results.recommendations
      : []
  }, [results])

  const nextSteps = highRisk
    ? [
      "احجز موعدًا مع طبيب متخصص في أمراض القلب لمراجعة نتيجة التقييم وتقييم عوامل الخطورة لديك.",
      "ناقش مع الطبيب ما إذا كنت بحاجة إلى فحوصات إضافية، مثل رسم القلب أو اختبار المجهود، وفقًا لتقييمه لحالتك.",
      "تابع ضغط الدم ومستويات الكوليسترول وسكر الدم وفقًا لتوجيهات الطبيب.",
      "اهتم بالتغذية المتوازنة والنشاط البدني المناسب لحالتك، بعد استشارة الطبيب.",
      "لا تبدأ أو توقف أي دواء اعتمادًا على نتيجة التقييم الإلكتروني وحدها.",
    ]
    : [
      "حافظ على إجراء الفحوصات الدورية ومتابعة صحتك مع الطبيب.",
      "اهتم بالتغذية المتوازنة، والنشاط البدني المنتظم المناسب لحالتك.",
      "تابع ضغط الدم ومستويات الكوليسترول وسكر الدم بشكل دوري.",
      "تجنب التدخين، واحرص على الحصول على نوم كافٍ.",
      "استشر الطبيب إذا ظهرت أعراض جديدة أو لاحظت أي تغير في حالتك الصحية.",
    ]

  const handlePrint = () => {
    window.print()
  }

  if (isLoading || !results) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="text-center">
          <div className="mx-auto mb-4 h-11 w-11 animate-spin rounded-full border-4 border-primary/20 border-t-primary" />
          <p className="text-sm font-medium text-slate-600">
            جاري تجهيز تقريرك الصحي...
          </p>
        </div>
      </div>
    )
  }

  const riskColor = highRisk ? "red" : "green"
  const accentText = highRisk ? "text-red-700" : "text-emerald-700"
  const accentBg = highRisk ? "bg-red-50" : "bg-emerald-50"
  const accentBorder = highRisk ? "border-red-200" : "border-emerald-200"

  const riskTitle = highRisk ? "مؤشرات خطورة مرتفعة" : "مؤشرات خطورة منخفضة"

  const riskDescription = highRisk
    ? "تشير نتيجة التقييم إلى وجود مؤشرات تستدعي مراجعة طبيب متخصص لتقييم عوامل الخطورة بشكل أدق."
    : "تشير نتيجة التقييم إلى انخفاض احتمالية الإصابة وفقًا للبيانات المدخلة، مع أهمية الاستمرار في الاهتمام بصحة القلب."

  return (
    <div className="min-h-screen bg-[#f7f9fc]" dir="rtl">
      <SiteHeader />

      <PageHero
        crumbs={[
          { label: "الرئيسية", href: "/" },
          { label: "تقييم صحة القلب", href: "/heart-assessment" },
          { label: "تقرير النتائج" },
        ]}
        badge="تقرير التقييم الصحي"
        title="نتيجة تقييم صحة القلب"
        description="راجع ملخص نتيجة التقييم، والاحتمالات المتوقعة، والتوصيات والخطوات المقترحة لمتابعة صحة قلبك."
      />

      <main className="container mx-auto max-w-6xl px-4 py-8 sm:py-12">
        {/* Report heading */}
        <div className="mb-6 flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10">
              <HeartPulse className="h-6 w-6 text-primary" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-400">
                SHIFAI HEALTH REPORT
              </p>
              <h2 className="mt-1 text-lg font-bold text-slate-900">
                تقرير تقييم مخاطر أمراض القلب
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                تقرير إلكتروني مبني على البيانات التي أدخلتها
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 print:hidden">
            <Button
              variant="outline"
              onClick={handlePrint}
              className="gap-2 border-slate-200"
            >
              <Printer className="h-4 w-4" />
              طباعة التقرير
            </Button>
            <Button asChild className="gap-2">
              <Link href="/heart-assessment">
                <Activity className="h-4 w-4" />
                تقييم جديد
              </Link>
            </Button>
          </div>
        </div>

        {/* Main result */}
        <Card className={`mb-6 overflow-hidden rounded-2xl border ${accentBorder} shadow-sm`}>
          <div className={`h-1.5 w-full ${highRisk ? "bg-red-500" : "bg-emerald-500"}`} />
          <CardContent className="p-6 sm:p-8">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-start gap-4">
                <div className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${accentBg}`}>
                  {highRisk ? (
                    <AlertTriangle className={`h-7 w-7 ${accentText}`} />
                  ) : (
                    <CheckCircle2 className={`h-7 w-7 ${accentText}`} />
                  )}
                </div>

                <div>
                  <p className="mb-2 text-sm font-semibold text-slate-500">
                    ملخص نتيجة التقييم
                  </p>
                  <h1 className={`text-2xl font-extrabold sm:text-3xl ${accentText}`}>
                    {riskTitle}
                  </h1>
                  <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-600">
                    {riskDescription}
                  </p>
                  <div className={`mt-4 inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-bold ${accentBg} ${accentText}`}>
                    <span className={`h-2 w-2 rounded-full ${highRisk ? "bg-red-500" : "bg-emerald-500"}`} />
                    {highRisk ? "يُنصح بمراجعة طبيب متخصص" : "استمر في متابعة صحتك"}
                  </div>
                </div>
              </div>

              <div className={`min-w-[180px] rounded-2xl p-5 text-center ${accentBg}`}>
                <p className="text-xs font-semibold text-slate-500">
                  احتمالية الإصابة المقدّرة
                </p>
                <p className={`mt-2 text-4xl font-extrabold tabular-nums ${accentText}`}>
                  {probabilityDisease.toFixed(1)}%
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  وفقًا لنتيجة النموذج
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Metrics */}
        <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Card className="rounded-2xl border-slate-200 shadow-sm">
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-50">
                  <TrendingUp className="h-5 w-5 text-red-600" />
                </div>
                <span className="text-xs font-medium text-slate-400">01</span>
              </div>
              <p className="mt-4 text-sm font-medium text-slate-500">
                احتمالية الإصابة
              </p>
              <p className="mt-1 text-3xl font-extrabold text-slate-900 tabular-nums">
                {probabilityDisease.toFixed(1)}%
              </p>
              <p className="mt-2 text-xs leading-5 text-slate-500">
                الاحتمال الذي قدّره النموذج لوجود مؤشرات مرتبطة بأمراض القلب.
              </p>
            </CardContent>
          </Card>

          <Card className="rounded-2xl border-slate-200 shadow-sm">
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50">
                  <TrendingDown className="h-5 w-5 text-emerald-600" />
                </div>
                <span className="text-xs font-medium text-slate-400">02</span>
              </div>
              <p className="mt-4 text-sm font-medium text-slate-500">
                احتمالية عدم الإصابة
              </p>
              <p className="mt-1 text-3xl font-extrabold text-slate-900 tabular-nums">
                {probabilityNoDisease.toFixed(1)}%
              </p>
              <p className="mt-2 text-xs leading-5 text-slate-500">
                الاحتمال المقابل وفقًا للبيانات التي تم تحليلها.
              </p>
            </CardContent>
          </Card>

          <Card className="rounded-2xl border-slate-200 shadow-sm sm:col-span-2 lg:col-span-1">
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50">
                  <Activity className="h-5 w-5 text-blue-600" />
                </div>
                <span className="text-xs font-medium text-slate-400">03</span>
              </div>
              <p className="mt-4 text-sm font-medium text-slate-500">
                ثقة النموذج
              </p>
              <p className="mt-1 text-3xl font-extrabold text-slate-900 tabular-nums">
                {confidence != null && Number.isFinite(confidence)
                  ? `${confidence.toFixed(1)}%`
                  : "غير متاح"}
              </p>
              <p className="mt-2 text-xs leading-5 text-slate-500">
                مؤشر الثقة الذي أرجعه النموذج، وليس نسبة ضمان لصحة النتيجة.
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.55fr_1fr]">
          {/* Main content */}
          <div className="space-y-6">
            {/* Probability breakdown */}
            <Card className="rounded-2xl border-slate-200 shadow-sm">
              <CardContent className="p-6 sm:p-7">
                <SectionTitle
                  icon={Activity}
                  eyebrow="تحليل النتيجة"
                  title="توزيع احتمالات التقييم"
                  description="يوضح الرسم التالي الاحتمالات التي أرجعها النموذج لكل من النتيجتين."
                />

                <div className="space-y-6">
                  <ProbabilityBar
                    label="احتمالية الإصابة"
                    value={probabilityDisease}
                    color="red"
                    description="الاحتمال المرتبط بالفئة التي تمثل وجود مرض بالقلب."
                  />
                  <ProbabilityBar
                    label="احتمالية عدم الإصابة"
                    value={probabilityNoDisease}
                    color="green"
                    description="الاحتمال المرتبط بالفئة التي تمثل عدم وجود مرض بالقلب."
                  />
                </div>

                <div className="mt-6 flex items-start gap-3 rounded-xl bg-blue-50 p-4">
                  <Info className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" />
                  <p className="text-xs leading-6 text-blue-900">
                    الاحتمالات دي ناتجة عن النموذج بناءً على البيانات المدخلة، ومش معناها تأكيد وجود المرض أو نفيه. التفسير الطبي النهائي بيحتاج مراجعة الطبيب والفحوصات المناسبة.
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Assessment interpretation */}
            <Card className="rounded-2xl border-slate-200 shadow-sm">
              <CardContent className="p-6 sm:p-7">
                <SectionTitle
                  icon={ClipboardCheck}
                  eyebrow="تفسير النتيجة"
                  title="ملخص التقييم الصحي"
                  description="الملخص التالي يوضح النتيجة التي أرجعها النظام لحالتك."
                />

                <div className={`rounded-xl border p-5 ${accentBorder} ${accentBg}`}>
                  <div className="mb-3 flex items-center gap-2">
                    {highRisk ? (
                      <AlertTriangle className={`h-5 w-5 ${accentText}`} />
                    ) : (
                      <CheckCircle2 className={`h-5 w-5 ${accentText}`} />
                    )}
                    <h3 className={`font-bold ${accentText}`}>
                      {riskTitle}
                    </h3>
                  </div>
                  <p className="text-sm leading-7 text-slate-700">
                    {results.diagnosis ||
                      "تم الانتهاء من تحليل البيانات المدخلة. يُرجى مراجعة ملخص الاحتمالات والتوصيات أدناه."}
                  </p>
                </div>

                <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-sm font-bold text-slate-800">
                    كيف يتم تحديد نتيجة التقييم؟
                  </p>
                  <p className="mt-2 text-sm leading-7 text-slate-600">
                    يعتمد النموذج على مقارنة الاحتمالات التي يحسبها بالحد الفاصل المستخدم في التقييم. النتيجة المعروضة هي تصنيف آلي للبيانات المدخلة، ولا تمثل تشخيصًا طبيًا أو تقييمًا شاملًا لحالتك.
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4">
                    <span className="text-xs text-slate-500">
                      الحد الفاصل المستخدم في النموذج
                    </span>
                    <span className="rounded-lg bg-white px-3 py-1.5 text-sm font-bold text-slate-800">
                      {Number(threshold).toFixed(3)}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Personalized recommendations */}
            {recommendations.length > 0 && (
              <Card className="rounded-2xl border-slate-200 shadow-sm">
                <CardContent className="p-6 sm:p-7">
                  <SectionTitle
                    icon={Stethoscope}
                    eyebrow="توصيات التقييم"
                    title="توصيات مرتبطة بنتيجتك"
                    description="النقاط التالية هي التوصيات التي أرجعها النظام بناءً على نتيجة التقييم."
                  />
                  <CheckList items={recommendations} />
                </CardContent>
              </Card>
            )}

            {/* Next steps */}
            <Card className="rounded-2xl border-slate-200 shadow-sm">
              <CardContent className="p-6 sm:p-7">
                <SectionTitle
                  icon={ArrowLeft}
                  eyebrow="خطوات المتابعة"
                  title="إيه الخطوة الجاية؟"
                  description="خطوات عملية تساعدك تتابع صحة قلبك بطريقة مسؤولة."
                />

                <div className="space-y-5">
                  {nextSteps.map((step, index) => (
                    <div key={index} className="flex gap-4">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
                        {index + 1}
                      </div>
                      <p className="pt-1 text-sm leading-7 text-slate-700">
                        {step}
                      </p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Sidebar */}
          <aside className="space-y-6">
            {/* Current classification */}
            <Card className="rounded-2xl border-slate-200 shadow-sm">
              <CardContent className="p-6">
                <SectionTitle
                  icon={Heart}
                  title="تصنيف النتيجة"
                  description="التصنيف الذي أرجعه النموذج."
                />

                <div className={`rounded-xl p-5 text-center ${accentBg}`}>
                  <div className={`mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-white`}>
                    {highRisk ? (
                      <AlertTriangle className={`h-6 w-6 ${accentText}`} />
                    ) : (
                      <ShieldCheck className={`h-6 w-6 ${accentText}`} />
                    )}
                  </div>
                  <p className={`text-lg font-extrabold ${accentText}`}>
                    {highRisk ? "نتيجة مرتفعة الخطورة" : "نتيجة منخفضة الخطورة"}
                  </p>
                  <p className="mt-2 text-xs leading-6 text-slate-600">
                    {highRisk
                      ? "يُنصح بمراجعة طبيب متخصص لتقييم عوامل الخطورة."
                      : "النتيجة لا تلغي أهمية المتابعة الدورية أو مراجعة الطبيب عند ظهور أعراض."}
                  </p>
                </div>

                <div className="mt-5 space-y-3">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="text-slate-500">النتيجة المسجلة</span>
                    <span className="font-bold text-slate-800">
                      {highRisk ? "1 - مرتفع" : "0 - منخفض"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="text-slate-500">مستوى الخطورة</span>
                    <span className="font-bold text-slate-800">
                      {results.risk_level || (highRisk ? "مرتفع" : "منخفض")}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* All probabilities */}
            {results.all_probabilities &&
              Object.keys(results.all_probabilities).length > 0 && (
                <Card className="rounded-2xl border-slate-200 shadow-sm">
                  <CardContent className="p-6">
                    <SectionTitle
                      icon={Activity}
                      title="تفاصيل الاحتمالات"
                      description="تفاصيل الفئات التي عرضها النموذج."
                    />

                    <div className="space-y-3">
                      {Object.entries(results.all_probabilities).map(
                        ([key, value]) => {
                          const prob = Number(value) * 100
                          const isCurrent =
                            (key === "1" && highRisk) ||
                            (key === "0" && !highRisk)

                          const label =
                            key === "1"
                              ? "وجود مرض في القلب"
                              : key === "0"
                                ? "عدم وجود مرض في القلب"
                                : key.replace(/_/g, " ")

                          return (
                            <div
                              key={key}
                              className={`rounded-xl border p-4 ${isCurrent
                                  ? `${accentBorder} ${accentBg}`
                                  : "border-slate-100 bg-slate-50"
                                }`}
                            >
                              <div className="flex items-center justify-between gap-3">
                                <span className="text-sm font-semibold text-slate-700">
                                  {label}
                                </span>
                                <span
                                  className={`text-lg font-extrabold tabular-nums ${isCurrent ? accentText : "text-slate-700"
                                    }`}
                                >
                                  {Number.isFinite(prob)
                                    ? `${prob.toFixed(1)}%`
                                    : "—"}
                                </span>
                              </div>
                              {isCurrent && (
                                <p className={`mt-2 text-xs font-semibold ${accentText}`}>
                                  <CheckCircle2 className="ms-1 inline h-3.5 w-3.5" />
                                  التصنيف الحالي
                                </p>
                              )}
                            </div>
                          )
                        },
                      )}
                    </div>
                  </CardContent>
                </Card>
              )}

            {/* Medical follow-up */}
            <Card className="rounded-2xl border-slate-200 shadow-sm">
              <CardContent className="p-6">
                <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10">
                  <UserRound className="h-5 w-5 text-primary" />
                </div>
                <h3 className="text-lg font-bold text-slate-900">
                  المتابعة مع طبيب متخصص
                </h3>
                <p className="mt-2 text-sm leading-7 text-slate-600">
                  الطبيب هو الشخص المؤهل لتقييم عوامل الخطورة، ومراجعة تاريخك الصحي، وطلب الفحوصات المناسبة عند الحاجة.
                </p>
                <Button asChild className="mt-5 w-full gap-2">
                  <Link href="/contact">
                    تواصل مع متخصص
                    <ChevronLeft className="h-4 w-4" />
                  </Link>
                </Button>
              </CardContent>
            </Card>

            {/* Emergency warning */}
            <Card className="rounded-2xl border border-red-200 bg-red-50 shadow-none">
              <CardContent className="p-5">
                <div className="flex items-center gap-2 text-red-700">
                  <AlertCircle className="h-5 w-5 shrink-0" />
                  <h3 className="font-bold">متى تحتاج مساعدة فورية؟</h3>
                </div>
                <p className="mt-3 text-sm leading-7 text-red-900">
                  لو عندك ألم أو ضغط في الصدر، أو ضيق شديد في التنفس، أو إغماء، أو أعراض مفاجئة ومقلقة، اطلب الإسعاف أو توجّه للطوارئ فورًا. متستناش نتيجة التقييم الإلكتروني.
                </p>
              </CardContent>
            </Card>
          </aside>
        </div>

        {/* Important information */}
        <Card className="mt-8 overflow-hidden rounded-2xl border-slate-200 shadow-sm">
          <CardContent className="p-6 sm:p-7">
            <div className="flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50">
                <Info className="h-5 w-5 text-amber-600" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  معلومات مهمة عن نتيجة التقييم
                </h2>
                <div className="mt-3 space-y-2 text-sm leading-7 text-slate-600">
                  <p>
                    النتيجة المعروضة هي تقييم مبدئي آلي مبني على البيانات التي تم إدخالها، ولا تُعد تشخيصًا طبيًا مؤكدًا.
                  </p>
                  <p>
                    انخفاض الاحتمالية لا يعني استبعاد وجود مشكلة صحية، وارتفاعها لا يعني بالضرورة تأكيد الإصابة بمرض في القلب.
                  </p>
                  <p>
                    لا تعتمد على النتيجة وحدها لاتخاذ قرارات علاجية، ولا تبدأ أو توقف أي دواء دون الرجوع إلى طبيب مؤهل.
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Actions */}
        <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm print:hidden">
          <div className="text-center">
            <h2 className="text-xl font-bold text-slate-900">
              كمّل متابعة صحتك مع شيف إيه آي
            </h2>
            <p className="mt-2 text-sm leading-7 text-slate-500">
              تقدر تعيد التقييم، أو تستكشف باقي الخدمات الصحية، أو تتواصل مع متخصص لمراجعة النتيجة.
            </p>
          </div>

          <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
            <Button asChild className="gap-2">
              <Link href="/heart-assessment">
                <HeartPulse className="h-4 w-4" />
                إعادة تقييم صحة القلب
              </Link>
            </Button>

            <Button asChild variant="outline" className="gap-2">
              <Link href="/services">
                استكشف الخدمات الصحية
                <ArrowLeft className="h-4 w-4" />
              </Link>
            </Button>

            <Button
              variant="outline"
              onClick={handlePrint}
              className="gap-2"
            >
              <Download className="h-4 w-4" />
              حفظ التقرير PDF
            </Button>
          </div>
        </div>

        {/* Disclaimer */}
        <div className="mx-auto mt-8 max-w-4xl rounded-xl border border-slate-200 bg-slate-100/70 p-5 text-center">
          <div className="mb-2 flex items-center justify-center gap-2 text-slate-700">
            <ShieldCheck className="h-4 w-4" />
            <strong className="text-sm">إخلاء المسؤولية الطبية</strong>
          </div>
          <p className="text-xs leading-6 text-slate-500">
            أداة تقييم صحة القلب على شيف إيه آي مخصصة لتقديم معلومات وتقييم مبدئي بمساعدة الذكاء الاصطناعي. لا تُغني عن استشارة الطبيب أو الفحص السريري أو التشخيص والعلاج الطبي المتخصص. يجب مراجعة طبيب مؤهل لتقييم حالتك وتحديد الرعاية المناسبة.
          </p>
        </div>

        <div className="mt-6 flex justify-center print:hidden">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 transition hover:text-primary"
          >
            <ArrowRight className="h-4 w-4" />
            الرجوع إلى الصفحة الرئيسية
          </Link>
        </div>
      </main>

      <style jsx global>{`
        @media print {
          body {
            background: white !important;
          }

          header,
          nav,
          footer {
            display: none !important;
          }

          .print\\:hidden {
            display: none !important;
          }

          main {
            max-width: 100% !important;
            padding: 12px !important;
          }

          section,
          article,
          [class*="rounded-2xl"] {
            break-inside: avoid;
          }

          * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        }
      `}</style>
    </div>
  )
}
