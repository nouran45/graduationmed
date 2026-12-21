
"use client"

import { useEffect, useState, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import {
  AlertTriangle,
  BarChart3,
  Bone,
  CheckCircle2,
  ClipboardList,
  Info,
  ShieldCheck,
  Stethoscope,
  Activity,
  CalendarCheck,
  ImageIcon,
  ArrowRight,
  RefreshCw,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { SiteHeader } from "@/components/site-header"
import { PageHero } from "@/components/page-hero"

type ProbabilityMap = Record<string, number>

interface InjuryInformation {
  location?: string
  painLevel?: string
  swelling?: string
  mechanism?: string
  symptoms?: string
}

interface XRayResult {
  success?: boolean
  diagnosis: string
  disease?: string
  label?: number
  confidence: number
  severity?: string
  treatment?: string
  all_probabilities?: ProbabilityMap
  probability_fracture?: number
  probability_no_fracture?: number
  stage?: string
  clinical_tier?: string
  clinical_action?: string
  needs_radiologist_review?: boolean
  notes?: string
  type?: string
  uploadedImage?: string
  injuryInformation?: InjuryInformation
  completedAt?: string
}

function isFractureDetected(diagnosis?: string) {
  const text = (diagnosis || "").trim().toLowerCase()

  if (
    text.includes("no fracture") ||
    text.includes("not fractured") ||
    text.includes("without fracture") ||
    text.includes("no evidence of fracture") ||
    text.includes("no_fracture")
  ) {
    return false
  }

  return text.includes("fracture")
}

function toPercent(value?: number, digits = 1) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "غير متاح"
  }

  const percentValue = value <= 1 ? value * 100 : value

  return `${Math.max(0, Math.min(100, percentValue)).toFixed(digits)}٪`
}

function getProgressWidth(value?: number) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "0%"
  }

  const percentValue = value <= 1 ? value * 100 : value

  return `${Math.max(0, Math.min(100, percentValue))}%`
}

function getProbability(
  results: XRayResult,
  key: "fracture" | "no_fracture"
) {
  if (key === "fracture") {
    return (
      results.probability_fracture ??
      results.all_probabilities?.["Fracture"] ??
      results.all_probabilities?.["fracture"]
    )
  }

  return (
    results.probability_no_fracture ??
    results.all_probabilities?.["No Fracture"] ??
    results.all_probabilities?.["no_fracture"] ??
    results.all_probabilities?.["not fractured"]
  )
}

function getProbabilityEntries(results: XRayResult) {
  if (
    results.all_probabilities &&
    Object.keys(results.all_probabilities).length > 0
  ) {
    return Object.entries(results.all_probabilities)
  }

  const fallback: ProbabilityMap = {}

  if (typeof results.probability_fracture === "number") {
    fallback.Fracture = results.probability_fracture
  }

  if (typeof results.probability_no_fracture === "number") {
    fallback["No Fracture"] = results.probability_no_fracture
  }

  return Object.entries(fallback)
}

function translateDiagnosis(diagnosis?: string, disease?: string) {
  const value = (diagnosis || disease || "").trim()
  const normalized = value.toLowerCase()

  if (!value) return "النتيجة غير متاحة"

  if (
    normalized.includes("no fracture") ||
    normalized.includes("not fractured") ||
    normalized.includes("without fracture") ||
    normalized.includes("no evidence of fracture") ||
    normalized.includes("no_fracture")
  ) {
    return "لم تظهر مؤشرات واضحة على وجود كسر"
  }

  if (
    normalized.includes("fracture suspected") ||
    normalized.includes("suspected fracture")
  ) {
    return "اشتباه في وجود كسر"
  }

  if (
    normalized.includes("fracture detected") ||
    normalized === "fracture"
  ) {
    return "مؤشرات محتملة على وجود كسر"
  }

  return value
}

function translateProbabilityLabel(label: string) {
  const normalized = label.toLowerCase()

  if (
    normalized.includes("no fracture") ||
    normalized.includes("not fractured") ||
    normalized.includes("no_fracture")
  ) {
    return "عدم وجود كسر"
  }

  if (normalized.includes("fracture")) {
    return "وجود كسر"
  }

  return label
}

function translateInjuryLocation(value?: string) {
  const options: Record<string, string> = {
    wrist: "الرسغ",
    hand: "اليد",
    arm: "الذراع",
    elbow: "الكوع",
    shoulder: "الكتف",
    rib: "الأضلاع",
    hip: "الحوض",
    leg: "الساق",
    ankle: "الكاحل",
    foot: "القدم",
    other: "مكان آخر",
  }

  return value ? options[value.toLowerCase()] || value : "غير محدد"
}

function translatePainLevel(value?: string) {
  const options: Record<string, string> = {
    mild: "خفيف",
    moderate: "متوسط",
    severe: "شديد",
  }

  return value ? options[value.toLowerCase()] || value : "غير محدد"
}

function translateSwelling(value?: string) {
  const options: Record<string, string> = {
    yes: "نعم",
    no: "لا",
    unknown: "مش متأكد",
  }

  return value ? options[value.toLowerCase()] || value : "غير محدد"
}

function translateMechanism(value?: string) {
  const options: Record<string, string> = {
    fall: "وقعة أو سقوط",
    sports: "إصابة أثناء ممارسة الرياضة",
    accident: "حادث",
    direct_impact: "خبطة مباشرة",
    unknown: "سبب غير معروف",
  }

  return value ? options[value.toLowerCase()] || value : "غير محدد"
}

function translateSeverity(value?: string) {
  if (!value) return "غير محددة"

  const normalized = value.toLowerCase().trim()

  const options: Record<string, string> = {
    mild: "بسيطة",
    low: "منخفضة",
    moderate: "متوسطة",
    medium: "متوسطة",
    severe: "شديدة",
    high: "مرتفعة",
    critical: "حرجة",
    normal: "طبيعية",
  }

  return options[normalized] || value
}

function translateClinicalTier(value?: string) {
  if (!value) return "غير محدد"

  const normalized = value.toLowerCase().trim()

  const options: Record<string, string> = {
    low: "مستوى خطورة منخفض",
    moderate: "مستوى خطورة متوسط",
    high: "مستوى خطورة مرتفع",
    critical: "حالة تستدعي اهتمامًا عاجلًا",
    routine: "متابعة اعتيادية",
    urgent: "تحتاج إلى تقييم طبي عاجل",
    emergency: "حالة طارئة",
  }

  return options[normalized] || value
}

function formatDate(value?: string) {
  if (!value) return null

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) return null

  return new Intl.DateTimeFormat("ar-EG", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date)
}

function generateRecommendations(results: XRayResult) {
  const recommendations: string[] = []

  if (results.clinical_action) {
    recommendations.push(results.clinical_action)
  }

  if (isFractureDetected(results.diagnosis)) {
    recommendations.push(
      "يُفضل مراجعة طبيب عظام أو أخصائي أشعة لقراءة الصورة وتأكيد النتيجة.",
      "حاول تتجنب الضغط على المنطقة المصابة أو تحريكها بشكل ممكن يزود الألم لحين تقييمها طبيًا.",
      "لو عندك ألم شديد أو تشوه واضح أو تنميل أو جرح مفتوح، اطلب رعاية طبية عاجلة."
    )
  } else {
    recommendations.push(
      "تحليل الصورة لم يُظهر مؤشرات واضحة على وجود كسر.",
      "عدم ظهور مؤشرات للكسر لا يستبعد الإصابة بشكل قاطع.",
      "لو الألم أو التورم أو صعوبة الحركة مستمرة، يُفضل مراجعة طبيب مختص."
    )
  }

  if (results.treatment) {
    recommendations.push(results.treatment)
  }

  return Array.from(new Set(recommendations))
}

function InfoBlock({
  label,
  children,
  tone = "neutral",
}: {
  label: string
  children: ReactNode
  tone?: "neutral" | "info" | "warn" | "ok"
}) {
  const tones = {
    neutral: "border-gray-200 bg-white",
    info: "border-blue-200 bg-blue-50",
    warn: "border-orange-200 bg-orange-50",
    ok: "border-green-200 bg-green-50",
  }

  return (
    <div className={`rounded-xl border p-4 ${tones[tone]}`}>
      <p className="text-xs font-medium text-gray-500">{label}</p>
      <div className="mt-1 break-words text-sm font-semibold leading-6 text-gray-900">
        {children}
      </div>
    </div>
  )
}

function SectionHeading({
  icon,
  title,
  description,
}: {
  icon: ReactNode
  title: string
  description?: string
}) {
  return (
    <div className="mb-5 flex items-start gap-3">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
        {icon}
      </div>

      <div>
        <h2 className="text-lg font-bold text-secondary">{title}</h2>

        {description && (
          <p className="mt-1 text-sm leading-6 text-gray-500">
            {description}
          </p>
        )}
      </div>
    </div>
  )
}

function ResultMetric({
  label,
  value,
  description,
  tone = "neutral",
}: {
  label: string
  value: string
  description?: string
  tone?: "neutral" | "danger" | "success"
}) {
  const colors = {
    neutral: "text-secondary",
    danger: "text-red-700",
    success: "text-green-700",
  }

  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-4">
      <p className="text-xs leading-5 text-gray-500">{label}</p>
      <p className={`mt-2 text-2xl font-bold ${colors[tone]}`}>
        {value}
      </p>

      {description && (
        <p className="mt-1 text-xs leading-5 text-gray-400">
          {description}
        </p>
      )}
    </div>
  )
}

export default function XRayResults() {
  const router = useRouter()

  const [results, setResults] = useState<XRayResult | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    try {
      const storedResults = sessionStorage.getItem("xrayResults")

      if (!storedResults) {
        router.replace("/x-ray")
        return
      }

      const parsedResults = JSON.parse(storedResults) as XRayResult

      if (!parsedResults || typeof parsedResults !== "object") {
        router.replace("/x-ray")
        return
      }

      setResults(parsedResults)
    } catch (error) {
      console.error("Failed to load X-ray results:", error)
      router.replace("/x-ray")
    } finally {
      setIsLoading(false)
    }
  }, [router])

  if (isLoading || !results) {
    return (
      <div
        dir="rtl"
        className="flex min-h-screen items-center justify-center bg-muted/40 px-4"
      >
        <div className="text-center">
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-2 border-gray-200 border-t-primary" />
          <p className="text-sm text-gray-600">
            جاري تجهيز تقرير نتيجة الأشعة...
          </p>
        </div>
      </div>
    )
  }

  const fractureDetected = isFractureDetected(results.diagnosis)
  const fractureProbability = getProbability(results, "fracture")
  const noFractureProbability = getProbability(results, "no_fracture")
  const probabilityEntries = getProbabilityEntries(results)
  const recommendations = generateRecommendations(results)
  const injury = results.injuryInformation
  const completedDate = formatDate(results.completedAt)

  return (
    <div dir="rtl" className="min-h-screen bg-muted/40">
      <SiteHeader activeHref="/x-ray" />

      <PageHero
        crumbs={[
          { label: "الرئيسية", href: "/" },
          { label: "تقييم الأشعة", href: "/x-ray" },
          { label: "نتيجة التقييم" },
        ]}
        badge="تقرير التقييم المبدئي"
        title="نتيجة تقييم صورة الأشعة"
        description="هتلاقي هنا ملخص تحليل صورة الأشعة، ومؤشرات الاحتمالات، والتوصيات، والمعلومات اللي سجلتها عن الإصابة."
        highlights={[
          "ملخص نتيجة التحليل",
          "مؤشرات الاحتمالات",
          "التوصيات والخطوات التالية",
        ]}
      />

      <main className="container mx-auto max-w-6xl px-4 py-8 sm:py-10">
        <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-xl font-bold text-secondary">
              تقرير تقييم الأشعة
            </h2>

            {completedDate && (
              <p className="mt-1 flex items-center gap-2 text-xs text-gray-500">
                <CalendarCheck className="h-4 w-4" />
                تاريخ إجراء التقييم: {completedDate}
              </p>
            )}
          </div>

          <Button
            variant="outline"
            onClick={() => router.push("/x-ray")}
            className="w-full sm:w-auto"
          >
            <RefreshCw className="ml-2 h-4 w-4" />
            تقييم صورة جديدة
          </Button>
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-[1.65fr_1fr]">
          <div className="min-w-0 space-y-6">
            {/* Main result */}
            <Card className="overflow-hidden rounded-2xl border shadow-sm">
              <CardContent className="p-5 sm:p-7">
                <div
                  className={`rounded-2xl border p-5 sm:p-6 ${fractureDetected
                      ? "border-red-200 bg-red-50"
                      : "border-green-200 bg-green-50"
                    }`}
                >
                  <div className="flex items-start gap-4">
                    <div
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${fractureDetected ? "bg-red-100" : "bg-green-100"
                        }`}
                    >
                      {fractureDetected ? (
                        <AlertTriangle className="h-6 w-6 text-red-700" />
                      ) : (
                        <CheckCircle2 className="h-6 w-6 text-green-700" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-gray-500">
                        ملخص نتيجة التحليل
                      </p>

                      <h1
                        className={`mt-2 text-xl font-bold leading-8 sm:text-2xl ${fractureDetected ? "text-red-900" : "text-green-900"
                          }`}
                      >
                        {translateDiagnosis(
                          results.diagnosis,
                          results.disease
                        )}
                      </h1>

                      <p
                        className={`mt-3 text-sm leading-7 ${fractureDetected ? "text-red-800" : "text-green-800"
                          }`}
                      >
                        {fractureDetected
                          ? "الصورة فيها مؤشرات محتملة على وجود كسر. مهم إن طبيب مختص يراجع الأشعة والأعراض علشان يتأكد من النتيجة ويحدد الخطوة المناسبة."
                          : "التحليل لم يرصد مؤشرات واضحة على وجود كسر في الصورة. لكن ده مش معناه استبعاد الإصابة بشكل نهائي، خصوصًا لو الألم أو الأعراض لسه مستمرة."}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-5 grid gap-3 sm:grid-cols-3">
                  <ResultMetric
                    label="ثقة النموذج في النتيجة"
                    value={toPercent(results.confidence)}
                    description="مؤشر على مدى ثقة النموذج في تحليله"
                  />

                  <ResultMetric
                    label="احتمالية وجود كسر"
                    value={toPercent(fractureProbability)}
                    tone="danger"
                    description="حسب تحليل صورة الأشعة"
                  />

                  <ResultMetric
                    label="احتمالية عدم وجود كسر"
                    value={toPercent(noFractureProbability)}
                    tone="success"
                    description="حسب تحليل صورة الأشعة"
                  />
                </div>

                <div className="mt-4 flex items-start gap-2 rounded-xl bg-blue-50 p-4">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
                  <p className="text-xs leading-6 text-blue-900">
                    النسب دي مؤشرات ناتجة عن تحليل الذكاء الاصطناعي، ومش
                    تشخيصًا مؤكدًا. كمان نسبة ثقة النموذج مش بالضرورة تعبر
                    عن الاحتمال الحقيقي للإصابة.
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Medical follow-up */}
            <Card className="rounded-2xl border shadow-sm">
              <CardContent className="p-5 sm:p-6">
                <SectionHeading
                  icon={<ShieldCheck className="h-5 w-5" />}
                  title="التقييم والمتابعة الطبية"
                  description="معلومات إضافية تساعدك تعرف الخطوة المناسبة بعد ظهور النتيجة."
                />

                <div className="grid gap-3 sm:grid-cols-2">
                  {results.clinical_tier && (
                    <InfoBlock label="مستوى التقييم" tone="info">
                      {translateClinicalTier(results.clinical_tier)}
                    </InfoBlock>
                  )}

                  {results.severity && (
                    <InfoBlock label="درجة الإصابة حسب التحليل">
                      {translateSeverity(results.severity)}
                    </InfoBlock>
                  )}

                  {results.clinical_action && (
                    <div className="sm:col-span-2">
                      <InfoBlock label="الإجراء المقترح" tone="info">
                        {results.clinical_action}
                      </InfoBlock>
                    </div>
                  )}

                  {typeof results.needs_radiologist_review === "boolean" && (
                    <div className="sm:col-span-2">
                      <InfoBlock
                        label="مراجعة أخصائي الأشعة"
                        tone={
                          results.needs_radiologist_review ? "warn" : "ok"
                        }
                      >
                        {results.needs_radiologist_review
                          ? "النظام بيوصي بمراجعة أخصائي أشعة لتقييم الصورة وتأكيد النتيجة."
                          : "النظام لم يحدد حاجة إضافية للمراجعة، لكن ده لا يغني عن استشارة الطبيب لو عندك أعراض."}
                      </InfoBlock>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Injury details */}
            {injury && (
              <Card className="rounded-2xl border shadow-sm">
                <CardContent className="p-5 sm:p-6">
                  <SectionHeading
                    icon={<ClipboardList className="h-5 w-5" />}
                    title="تفاصيل الإصابة"
                    description="المعلومات اللي سجلتها قبل إجراء تقييم الأشعة."
                  />

                  <div className="grid gap-3 sm:grid-cols-2">
                    <InfoBlock label="مكان الإصابة">
                      {translateInjuryLocation(injury.location)}
                    </InfoBlock>

                    <InfoBlock label="شدة الألم">
                      {translatePainLevel(injury.painLevel)}
                    </InfoBlock>

                    <InfoBlock label="هل فيه تورم؟">
                      {translateSwelling(injury.swelling)}
                    </InfoBlock>

                    <InfoBlock label="سبب الإصابة">
                      {translateMechanism(injury.mechanism)}
                    </InfoBlock>
                  </div>

                  {injury.symptoms?.trim() && (
                    <div className="mt-3">
                      <InfoBlock label="أعراض أو تفاصيل إضافية">
                        {injury.symptoms}
                      </InfoBlock>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Probability breakdown */}
            {probabilityEntries.length > 0 && (
              <Card className="rounded-2xl border shadow-sm">
                <CardContent className="p-5 sm:p-6">
                  <SectionHeading
                    icon={<BarChart3 className="h-5 w-5" />}
                    title="تفاصيل نتيجة التحليل"
                    description="توزيع المؤشرات اللي ظهرت من تحليل صورة الأشعة."
                  />

                  <div className="space-y-5">
                    {probabilityEntries.map(([label, value]) => {
                      const normalizedLabel = label.toLowerCase()

                      const isFracture =
                        normalizedLabel.includes("fracture") &&
                        !normalizedLabel.includes("no") &&
                        !normalizedLabel.includes("not") &&
                        !normalizedLabel.includes("without")

                      return (
                        <div key={label}>
                          <div className="mb-2 flex items-center justify-between gap-3">
                            <span className="text-sm font-medium text-gray-700">
                              {translateProbabilityLabel(label)}
                            </span>

                            <span className="text-sm font-bold text-secondary">
                              {toPercent(value)}
                            </span>
                          </div>

                          <div className="h-3 overflow-hidden rounded-full bg-gray-100">
                            <div
                              className={`h-full rounded-full transition-all ${isFracture ? "bg-red-500" : "bg-green-500"
                                }`}
                              style={{ width: getProgressWidth(value) }}
                            />
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  <p className="mt-5 rounded-xl bg-gray-50 p-3 text-xs leading-6 text-gray-500">
                    الأرقام دي بتوضح مخرجات النموذج، لكنها مش بديل عن تقرير
                    أخصائي الأشعة أو التقييم الطبي.
                  </p>
                </CardContent>
              </Card>
            )}

            {/* Recommendations */}
            <Card className="rounded-2xl border shadow-sm">
              <CardContent className="p-5 sm:p-6">
                <SectionHeading
                  icon={<Stethoscope className="h-5 w-5" />}
                  title="إيه الخطوة التالية؟"
                  description="إرشادات عامة تساعدك تتعامل مع النتيجة بشكل آمن."
                />

                <ul className="space-y-4">
                  {recommendations.map((recommendation, index) => (
                    <li key={index} className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                        <CheckCircle2 className="h-4 w-4" />
                      </span>

                      <p className="text-sm leading-7 text-gray-700">
                        {recommendation}
                      </p>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>

            {/* Additional notes */}
            {results.notes && (
              <Card className="rounded-2xl border border-blue-100 shadow-sm">
                <CardContent className="p-5 sm:p-6">
                  <div className="flex items-start gap-3">
                    <Info className="mt-1 h-5 w-5 shrink-0 text-blue-700" />

                    <div>
                      <h2 className="font-bold text-secondary">
                        ملاحظات إضافية
                      </h2>

                      <p className="mt-2 whitespace-pre-line text-sm leading-7 text-gray-700">
                        {results.notes}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Emergency warning */}
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />

                <div>
                  <h2 className="font-bold text-amber-900">
                    إمتى لازم تطلب مساعدة طبية عاجلة؟
                  </h2>

                  <p className="mt-2 text-sm leading-7 text-amber-800">
                    لو عندك ألم شديد، أو تشوه واضح في الطرف المصاب، أو جرح
                    مفتوح، أو تنميل، أو برودة وتغير في لون الطرف، اطلب
                    رعاية طبية عاجلة. متعتمدش على نتيجة التحليل وحدها في
                    الحالات دي.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Sidebar */}
          <aside className="space-y-5">
            {/* X-ray image */}
            <Card className="overflow-hidden rounded-2xl border shadow-sm">
              <CardContent className="p-5">
                <SectionHeading
                  icon={<Bone className="h-5 w-5" />}
                  title="صورة الأشعة"
                  description="الصورة اللي تم استخدامها في التقييم."
                />

                <div className="flex aspect-square items-center justify-center overflow-hidden rounded-xl border bg-gray-950">
                  {results.uploadedImage ? (
                    <img
                      src={results.uploadedImage}
                      alt="صورة الأشعة التي تم تحليلها"
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <div className="px-5 text-center text-gray-400">
                      <ImageIcon className="mx-auto mb-3 h-10 w-10" />

                      <p className="text-sm leading-6">
                        معاينة صورة الأشعة مش متاحة في التقرير.
                      </p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Quick summary */}
            <Card className="rounded-2xl border shadow-sm">
              <CardContent className="p-5">
                <SectionHeading
                  icon={<Activity className="h-5 w-5" />}
                  title="ملخص سريع"
                />

                <div className="space-y-3">
                  <InfoBlock label="نتيجة التقييم">
                    {translateDiagnosis(results.diagnosis, results.disease)}
                  </InfoBlock>

                  <InfoBlock label="ثقة النموذج">
                    {toPercent(results.confidence)}
                  </InfoBlock>

                  <InfoBlock
                    label="مراجعة أخصائي الأشعة"
                    tone={
                      results.needs_radiologist_review
                        ? "warn"
                        : "neutral"
                    }
                  >
                    {typeof results.needs_radiologist_review === "boolean"
                      ? results.needs_radiologist_review
                        ? "موصى بها"
                        : "لم يحددها النظام"
                      : "غير محدد"}
                  </InfoBlock>
                </div>
              </CardContent>
            </Card>

            {/* About */}
            <Card className="rounded-2xl border shadow-sm">
              <CardContent className="p-5">
                <SectionHeading
                  icon={<ShieldCheck className="h-5 w-5" />}
                  title="عن تقييم الأشعة"
                />

                <div className="space-y-3 text-sm leading-7 text-gray-600">
                  <p>
                    المنصة بتستخدم الذكاء الاصطناعي لتحليل صورة الأشعة
                    ورصد مؤشرات ممكن تكون مرتبطة بوجود كسر.
                  </p>

                  <p>
                    التقييم بيوفر قراءة أولية مساعدة، لكنه مش بديل عن
                    مراجعة أخصائي الأشعة أو الفحص السريري عند الطبيب.
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Privacy */}
            <div className="rounded-2xl border border-gray-200 bg-white p-5">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <ShieldCheck className="h-5 w-5" />
                </div>

                <h3 className="font-bold text-secondary">
                  معلومات جلستك
                </h3>
              </div>

              <p className="mt-3 text-sm leading-7 text-gray-600">
                التقرير ده محفوظ مؤقتًا داخل جلستك الحالية. لو خرجت من
                الجلسة أو بدأت جلسة جديدة، ممكن تحتاج تعيد التقييم علشان
                تعرض النتيجة مرة تانية.
              </p>
            </div>
          </aside>
        </div>

        {/* Actions */}
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Button
            onClick={() => router.push("/x-ray")}
            className="min-h-11"
          >
            <RefreshCw className="ml-2 h-4 w-4" />
            تقييم صورة أشعة جديدة
          </Button>

          <Button
            variant="outline"
            onClick={() => router.push("/dashboard")}
            className="min-h-11"
          >
            <ArrowRight className="ml-2 h-4 w-4" />
            الرجوع للوحة التحكم
          </Button>
        </div>

        {/* Medical disclaimer */}
        <div className="mx-auto mt-8 max-w-3xl rounded-2xl border border-gray-200 bg-white p-5 text-center">
          <p className="text-xs leading-7 text-gray-500">
            <strong className="text-gray-700">تنويه طبي مهم:</strong>{" "}
            نتيجة التقييم دي مبنية على تحليل آلي لصورة الأشعة، وهدفها
            تقديم معلومات أولية للمساعدة فقط. النتيجة مش تشخيصًا طبيًا
            نهائيًا، ومش بديل عن تقرير أخصائي الأشعة أو استشارة الطبيب.
            ممكن النموذج ما يكتشفش بعض الإصابات أو يحدد وجود كسر بشكل
            غير دقيق. لازم طبيب مختص يراجع صورة الأشعة والأعراض والفحص
            السريري علشان يحدد التشخيص والعلاج المناسب لحالتك.
          </p>
        </div>
      </main>
    </div>
  )
}
