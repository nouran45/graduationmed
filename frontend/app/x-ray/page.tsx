
"use client"

import { useState } from "react"
import type { ReactNode } from "react"
import { useRouter } from "next/navigation"
import { AlertTriangle, Bone, Check, CheckCircle2, ChevronLeft, ChevronRight, Lock, Scan, Sun } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { SiteHeader } from "@/components/site-header"
import { PageHero } from "@/components/page-hero"
import { XRayPredictor } from "@/components/x-ray-predictor"

const inputClass =
  "w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-secondary shadow-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"

const STEPS = ["رفع صورة الأشعة", "المعلومات الطبية"]

const IMAGE_TIPS = [
  "استخدم صورة واضحة وعالية الجودة للمنطقة المصابة",
  "اتأكد إن المنطقة المطلوب فحصها ظاهرة بالكامل في الصورة",
  "تجنب تصوير الأشعة من شاشة قدر الإمكان، واستخدم ملف الصورة الأصلي",
  "احذف أي بيانات شخصية أو معلومات تعريفية من الصورة قبل رفعها",
]

function SelectField({
  id,
  label,
  placeholder,
  options,
}: {
  id: string
  label: string
  placeholder: string
  options: { value: string; label: string }[]
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-secondary">
        {label}
      </label>
      <select id={id} className={inputClass} defaultValue="">
        <option value="">{placeholder}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  )
}

function SideCard({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <Card className="rounded-2xl border shadow-sm">
      <CardContent className="p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10">{icon}</div>
          <h2 className="font-semibold text-secondary">{title}</h2>
        </div>
        <div className="mt-4">{children}</div>
      </CardContent>
    </Card>
  )
}

export default function XRayPrediction() {
  const router = useRouter()
  const [step, setStep] = useState(1)
  const [image, setImage] = useState<string | null>(null)
  const [prediction, setPrediction] = useState<any>(null)

  const progress = step * 50

  const handleNext = () => {
    if (step < 2) {
      setStep(step + 1)
    } else if (prediction) {
      sessionStorage.setItem(
        "xrayResults",
        JSON.stringify({
          ...prediction,
          uploadedImage: image,
        })
      )
      router.push("/x-ray/results")
    }
  }

  const handleBack = () => {
    if (step > 1) {
      setStep(step - 1)
    }
  }

  const handlePredictionComplete = (result: any) => {
    setPrediction(result)
  }

  const handleImageUpload = (file: File, previewUrl: string) => {
    setImage(previewUrl)
  }

  return (
    <div className="min-h-screen bg-muted/40">
      <SiteHeader activeHref="/x-ray" />

      <PageHero
        crumbs={[{ label: "الرئيسية", href: "/" }, { label: "تحليل الأشعة" }]}
        badge="فحص الكسور بمساعدة الذكاء الاصطناعي"
        title="اكتشاف الكسور من صور الأشعة"
        description="ارفع صورة الأشعة لتحليلها واكتشاف الكسور باستخدام الذكاء الاصطناعي، وبعد كده أضف المعلومات الطبية للمساعدة في تحسين دقة التقييم."
        highlights={[
          "اكتشاف خطوط الكسور باستخدام الذكاء الاصطناعي",
          "دعم فحص مناطق مختلفة من العظام",
          "تحليل سريع مع تقارير تفصيلية",
        ]}
      />

      <main className="container mx-auto max-w-6xl px-4 py-10">
        <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
          <div>
            {/* مؤشر الخطوات */}
            <div className="mb-6 rounded-2xl border bg-white p-5 shadow-sm">
              <div className="mb-3 flex items-center justify-between text-sm">
                <span className="font-semibold text-secondary">الخطوة {step} من 2</span>
                <span className="text-gray-500">اكتمل {progress}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-gray-100">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-300"
                  style={{ width: `${ progress }% ` }}
                />
              </div>
              <ol className="mt-4 flex gap-6">
                {STEPS.map((label, index) => {
                  const number = index + 1
                  const done = step > number
                  const current = step === number
                  return (
                    <li key={label} className="flex items-center gap-2.5">
                      <span
                        className={`flex h - 7 w - 7 items - center justify - center rounded - full text - xs font - bold ${
  done || current ? "bg-primary text-white" : "bg-gray-100 text-gray-500"
} `}
                      >
                        {done ? <Check className="h-4 w-4" /> : number}
                      </span>
                      <span
                        className={`text - sm ${ current ? "font-semibold text-secondary" : "text-gray-500" } `}
                      >
                        {label}
                      </span>
                    </li>
                  )
                })}
              </ol>
            </div>

            <Card className="overflow-hidden rounded-2xl border shadow-sm">
              <CardContent className="p-6">
                <div className="mb-6 flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10">
                    <Scan className="h-6 w-6 text-primary" />
                  </div>
                  <div>
                    <h2 className="text-lg font-semibold text-secondary">
                      {step === 1 && "رفع صورة الأشعة"}
                      {step === 2 && "المعلومات الطبية"}
                    </h2>
                    <p className="mt-1 text-sm text-gray-500">
                      {step === 1 && "ارفع صورة الأشعة علشان نحللها ونكتشف أي كسور محتملة باستخدام الذكاء الاصطناعي."}
                      {step === 2 && "أضف بعض المعلومات الطبية علشان نقدر نقدم تقييم أكثر دقة."}
                    </p>
                  </div>
                </div>

                {step === 1 && (
                  <div className="space-y-6">
                    <XRayPredictor
                      onPredictionComplete={handlePredictionComplete}
                      onImageUpload={handleImageUpload}
                      compact={true}
                    />

                    {prediction && (
                      <div className="flex items-center justify-center gap-2 rounded-xl border border-green-200 bg-green-50 p-4 text-sm font-medium text-green-700">
                        <CheckCircle2 className="h-5 w-5" />
                        تم التحليل بنجاح. تقدر دلوقتي تنتقل للخطوة التالية.
                      </div>
                    )}
                  </div>
                )}

                {step === 2 && (
                  <div className="space-y-6">
                    <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                      <SelectField
                        id="injury-location"
                        label="مكان الإصابة"
                        placeholder="اختار مكان الإصابة"
                        options={[
                          { value: "wrist", label: "الرسغ" },
                          { value: "ankle", label: "الكاحل" },
                          { value: "rib", label: "الأضلاع" },
                          { value: "arm", label: "الذراع" },
                          { value: "leg", label: "الساق" },
                          { value: "other", label: "مكان آخر" },
                        ]}
                      />
                      <SelectField
                        id="pain-level"
                        label="شدة الألم"
                        placeholder="اختار مستوى الألم"
                        options={[
                          { value: "mild", label: "خفيف" },
                          { value: "moderate", label: "متوسط" },
                          { value: "severe", label: "شديد" },
                        ]}
                      />
                      <SelectField
                        id="swelling"
                        label="هل يوجد تورم؟"
                        placeholder="اختار الإجابة"
                        options={[
                          { value: "yes", label: "نعم" },
                          { value: "no", label: "لا" },
                        ]}
                      />
                      <SelectField
                        id="mechanism"
                        label="سبب الإصابة"
                        placeholder="اختار سبب الإصابة"
                        options={[
                          { value: "fall", label: "السقوط" },
                          { value: "sports", label: "إصابة أثناء ممارسة الرياضة" },
                          { value: "accident", label: "حادث" },
                          { value: "unknown", label: "غير معروف" },
                        ]}
                      />
                    </div>

                    <div>
                      <label htmlFor="symptoms" className="mb-1.5 block text-sm font-medium text-secondary">
                        أعراض إضافية
                      </label>
                      <textarea
                        id="symptoms"
                        className={`${ inputClass } min - h - [110px]`}
                        placeholder="اكتب أي أعراض إضافية، زي الكدمات أو صعوبة الحركة..."
                      />
                    </div>
                  </div>
                )}

                <div className="mt-8 flex justify-between border-t pt-6">
                  <Button
                    variant="outline"
                    onClick={handleBack}
                    disabled={step === 1}
                    className="border-secondary text-secondary hover:bg-secondary hover:text-white"
                  >
                    <ChevronLeft className="mr-2 h-4 w-4" /> رجوع
                  </Button>
                  <Button
                    onClick={handleNext}
                    className="bg-primary text-white hover:bg-primary/90"
                    disabled={step === 1 && (!image || !prediction)}
                  >
                    {step === 2 ? "عرض النتائج" : "متابعة"} <ChevronRight className="ml-2 h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>

          <aside className="space-y-6">
            <SideCard icon={<Sun className="h-5 w-5 text-primary" />} title="نصائح للحصول على أفضل النتائج">
              <ul className="space-y-2.5">
                {IMAGE_TIPS.map((tip) => (
                  <li key={tip} className="flex gap-2.5 text-sm leading-5 text-gray-600">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    {tip}
                  </li>
                ))}
              </ul>
            </SideCard>

            <SideCard icon={<Bone className="h-5 w-5 text-primary" />} title="عن الأداة">
              <div className="space-y-3 text-sm leading-6 text-gray-600">
                <p>
                  أداة تحليل الأشعة دي بتستخدم تقنيات متقدمة في الرؤية الحاسوبية والذكاء الاصطناعي
                  لاكتشاف الكسور المحتملة في صور العظام. النظام بيحلل صور الأشعة علشان يحدد خطوط
                  الكسور، وتحرك العظام من مكانها، وأي علامات تانية ممكن تشير لإصابات العظام.
                </p>
                <p>
                  من خلال الجمع بين تحليل الصور والمعلومات الطبية، النظام بيساعد في اكتشاف الكسور
                  وتقديم تقييم مبدئي لإصابات العظام، وده بيساعد المتخصصين في الرعاية الصحية أثناء
                  تقييم الحالة.
                </p>
              </div>
              {image && (
                <div className="mt-4 aspect-video overflow-hidden rounded-xl border bg-muted">
                  <img src={image} alt="معاينة صورة الأشعة المرفوعة" className="h-full w-full object-cover" />
                </div>
              )}
            </SideCard>

            <SideCard icon={<Lock className="h-5 w-5 text-primary" />} title="خصوصية بياناتك">
              <p className="text-sm leading-6 text-gray-600">
                صور الأشعة بتتنقل بشكل آمن، ومش بيتم نشرها أو مشاركتها بشكل علني.
              </p>
            </SideCard>

            <div role="note" className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
              <div className="flex gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                <div>
                  <p className="text-sm font-semibold text-amber-900">إمتى لازم تطلب رعاية طبية عاجلة؟</p>
                  <p className="mt-1 text-sm leading-5 text-amber-800">
                    لو عندك ألم شديد، أو تشوه واضح، أو جرح مفتوح، أو تنميل، أو ضعف في الدورة
                    الدموية، لازم تطلب رعاية طبية فورًا. متستناش نتيجة تحليل الذكاء الاصطناعي.
                  </p>
                </div>
              </div>
            </div>
          </aside>
        </div>

        <p className="mx-auto mt-10 max-w-3xl text-center text-xs leading-5 text-gray-500">
          <strong className="font-semibold text-gray-600">تنويه طبي:</strong> الأداة دي مخصصة لتقديم
          معلومات أولية فقط، ومش بديل عن استشارة الطبيب أو التشخيص الطبي المتخصص.
          لازم تستشير متخصص في الرعاية الصحية علشان تحصل على التشخيص والعلاج المناسب لحالتك.
        </p>
      </main>
    </div>
  )
}

