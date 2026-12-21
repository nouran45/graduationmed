"use client"

import { useState } from "react"
import type { ReactNode } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { AlertTriangle, CheckCircle2, ClipboardList, Heart, Lock } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { SiteHeader } from "@/components/site-header"
import { PageHero } from "@/components/page-hero"
import {
  predictHeartDisease,
  HeartPredictionInput,
  HeartPredictionResult,
} from "@/components/heart-disease-predictor"

const inputClass =
  "w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-secondary shadow-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"

const BEFORE_YOU_BEGIN = [
  "جهّز أحدث نتائج قياس ضغط الدم والكوليسترول قبل ما تبدأ.",
  "استخدم أعلى معدل لضربات القلب من اختبار المجهود أو اختبار التمارين الأخير، لو متاح.",
  "أدخل القيم زي ما هي مكتوبة بالضبط في التقرير الطبي.",
  "كل الحقول اللي جنبها علامة * لازم تتملأ.",
]

function Field({
  id,
  label,
  children,
}: {
  id: string
  label: string
  children: ReactNode
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-secondary">
        {label} *
      </label>
      {children}
    </div>
  )
}

function FormSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="space-y-4">
      <legend className="mb-1 w-full border-b pb-2 text-xs font-semibold uppercase tracking-wider text-gray-500">
        {title}
      </legend>
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">{children}</div>
    </fieldset>
  )
}

export default function HeartAssessment() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [results, setResults] = useState<HeartPredictionResult | null>(null)

  // Default form state: 11 features, no ca, no thal
  const [formData, setFormData] = useState<HeartPredictionInput>({
    age: 50,
    trestbps: 120,
    chol: 200,
    thalach: 150,
    oldpeak: 1.0,
    fbs: 0,
    sex: 0,
    cp: 0,
    restecg: 0,
    exang: 0,
    slope: 1,
  })

  const handleInputChange = (field: keyof HeartPredictionInput, value: number) => {
    setFormData((prev) => ({ ...prev, [field]: value }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError("")
    try {
      const result = await predictHeartDisease(formData)
      setResults(result)
      sessionStorage.setItem("heartResults", JSON.stringify(result))
    } catch (err) {
      setError(err instanceof Error ? err.message : "فشل تحليل البيانات")
    } finally {
      setLoading(false)
    }
  }

  const handleViewResults = () => {
    router.push("/heart-assessment/heart-results")
  }

  // ── Results summary screen ─────────────────────────────────────────
  if (results) {
    const highRisk = results.prediction === 1

    return (
      <div className="min-h-screen bg-muted/40">
        <SiteHeader />
        <PageHero
          crumbs={[
            { label: "الرئيسية", href: "/" },
            { label: "التقييمات المعملية", href: "/lab-assessments" },
            { label: "تقييم صحة القلب", href: "/heart-assessment" },
            { label: "ملخص النتائج" },
          ]}
          badge="اكتمل التقييم"
          title="ملخص تقييم مخاطر الإصابة بأمراض القلب"
          description="ده ملخص سريع لنتيجة التقييم. افتح التقرير التفصيلي علشان تشوف الاحتمالات والتوصيات المناسبة لحالتك."
        />

        <main className="container mx-auto max-w-3xl px-4 py-10">
          <Card className="overflow-hidden rounded-2xl border shadow-sm">
            <CardContent className="p-8 text-center">
              <div
                className={`mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full ${highRisk ? "bg-red-100" : "bg-green-100"
                  }`}
              >
                {highRisk ? (
                  <AlertTriangle className="h-8 w-8 text-red-600" />
                ) : (
                  <CheckCircle2 className="h-8 w-8 text-green-600" />
                )}
              </div>

              <h2 className={`text-2xl font-bold ${highRisk ? "text-red-600" : "text-green-600"}`}>
                {highRisk ? "احتمالية مرتفعة للإصابة بمرض في القلب" : "احتمالية منخفضة للإصابة بمرض في القلب"}
              </h2>

              <div className="my-5 text-5xl font-bold tracking-tight text-secondary">
                {(results.probability_disease * 100).toFixed(1)}%
              </div>
              <p className="text-sm text-gray-600">احتمالية الإصابة بمرض في القلب</p>
              <p className="mt-2 text-sm text-gray-500">
                مستوى الخطورة: <strong className="text-secondary">{results.risk_level}</strong>
              </p>

              <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
                <Button onClick={handleViewResults} className="bg-primary text-white hover:bg-primary/90">
                  عرض النتائج بالتفصيل
                </Button>
                <Button variant="outline" onClick={() => setResults(null)}>
                  إجراء تقييم جديد
                </Button>
                <Button asChild variant="outline">
                  <Link href="/services">الرجوع للخدمات</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </main>
      </div>
    )
  }

  // ── Form screen ────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-muted/40">
      <SiteHeader />

      <PageHero
        crumbs={[
          { label: "الرئيسية", href: "/" },
          { label: "التقييمات المعملية", href: "/lab-assessments" },
          { label: "تقييم صحة القلب" },
        ]}
        badge="فحص مخاطر أمراض القلب"
        title="تقييم احتمالية الإصابة بأمراض القلب"
        description="قيّم احتمالية الإصابة بأمراض القلب من خلال تحليل مؤشرات صحة القلب والأوعية الدموية باستخدام تقنيات التعلم الآلي. أدخل قياساتك علشان تحصل على تحليل شامل لمستوى الخطورة."
        highlights={[
          "تحليل 11 مؤشر طبي",
          "عرض نسبة الاحتمالية ومستوى الخطورة مع كل نتيجة",
          "توصيات تقدر تناقشها مع دكتورك",
        ]}
      />

      <main className="container mx-auto max-w-6xl px-4 py-10">
        <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
          <Card className="overflow-hidden rounded-2xl border shadow-sm">
            <CardHeader className="border-b bg-muted/30">
              <CardTitle className="text-lg text-secondary">المؤشرات الصحية</CardTitle>
              <CardDescription>كمّل كل البيانات المطلوبة علشان تحصل على نتيجة التقييم.</CardDescription>
            </CardHeader>
            <CardContent className="p-6">
              <form onSubmit={handleSubmit} className="space-y-8">
                {error && (
                  <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                    {error}
                  </div>
                )}

                <FormSection title="البيانات الشخصية">
                  <Field id="age" label="العمر (بالسنوات)">
                    <input
                      id="age"
                      type="number"
                      min="1"
                      max="120"
                      value={formData.age}
                      onChange={(e) => handleInputChange("age", parseInt(e.target.value) || 0)}
                      className={inputClass}
                      required
                    />
                  </Field>

                  <Field id="sex" label="النوع">
                    <select
                      id="sex"
                      value={formData.sex}
                      onChange={(e) => handleInputChange("sex", parseInt(e.target.value) as 0 | 1)}
                      className={inputClass}
                      required
                    >
                      <option value={0}>أنثى</option>
                      <option value={1}>ذكر</option>
                    </select>
                  </Field>
                </FormSection>

                <FormSection title="العلامات الحيوية وتحاليل الدم">
                  <Field id="trestbps" label="ضغط الدم أثناء الراحة (mmHg)">
                    <input
                      id="trestbps"
                      type="number"
                      min="60"
                      max="250"
                      value={formData.trestbps}
                      onChange={(e) => handleInputChange("trestbps", parseInt(e.target.value) || 0)}
                      className={inputClass}
                      required
                    />
                  </Field>

                  <Field id="chol" label="الكوليسترول (mg/dL)">
                    <input
                      id="chol"
                      type="number"
                      min="50"
                      max="700"
                      value={formData.chol}
                      onChange={(e) => handleInputChange("chol", parseInt(e.target.value) || 0)}
                      className={inputClass}
                      required
                    />
                  </Field>

                  <Field id="fbs" label="هل سكر الدم أثناء الصيام أعلى من 120 mg/dL؟">
                    <select
                      id="fbs"
                      value={formData.fbs}
                      onChange={(e) => handleInputChange("fbs", parseInt(e.target.value) as 0 | 1)}
                      className={inputClass}
                      required
                    >
                      <option value={0}>لا</option>
                      <option value={1}>نعم</option>
                    </select>
                  </Field>

                  <Field id="thalach" label="أعلى معدل لضربات القلب تم تسجيله (نبضة/دقيقة)">
                    <input
                      id="thalach"
                      type="number"
                      min="50"
                      max="250"
                      value={formData.thalach}
                      onChange={(e) => handleInputChange("thalach", parseInt(e.target.value) || 0)}
                      className={inputClass}
                      required
                    />
                  </Field>
                </FormSection>

                <FormSection title="الأعراض وفحوصات القلب">
                  <Field id="cp" label="نوع ألم الصدر">
                    <select
                      id="cp"
                      value={formData.cp}
                      onChange={(e) => handleInputChange("cp", parseInt(e.target.value))}
                      className={inputClass}
                      required
                    >
                      <option value={0}>ذبحة صدرية نموذجية</option>
                      <option value={1}>ذبحة صدرية غير نمطية</option>
                      <option value={2}>ألم غير ناتج عن الذبحة الصدرية</option>
                      <option value={3}>من غير أعراض</option>
                    </select>
                  </Field>

                  <Field id="exang" label="هل بيحصل ألم بالصدر مع المجهود البدني؟">
                    <select
                      id="exang"
                      value={formData.exang}
                      onChange={(e) => handleInputChange("exang", parseInt(e.target.value) as 0 | 1)}
                      className={inputClass}
                      required
                    >
                      <option value={0}>لا</option>
                      <option value={1}>نعم</option>
                    </select>
                  </Field>

                  <Field id="restecg" label="نتائج رسم القلب أثناء الراحة (ECG)">
                    <select
                      id="restecg"
                      value={formData.restecg}
                      onChange={(e) => handleInputChange("restecg", parseInt(e.target.value))}
                      className={inputClass}
                      required
                    >
                      <option value={0}>طبيعي</option>
                      <option value={1}>اضطراب في موجة ST-T</option>
                      <option value={2}>تضخم البطين الأيسر</option>
                    </select>
                  </Field>

                  <Field id="oldpeak" label="مقدار انخفاض مقطع ST (Oldpeak)">
                    <input
                      id="oldpeak"
                      type="number"
                      step="0.1"
                      min="0.0"
                      max="10.0"
                      value={formData.oldpeak}
                      onChange={(e) => handleInputChange("oldpeak", parseFloat(e.target.value) || 0)}
                      className={inputClass}
                      required
                    />
                  </Field>

                  <Field id="slope" label="اتجاه ميل مقطع ST">
                    <select
                      id="slope"
                      value={formData.slope}
                      onChange={(e) => handleInputChange("slope", parseInt(e.target.value))}
                      className={inputClass}
                      required
                    >
                      <option value={0}>صاعد</option>
                      <option value={1}>مستوي</option>
                      <option value={2}>هابط</option>
                    </select>
                  </Field>
                </FormSection>

                <div className="flex flex-col gap-3 border-t pt-6 sm:flex-row sm:justify-end">
                  <Button asChild variant="outline">
                    <Link href="/services">الرجوع للخدمات</Link>
                  </Button>
                  <Button
                    type="submit"
                    disabled={loading}
                    className="bg-primary px-8 text-white hover:bg-primary/90"
                  >
                    {loading ? (
                      <>
                        <div className="mr-2 h-4 w-4 animate-spin rounded-full border-b-2 border-white" />
                        جاري تحليل البيانات...
                      </>
                    ) : (
                      "تقييم احتمالية الإصابة بأمراض القلب"
                    )}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <aside className="space-y-6">
            <Card className="rounded-2xl border shadow-sm">
              <CardContent className="p-6">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10">
                    <ClipboardList className="h-5 w-5 text-primary" />
                  </div>
                  <h2 className="font-semibold text-secondary">قبل ما تبدأ</h2>
                </div>
                <ul className="mt-4 space-y-2.5">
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
                  <h2 className="font-semibold text-secondary">خصوصية بياناتك</h2>
                </div>
                <p className="mt-3 text-sm leading-6 text-gray-600">
                  بياناتك الصحية بتتنقل بشكل آمن، ومش بيتم مشاركتها بشكل علني.
                </p>
              </CardContent>
            </Card>

            <div role="note" className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
              <div className="flex gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                <div>
                  <p className="text-sm font-semibold text-amber-900">إمتى لازم تطلب رعاية طبية عاجلة؟</p>
                  <p className="mt-1 text-sm leading-5 text-amber-800">
                    ألم الصدر، أو الإحساس بضغط في الصدر، أو ضيق التنفس، أو الإغماء، أو امتداد الألم للذراع أو الفك، ممكن تكون علامات على حالة طارئة بالقلب. اتصل بالطوارئ فورًا، ومتستخدمش الأداة دي بدل طلب المساعدة الطبية.
                  </p>
                </div>
              </div>
            </div>
          </aside>
        </div>

        <p className="mx-auto mt-10 max-w-3xl text-center text-xs leading-5 text-gray-500">
          <strong className="font-semibold text-gray-600">إخلاء المسؤولية الطبية:</strong>{" "}
          الأداة دي مخصصة لتقديم معلومات عامة فقط، ومش بديل عن استشارة الطبيب المختص. لازم ترجع لمتخصص في الرعاية الصحية علشان تحصل على التشخيص والعلاج المناسب لأي حالة متعلقة بالقلب.
        </p>
      </main>
    </div>
  )
}