
"use client"

import { useState } from "react"
import type { ReactNode } from "react"
import { useRouter } from "next/navigation"
import { AlertTriangle, CheckCircle2, ClipboardList, Droplets, Lock } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { SiteHeader } from "@/components/site-header"
import { PageHero } from "@/components/page-hero"

const inputClass =
  "w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-secondary shadow-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"

const BEFORE_YOU_BEGIN = [
  "جهّز أحدث تقرير صورة دم كاملة (CBC) عندك",
  "استخدم نتائج تحليل حديث، ويفضل يكون معمول خلال الشهور القليلة اللي فاتت",
  "اكتب القيم زي ما هي بالظبط موجودة في التقرير",
  "اتأكد إن وحدات القياس في تقريرك مطابقة للوحدات الموضحة في كل خانة",
]

const REFERENCE_RANGES = [
  { label: "الهيموجلوبين (Hemoglobin)", range: "الرجال 130–170 g/L · النساء 120–150 g/L" },
  { label: "MCH", range: "27–31 pg" },
  { label: "MCHC", range: "32–36 g/dL" },
  { label: "MCV", range: "80–100 fL" },
]

function Field({
  id,
  label,
  hint,
  children,
}: {
  id: string
  label: string
  hint: string
  children: ReactNode
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-secondary">
        {label}
      </label>
      {children}
      <p className="mt-1.5 text-xs leading-5 text-gray-500">{hint}</p>
    </div>
  )
}

export default function AnemiaPrediction() {
  const router = useRouter()
  const [formData, setFormData] = useState({
    gender: "",
    hemoglobin: "",
    mch: "",
    mchc: "",
    mcv: "",
  })

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    try {
      // تحويل بيانات النموذج إلى أرقام
      const apiData = {
        gender: formData.gender,
        hemoglobin: Number(formData.hemoglobin),
        mch: Number(formData.mch),
        mchc: Number(formData.mchc),
        mcv: Number(formData.mcv),
      }

      const response = await fetch(
        `${ process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000" }/predict-anemia`,
{
  method: "POST",
    headers: {
    "Content-Type": "application/json",
      Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          },
  body: JSON.stringify(apiData),
        }
      )

if (!response.ok) {
  throw new Error(`API error: ${response.status}`)
}

const result = await response.json()

sessionStorage.setItem("anemiaResults", JSON.stringify(result))
router.push("/anemia-prediction/results")
    } catch (caught) {
  console.error("Submission error:", caught)
  setError("مش قادرين نحلل نتائجك حاليًا. راجع القيم اللي أدخلتها وحاول تاني.")
} finally {
  setLoading(false)
}
  }

const handleInputChange = (field: string, value: string) => {
  setFormData((prev) => ({
    ...prev,
    [field]: value,
  }))
}

const isFormValid = () => {
  return formData.gender && formData.hemoglobin && formData.mch && formData.mchc && formData.mcv
}

return (
  <div className="min-h-screen bg-muted/40">
    <SiteHeader activeHref="/lab-assessments" />

    <PageHero
      crumbs={[
        { label: "الرئيسية", href: "/" },
        { label: "التقييمات المعملية", href: "/lab-assessments" },
        { label: "تقييم احتمالية الإصابة بالأنيميا" },
      ]}
      badge="فحص مبدئي اعتمادًا على التحاليل"
      title="تقييم احتمالية الإصابة بالأنيميا"
      description="أدخل نتائج صورة الدم الكاملة (CBC) علشان نقيّم احتمالية إصابتك بالأنيميا ونحدد الأنماط اللي ممكن تساعد في معرفة نوعها."
      highlights={[
        "بيعتمد على الهيموجلوبين وMCH وMCHC وMCV",
        "نطاقات مرجعية مختلفة حسب النوع",
        "شرح واضح لدلالات النتائج المحتملة",
      ]}
    />

    <main className="container mx-auto max-w-6xl px-4 py-10">
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-6">
          <Card className="overflow-hidden rounded-2xl border shadow-sm">
            <CardHeader className="border-b bg-muted/30">
              <CardTitle className="flex items-center gap-2 text-lg text-secondary">
                <Droplets className="h-5 w-5 text-primary" />
                بيانات تحليل الدم
              </CardTitle>
              <CardDescription>
                أدخل نتائج صورة الدم الكاملة (CBC) في الخانات التالية. خليك عارف إن النطاقات المرجعية
                ممكن تختلف من معمل للتاني.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-6">
              <form onSubmit={handleSubmit} className="space-y-6">
                {error && (
                  <div
                    role="alert"
                    className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
                  >
                    {error}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                  <Field
                    id="gender"
                    label="النوع"
                    hint="بنستخدم نطاقات مرجعية مختلفة حسب النوع علشان يكون التقييم أدق."
                  >
                    <select
                      id="gender"
                      className={inputClass}
                      value={formData.gender}
                      onChange={(e) => handleInputChange("gender", e.target.value)}
                      required
                    >
                      <option value="">اختار النوع</option>
                      <option value="male">ذكر</option>
                      <option value="female">أنثى</option>
                    </select>
                  </Field>

                  <Field
                    id="hemoglobin"
                    label="الهيموجلوبين (g/L)"
                    hint="المعدل الطبيعي: الرجال 130–170 g/L، والنساء 120–150 g/L."
                  >
                    <input
                      id="hemoglobin"
                      type="number"
                      className={inputClass}
                      placeholder="مثال: 135"
                      value={formData.hemoglobin}
                      onChange={(e) => handleInputChange("hemoglobin", e.target.value)}
                      required
                    />
                  </Field>

                  <Field
                    id="mch"
                    label="MCH – متوسط كمية الهيموجلوبين في كرية الدم الحمراء (pg)"
                    hint="المعدل الطبيعي: 27–31 pg. بيوضح متوسط كمية الهيموجلوبين الموجودة في كل كرية دم حمراء."
                  >
                    <input
                      id="mch"
                      type="number"
                      step="0.1"
                      className={inputClass}
                      placeholder="مثال: 27.5"
                      value={formData.mch}
                      onChange={(e) => handleInputChange("mch", e.target.value)}
                      required
                    />
                  </Field>

                  <Field
                    id="mchc"
                    label="MCHC – متوسط تركيز الهيموجلوبين في كريات الدم الحمراء (g/dL)"
                    hint="المعدل الطبيعي: 32–36 g/dL. بيوضح تركيز الهيموجلوبين داخل كريات الدم الحمراء."
                  >
                    <input
                      id="mchc"
                      type="number"
                      step="0.1"
                      className={inputClass}
                      placeholder="مثال: 33.5"
                      value={formData.mchc}
                      onChange={(e) => handleInputChange("mchc", e.target.value)}
                      required
                    />
                  </Field>

                  <Field
                    id="mcv"
                    label="MCV – متوسط حجم كريات الدم الحمراء (fL)"
                    hint="المعدل الطبيعي: 80–100 fL. بيوضح متوسط حجم كريات الدم الحمراء."
                  >
                    <input
                      id="mcv"
                      type="number"
                      className={inputClass}
                      placeholder="مثال: 88"
                      value={formData.mcv}
                      onChange={(e) => handleInputChange("mcv", e.target.value)}
                      required
                    />
                  </Field>

                  <div>
                    <p className="mb-1.5 text-sm font-medium text-secondary">دليل مبسط لفهم نتائج التحليل</p>
                    <div className="rounded-lg border bg-muted/40 p-3 text-sm leading-6 text-gray-600">
                      <p>
                        <strong className="text-secondary">انخفاض MCV مع انخفاض MCH:</strong> أنيميا صغيرة
                        الكريات ناقصة الصبغة
                      </p>
                      <p>
                        <strong className="text-secondary">ارتفاع MCV:</strong> أنيميا كبيرة الكريات
                      </p>
                      <p>
                        <strong className="text-secondary">MCV في المعدل الطبيعي:</strong> أنيميا طبيعية
                        حجم الكريات
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end border-t pt-6">
                  <Button
                    type="submit"
                    className="bg-primary px-8 text-white hover:bg-primary/90"
                    disabled={!isFormValid() || loading}
                  >
                    {loading ? (
                      <>
                        <div className="mr-2 h-4 w-4 animate-spin rounded-full border-b-2 border-white" />
                        جاري تحليل النتائج...
                      </>
                    ) : (
                      "تحليل نتائج الدم"
                    )}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card className="rounded-2xl border shadow-sm">
            <CardContent className="p-6">
              <h2 className="font-semibold text-secondary">عن تقييم الأنيميا</h2>
              <div className="mt-3 space-y-3 text-sm leading-6 text-gray-600">
                <p>
                  <strong className="text-secondary">الأنيميا (فقر الدم)</strong> هي حالة طبية بيقل فيها
                  عدد كريات الدم الحمراء أو بتتأثر جودتها، وده بيقلل قدرة الدم على نقل الأكسجين
                  لأجزاء الجسم المختلفة. التقييم ده بيحلل مجموعة من المؤشرات الأساسية في صورة الدم
                  الكاملة (CBC) علشان يقدّر احتمالية الإصابة بالأنيميا ويساعد في تحديد أنواعها المحتملة.
                </p>
                <p>
                  المؤشرات اللي بنحللها بتشمل مستوى الهيموجلوبين (البروتين المسؤول عن نقل الأكسجين)،
                  ومتوسط كمية الهيموجلوبين في كرية الدم الحمراء (MCH)، ومتوسط تركيز الهيموجلوبين داخل
                  كريات الدم الحمراء (MCHC)، ومتوسط حجم كريات الدم الحمراء (MCV).
                </p>
                <p>
                  القيم دي بتساعد في التمييز بين أنواع مختلفة من الأنيميا، زي أنيميا نقص الحديد،
                  وأنيميا نقص فيتامين B12، وأنيميا نقص حمض الفوليك، وأنواع الأنيميا الناتجة عن تكسّر
                  كريات الدم الحمراء.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>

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
              <h2 className="font-semibold text-secondary">النطاقات المرجعية المعتادة</h2>
              <dl className="mt-4 divide-y text-sm">
                {REFERENCE_RANGES.map((item) => (
                  <div key={item.label} className="flex justify-between gap-4 py-2.5">
                    <dt className="font-medium text-secondary">{item.label}</dt>
                    <dd className="text-right text-gray-600">{item.range}</dd>
                  </div>
                ))}
              </dl>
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
                  لو عندك ضيق شديد في التنفس، أو ألم في الصدر، أو إغماء، أو تسارع في ضربات القلب
                  أثناء الراحة، أو براز أسود أو مصحوب بدم، لازم تطلب رعاية طبية فورًا. تواصل مع
                  طبيب أو خدمات الطوارئ بدلًا من استخدام الأداة دي.
                </p>
              </div>
            </div>
          </div>
        </aside>
      </div>

      <p className="mx-auto mt-10 max-w-3xl text-center text-xs leading-5 text-gray-500">
        <strong className="font-semibold text-gray-600">تنويه طبي:</strong> الأداة دي مخصصة للأغراض
        المعلوماتية فقط، ومش بديل عن استشارة الطبيب المختص. احرص دايمًا على استشارة متخصص رعاية
        صحية للحصول على التشخيص والعلاج المناسبين. كمان النطاقات المرجعية ممكن تختلف من معمل للتاني.
      </p>
    </main>
  </div>
)
}
