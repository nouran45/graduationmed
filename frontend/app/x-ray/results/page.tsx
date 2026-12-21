
"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import {
  AlertTriangle,
  BarChart3,
  Bone,
  Brain,
  CheckCircle2,
  Info,
  ShieldCheck,
  Stethoscope,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { SiteHeader } from "@/components/site-header"
import { PageHero } from "@/components/page-hero"

type ProbabilityMap = Record<string, number>

interface StageEEnsembleInfo {
  efficientnet_weight?: number
  swin_weight?: number
  efficientnet_p_not_fractured?: number
  swin_p_not_fractured?: number
  raw_ensemble_p_not_fractured?: number
  calibrated_p_not_fractured?: number
  temperature_T?: number
  decision_threshold?: number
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
  ensemble?: StageEEnsembleInfo
  notes?: string
  type?: string
  uploadedImage?: string
}

function isFractureDetected(diagnosis?: string) {
  const text = (diagnosis || "").trim().toLowerCase()
  return text === "fracture" || text.includes("fracture suspected")
}

function toPercent(value?: number, digits = 1) {
  if (typeof value !== "number" || Number.isNaN(value)) {
    return "N/A"
  }

  const percentValue = value <= 1 ? value * 100 : value
  return `${ percentValue.toFixed(digits) }% `
}

function toFixedSafe(value?: number, digits = 3) {
  if (typeof value !== "number" || Number.isNaN(value)) {
    return "N/A"
  }

  return value.toFixed(digits)
}

function getProbability(results: XRayResult, key: "fracture" | "no_fracture") {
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
  if (results.all_probabilities && Object.keys(results.all_probabilities).length > 0) {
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

function generateRecommendations(results: XRayResult) {
  const recommendations: string[] = []

  if (results.clinical_action) {
    recommendations.push(results.clinical_action)
  }

  if (isFractureDetected(results.diagnosis)) {
    recommendations.push(
      "يُفضّل مراجعة أخصائي أشعة أو دكتور عظام في أقرب وقت ممكن.",
      "حاول تتجنب تحريك المنطقة المصابة أو تحميل أي وزن عليها لحد ما دكتور مختص يفحصها.",
      "اطلب رعاية طبية عاجلة لو عندك ألم شديد، أو تشوّه، أو تنميل، أو جرح مفتوح، أو ضعف في الدورة الدموية."
    )
  } else {
    recommendations.push(
      "نموذج الذكاء الاصطناعي ما اكتشفش وجود كسر في الصورة.",
      "لو عندك ألم أو تورّم أو تشوّه أو صعوبة في الحركة، فالأفضل برضه تخضع لفحص سريري عند دكتور مختص.",
      "تابع حالتك مع الطبيب لو الأعراض استمرت أو زادت."
    )
  }

  if (results.treatment) {
    recommendations.push(results.treatment)
  }

  return Array.from(new Set(recommendations))
}

function generateSummary(results: XRayResult) {
  const confidence = toPercent(results.confidence, 1)
  const tier = results.clinical_tier ? ` المستوى السريري: ${ results.clinical_tier }.` : ""
  const action = results.clinical_action ? ` الإجراء الموصى به: ${ results.clinical_action }.` : ""

  if (isFractureDetected(results.diagnosis)) {
    return `نموذج الأشعة السينية من المرحلة E اكتشف احتمال وجود كسر، بنسبة ثقة ${ confidence }.${ tier }${ action } `
  }

  return `نموذج الأشعة السينية من المرحلة E صنّف الصورة على إنها لا تُظهر كسر، بنسبة ثقة ${ confidence }.${ tier }${ action } `
}

function InfoBlock({
  label,
  children,
  tone = "neutral",
}: {
  label: string
  children: React.ReactNode
  tone?: "neutral" | "info" | "warn" | "ok"
}) {
  const tones = {
    neutral: "border-gray-200 bg-white",
    info: "border-blue-200 bg-blue-50",
    warn: "border-orange-200 bg-orange-50",
    ok: "border-green-200 bg-green-50",
  }

  return (
    <div className={`rounded - xl border p - 4 ${ tones[tone] } `}>
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</p>
      <div className="mt-1 font-semibold text-gray-900">{children}</div>
    </div>
  )
}

function CardTitleRow({ icon, title }: { icon: React.ReactNode; title: string }) {
  return (
    <div className="mb-4 flex items-center gap-2">
      {icon}
      <h3 className="text-lg font-bold text-secondary">{title}</h3>
    </div>
  )
}

export default function XRayResults() {
  const router = useRouter()
  const [results, setResults] = useState<XRayResult | null>(null)

  useEffect(() => {
    const storedResults = sessionStorage.getItem("xrayResults")

    if (!storedResults) {
      router.push("/x-ray")
      return
    }

    try {
      setResults(JSON.parse(storedResults))
    } catch (error) {
      console.error("Failed to parse X-ray results:", error)
      router.push("/x-ray")
    }
  }, [router])

  if (!results) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted/40">
        <div className="text-center">
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-b-2 border-primary" />
          <p className="text-gray-600">جاري تحميل نتائج الأشعة...</p>
        </div>
      </div>
    )
  }

  const fractureDetected = isFractureDetected(results.diagnosis)
  const fractureProbability = getProbability(results, "fracture")
  const noFractureProbability = getProbability(results, "no_fracture")
  const probabilityEntries = getProbabilityEntries(results)
  const recommendations = generateRecommendations(results)

  return (
    <div className="min-h-screen bg-muted/40">
      <SiteHeader activeHref="/x-ray" />

      <PageHero
        crumbs={[
          { label: "الرئيسية", href: "/" },
          { label: "تحليل الأشعة", href: "/x-ray" },
          { label: "النتائج" },
        ]}
        badge="فحص الكسور بمساعدة الذكاء الاصطناعي"
        title="نتائج اكتشاف الكسور من الأشعة"
        description="ده تقرير الفحص باستخدام نموذج المرحلة E، اللي بيجمع بين EfficientNetB0 وSwin-T. يُرجى مراجعة النتائج مع دكتور مختص."
      />

      <main className="container mx-auto max-w-6xl px-4 py-10">
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            {/* التشخيص الرئيسي */}
            <Card className="overflow-hidden rounded-2xl border shadow-sm">
              <CardContent className="p-6">
                <div
                  className={`rounded - xl border p - 5 ${
  fractureDetected ? "border-red-200 bg-red-50" : "border-green-200 bg-green-50"
} `}
                >
                  <div className="flex items-start gap-4">
                    <div
                      className={`rounded - full p - 3 ${ fractureDetected ? "bg-red-100" : "bg-green-100" } `}
                    >
                      {fractureDetected ? (
                        <AlertTriangle className="h-8 w-8 text-red-700" />
                      ) : (
                        <CheckCircle2 className="h-8 w-8 text-green-700" />
                      )}
                    </div>

                    <div className="flex-1">
                      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                        التشخيص الرئيسي
                      </p>
                      <h2
                        className={`mt - 1 text - 3xl font - bold ${
  fractureDetected ? "text-red-900" : "text-green-900"
} `}
                      >
                        {results.diagnosis || results.disease || "مفيش تشخيص متاح"}
                      </h2>
                      <p
                        className={`mt - 3 leading - relaxed ${
  fractureDetected ? "text-red-800" : "text-green-800"
} `}
                      >
                        {generateSummary(results)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-6 grid gap-4 md:grid-cols-3">
                  <div className="rounded-xl border bg-white p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">نسبة الثقة</p>
                    <p className="mt-1 text-2xl font-bold text-secondary">{toPercent(results.confidence, 1)}</p>
                  </div>
                  <div className="rounded-xl border bg-white p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                      احتمالية وجود كسر
                    </p>
                    <p className="mt-1 text-2xl font-bold text-red-700">{toPercent(fractureProbability, 1)}</p>
                  </div>
                  <div className="rounded-xl border bg-white p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                      احتمالية عدم وجود كسر
                    </p>
                    <p className="mt-1 text-2xl font-bold text-green-700">{toPercent(noFractureProbability, 1)}</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* التقييم السريري */}
            <Card className="rounded-2xl border shadow-sm">
              <CardContent className="p-6">
                <CardTitleRow
                  icon={<ShieldCheck className="h-5 w-5 text-primary" />}
                  title="التقييم السريري"
                />

                <div className="space-y-4">
                  {results.clinical_tier && (
                    <InfoBlock label="المستوى السريري" tone="info">
                      {results.clinical_tier}
                    </InfoBlock>
                  )}

                  {results.clinical_action && (
                    <InfoBlock label="الإجراء السريري المقترح">
                      {results.clinical_action}
                    </InfoBlock>
                  )}

                  {typeof results.needs_radiologist_review === "boolean" && (
                    <InfoBlock
                      label="مراجعة أخصائي الأشعة"
                      tone={results.needs_radiologist_review ? "warn" : "ok"}
                    >
                      {results.needs_radiologist_review
                        ? "مطلوبة / يُنصح بيها"
                        : "مش مطلوبة حسب نتيجة الذكاء الاصطناعي، مع أهمية الالتزام بالتقييم الطبي"}
                    </InfoBlock>
                  )}

                  {results.severity && <InfoBlock label="درجة الخطورة">{results.severity}</InfoBlock>}
                </div>
              </CardContent>
            </Card>

            {/* التوصيات */}
            <Card className="rounded-2xl border shadow-sm">
              <CardContent className="p-6">
                <CardTitleRow
                  icon={<Stethoscope className="h-5 w-5 text-primary" />}
                  title="التوصيات"
                />

                <ul className="space-y-3">
                  {recommendations.map((recommendation, index) => (
                    <li key={index} className="flex items-start gap-3">
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                      <span className="leading-relaxed text-gray-700">{recommendation}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>

            {results.notes && (
              <Card className="rounded-2xl border shadow-sm">
                <CardContent className="p-6">
                  <div className="flex items-start gap-3">
                    <Info className="mt-0.5 h-5 w-5 shrink-0 text-blue-700" />
                    <div>
                      <h3 className="mb-2 text-lg font-bold text-secondary">ملاحظة مهمة</h3>
                      <p className="leading-relaxed text-gray-700">{results.notes}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>

          <aside className="space-y-6">
            {/* صورة الأشعة المرفوعة */}
            <Card className="rounded-2xl border shadow-sm">
              <CardContent className="p-6">
                <CardTitleRow
                  icon={<Bone className="h-5 w-5 text-primary" />}
                  title="صورة الأشعة المرفوعة"
                />

                <div className="aspect-square overflow-hidden rounded-xl border bg-gray-100">
                  {results.uploadedImage ? (
                    <img
                      src={results.uploadedImage}
                      alt="صورة الأشعة المرفوعة"
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center p-4 text-center text-sm text-gray-400">
                      معاينة الصورة المرفوعة مش محفوظة في التقرير ده.
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* توزيع الاحتمالات */}
            <Card className="rounded-2xl border shadow-sm">
              <CardContent className="p-6">
                <CardTitleRow
                  icon={<BarChart3 className="h-5 w-5 text-primary" />}
                  title="توزيع الاحتمالات"
                />

                <div className="space-y-4">
                  {probabilityEntries.length > 0 ? (
                    probabilityEntries.map(([label, value]) => (
                      <div key={label}>
                        <div className="mb-1 flex justify-between text-sm">
                          <span className="font-medium text-gray-700">{label}</span>
                          <span className="font-semibold">{toPercent(value, 1)}</span>
                        </div>

                        <div className="h-2 overflow-hidden rounded-full bg-gray-200">
                          <div
                            className={`h - full ${
  label.toLowerCase().includes("fracture") && !label.toLowerCase().includes("no")
    ? "bg-red-500"
    : "bg-green-500"
} `}
                            style={{ width: toPercent(value, 1) }}
                          />
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-gray-500">تفاصيل الاحتمالات مش متاحة.</p>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* معلومات النموذج */}
            <Card className="rounded-2xl border shadow-sm">
              <CardContent className="p-6">
                <CardTitleRow
                  icon={<Brain className="h-5 w-5 text-primary" />}
                  title="معلومات النموذج"
                />

                <div className="space-y-3 text-sm text-gray-700">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">إصدار النموذج</p>
                    <p className="font-semibold text-gray-900">
                      {results.stage || "المرحلة E — النموذج المدمج EfficientNetB0 + Swin-T"}
                    </p>
                  </div>

                  <div className="border-t pt-3">
                    <p className="mb-2 font-semibold text-gray-900">
                      أداء الاختبار الداخلي على بيانات النموذج ما اتدرّبش عليها
                    </p>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-lg bg-muted/50 p-2.5">
                        <p className="text-xs text-gray-500">الدقة</p>
                        <p className="font-bold">99.01%</p>
                      </div>
                      <div className="rounded-lg bg-muted/50 p-2.5">
                        <p className="text-xs text-gray-500">المساحة تحت المنحنى (AUC)</p>
                        <p className="font-bold">0.9968</p>
                      </div>
                      <div className="rounded-lg bg-muted/50 p-2.5">
                        <p className="text-xs text-gray-500">عدد الكسور اللي النموذج ما اكتشفهاش</p>
                        <p className="font-bold">4</p>
                      </div>
                      <div className="rounded-lg bg-muted/50 p-2.5">
                        <p className="text-xs text-gray-500">حجم مجموعة الاختبار</p>
                        <p className="font-bold">506</p>
                      </div>
                    </div>

                    <p className="mt-2 text-xs text-gray-500">
                      النتائج دي خاصة بمجموعة الاختبار الداخلية بس، ولسه محتاجين نتحقق من أداء النموذج على بيانات خارجية.
                    </p>
                  </div>

                  {results.ensemble && (
                    <div className="border-t pt-3">
                      <p className="mb-2 font-semibold text-gray-900">تفاصيل النموذج المدمج</p>
                      <div className="space-y-1">
                        <p>
                          <strong>وزن EfficientNet:</strong> {toFixedSafe(results.ensemble.efficientnet_weight)}
                        </p>
                        <p>
                          <strong>وزن Swin-T:</strong> {toFixedSafe(results.ensemble.swin_weight)}
                        </p>
                        <p>
                          <strong>معامل درجة الحرارة (T):</strong> {toFixedSafe(results.ensemble.temperature_T)}
                        </p>
                        <p>
                          <strong>عتبة اتخاذ القرار:</strong> {toFixedSafe(results.ensemble.decision_threshold)}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </aside>
        </div>

        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Button onClick={() => router.push("/x-ray")} className="bg-primary text-white hover:bg-primary/90">
            تحليل صورة أشعة تانية
          </Button>

          <Button
            variant="outline"
            onClick={() => router.push("/dashboard")}
            className="border-secondary text-secondary hover:bg-secondary hover:text-white"
          >
            الانتقال للوحة التحكم
          </Button>
        </div>

        <p className="mx-auto mt-10 max-w-3xl text-center text-xs leading-5 text-gray-500">
          <strong className="font-semibold text-gray-600">إخلاء المسؤولية الطبية:</strong>{" "}
          الأداة دي مخصصة لتقديم معلومات عامة بس، ومش بديل عن استشارة دكتور متخصص أو تقرير أخصائي الأشعة أو التشخيص السريري. لازم دايمًا ترجع لمتخصص مؤهل في الرعاية الصحية علشان تحصل على التشخيص والعلاج المناسبين.
        </p>
      </main>
    </div>
  )
}

