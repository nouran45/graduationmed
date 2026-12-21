
"use client"

import { useState, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import {
  AlertTriangle,
  Bone,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Lock,
  Scan,
  ShieldCheck,
  Sun,
  Upload,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { SiteHeader } from "@/components/site-header"
import { PageHero } from "@/components/page-hero"
import {
  XRayPredictor,
  type XRayPredictionResult,
} from "@/components/x-ray-predictor"

const inputClass =
  "w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-secondary shadow-sm outline-none transition placeholder:text-gray-400 focus:border-primary focus:ring-4 focus:ring-primary/10"

const STEPS = [
  "رفع صورة الأشعة",
  "المعلومات الطبية",
]

const IMAGE_TIPS = [
  "استخدم صورة واضحة وبجودة عالية علشان تفاصيل العظام تكون ظاهرة.",
  "اتأكد إن المنطقة المصابة ظاهرة بالكامل في الصورة.",
  "يفضّل رفع ملف الأشعة الأصلي بدل تصويره من شاشة الموبايل أو الكمبيوتر.",
  "تجنب الصور المشوشة أو المقطوعة أو اللي فيها انعكاسات قوية.",
  "راجع الصورة قبل رفعها واتأكد إنها تخص منطقة الإصابة المطلوبة.",
]

const INJURY_LOCATIONS = [
  { value: "wrist", label: "الرسغ" },
  { value: "hand", label: "اليد" },
  { value: "arm", label: "الذراع" },
  { value: "elbow", label: "الكوع" },
  { value: "shoulder", label: "الكتف" },
  { value: "rib", label: "الأضلاع" },
  { value: "hip", label: "الحوض" },
  { value: "leg", label: "الساق" },
  { value: "ankle", label: "الكاحل" },
  { value: "foot", label: "القدم" },
  { value: "other", label: "مكان تاني" },
]

const PAIN_LEVELS = [
  { value: "mild", label: "خفيف" },
  { value: "moderate", label: "متوسط" },
  { value: "severe", label: "شديد" },
]

const SWELLING_OPTIONS = [
  { value: "yes", label: "أيوه" },
  { value: "no", label: "لأ" },
  { value: "unknown", label: "مش متأكد" },
]

const INJURY_CAUSES = [
  { value: "fall", label: "وقعة أو سقوط" },
  { value: "sports", label: "إصابة أثناء الرياضة" },
  { value: "accident", label: "حادث" },
  { value: "direct_impact", label: "خبطة مباشرة" },
  { value: "unknown", label: "سبب غير معروف" },
]

interface InjuryInformation {
  location: string
  painLevel: string
  swelling: string
  mechanism: string
  symptoms: string
}

function SideCard({
  icon,
  title,
  children,
}: {
  icon: ReactNode
  title: string
  children: ReactNode
}) {
  return (
    <Card className="rounded-2xl border border-gray-100 shadow-sm">
      <CardContent className="p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            {icon}
          </div>
          <h2 className="font-bold text-secondary">{title}</h2>
        </div>
        <div className="mt-4">{children}</div>
      </CardContent>
    </Card>
  )
}

function SelectField({
  id,
  label,
  placeholder,
  options,
  value,
  onChange,
}: {
  id: string
  label: string
  placeholder: string
  options: { value: string; label: string }[]
  value: string
  onChange: (value: string) => void
}) {
  return (
    <div className="space-y-2">
      <label
        htmlFor={id}
        className="block text-sm font-semibold text-secondary"
      >
        {label}
      </label>

      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={inputClass}
      >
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

export default function XRayPrediction() {
  const router = useRouter()

  const [step, setStep] = useState(1)
  const [image, setImage] = useState<string | null>(null)
  const [prediction, setPrediction] =
    useState<XRayPredictionResult | null>(null)

  const [injuryInfo, setInjuryInfo] = useState<InjuryInformation>({
    location: "",
    painLevel: "",
    swelling: "",
    mechanism: "",
    symptoms: "",
  })

  const [formError, setFormError] = useState("")

  const progress = step * 50

  const updateField = (
    field: keyof InjuryInformation,
    value: string
  ) => {
    setInjuryInfo((current) => ({
      ...current,
      [field]: value,
    }))
  }

  const handleNext = () => {
    setFormError("")

    if (step === 1) {
      if (!image || !prediction) {
        setFormError(
          "ارفع صورة الأشعة وانتظر اكتمال التحليل قبل ما تنتقل للخطوة التالية."
        )
        return
      }

      setStep(2)
      return
    }

    if (!injuryInfo.location || !injuryInfo.painLevel) {
      setFormError(
        "من فضلك حدد مكان الإصابة وشدة الألم علشان تكمل."
      )
      return
    }

    try {
      sessionStorage.setItem(
        "xrayResults",
        JSON.stringify({
          ...prediction,
          uploadedImage: image,
          injuryInformation: injuryInfo,
          completedAt: new Date().toISOString(),
        })
      )

      router.push("/x-ray/results")
    } catch {
      setFormError(
        "حصلت مشكلة أثناء حفظ البيانات. حاول تاني."
      )
    }
  }

  const handleBack = () => {
    setFormError("")
    if (step > 1) setStep(step - 1)
  }

  const handlePredictionComplete = (
    result: XRayPredictionResult
  ) => {
    setPrediction(result)
    setFormError("")
  }

  const handleImageUpload = (
    _file: File,
    previewUrl: string
  ) => {
    setImage(previewUrl)
    setPrediction(null)
    setFormError("")
  }

  return (
    <div dir="rtl" className="min-h-screen bg-muted/40">
      <SiteHeader activeHref="/x-ray" />

      <PageHero
        crumbs={[
          { label: "الرئيسية", href: "/" },
          { label: "تحليل الأشعة" },
        ]}
        badge="فحص مبدئي بمساعدة الذكاء الاصطناعي"
        title="تقييم صور الأشعة"
        description="ارفع صورة الأشعة للحصول على تقييم مبدئي لاحتمالية وجود كسر. بعد التحليل، أضف تفاصيل الإصابة والأعراض علشان تراجع نتيجة التقييم بشكل أوضح."
        highlights={[
          "رفع صورة الأشعة",
          "تحليل مبدئي للصورة",
          "مراجعة النتيجة",
        ]}
      />

      <main className="container mx-auto max-w-6xl px-4 py-8 sm:py-10">
        <div className="grid items-start gap-6 lg:grid-cols-[1.6fr_1fr]">
          <div className="min-w-0 space-y-6">
            {/* Progress */}
            <Card className="rounded-2xl border shadow-sm">
              <CardContent className="p-5 sm:p-6">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-secondary">
                      الخطوة {step} من 2
                    </p>
                    <p className="mt-1 text-xs text-gray-500">
                      {step === 1
                        ? "ابدأ برفع صورة الأشعة"
                        : "أضف تفاصيل الإصابة"}
                    </p>
                  </div>

                  <span className="text-sm font-semibold text-primary">
                    {progress}% مكتمل
                  </span>
                </div>

                <div
                  className="h-2 overflow-hidden rounded-full bg-gray-100"
                  role="progressbar"
                  aria-valuenow={progress}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className="h-full rounded-full bg-primary transition-all duration-300"
                    style={{ width: `${progress}%` }}
                  />
                </div>

                <ol className="mt-5 grid grid-cols-2 gap-3">
                  {STEPS.map((label, index) => {
                    const number = index + 1
                    const done = step > number
                    const current = step === number

                    return (
                      <li
                        key={label}
                        className="flex min-w-0 items-center gap-2"
                      >
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${done || current
                              ? "bg-primary text-white"
                              : "bg-gray-100 text-gray-500"
                            }`}
                        >
                          {done ? (
                            <Check className="h-4 w-4" />
                          ) : (
                            number
                          )}
                        </span>

                        <span
                          className={`text-xs sm:text-sm ${current
                              ? "font-bold text-secondary"
                              : "text-gray-500"
                            }`}
                        >
                          {label}
                        </span>
                      </li>
                    )
                  })}
                </ol>
              </CardContent>
            </Card>

            {/* Main form */}
            <Card className="overflow-hidden rounded-2xl border shadow-sm">
              <CardContent className="p-5 sm:p-7">
                <div className="mb-6 flex items-start gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10">
                    {step === 1 ? (
                      <Scan className="h-6 w-6 text-primary" />
                    ) : (
                      <ClipboardList className="h-6 w-6 text-primary" />
                    )}
                  </div>

                  <div className="min-w-0">
                    <h2 className="text-lg font-bold text-secondary">
                      {step === 1
                        ? "ارفع صورة الأشعة"
                        : "خلينا نعرف تفاصيل الإصابة"}
                    </h2>

                    <p className="mt-1 text-sm leading-6 text-gray-500">
                      {step === 1
                        ? "اختار صورة واضحة للأشعة، وبعدها ابدأ التحليل المبدئي."
                        : "المعلومات دي بتساعد في إضافة سياق للتقييم، لكنها مش بديل عن الفحص الطبي."}
                    </p>
                  </div>
                </div>

                {step === 1 && (
                  <div className="space-y-5">
                    <XRayPredictor
                      onPredictionComplete={handlePredictionComplete}
                      onImageUpload={handleImageUpload}
                      compact
                    />

                    {prediction && (
                      <div className="flex items-start gap-3 rounded-xl border border-green-200 bg-green-50 p-4">
                        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-green-700" />
                        <div>
                          <p className="text-sm font-semibold text-green-800">
                            اكتمل التحليل بنجاح
                          </p>
                          <p className="mt-1 text-xs leading-5 text-green-700">
                            تقدر دلوقتي تنتقل للخطوة التالية وتضيف تفاصيل الإصابة.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {step === 2 && (
                  <div className="space-y-6">
                    <div className="rounded-xl border border-blue-100 bg-blue-50 p-4">
                      <div className="flex items-start gap-2">
                        <InfoIcon />
                        <p className="text-sm leading-6 text-blue-900">
                          جاوب على الأسئلة اللي تقدر عليها. المعلومات دي
                          بتساعد في فهم ظروف الإصابة، ومش بتُستخدم لوحدها
                          لتأكيد وجود كسر.
                        </p>
                      </div>
                    </div>

                    <div className="grid gap-5 sm:grid-cols-2">
                      <SelectField
                        id="injury-location"
                        label="مكان الإصابة"
                        placeholder="اختار مكان الإصابة"
                        options={INJURY_LOCATIONS}
                        value={injuryInfo.location}
                        onChange={(value) =>
                          updateField("location", value)
                        }
                      />

                      <SelectField
                        id="pain-level"
                        label="شدة الألم"
                        placeholder="اختار شدة الألم"
                        options={PAIN_LEVELS}
                        value={injuryInfo.painLevel}
                        onChange={(value) =>
                          updateField("painLevel", value)
                        }
                      />

                      <SelectField
                        id="swelling"
                        label="هل فيه تورم في المنطقة؟"
                        placeholder="اختار الإجابة"
                        options={SWELLING_OPTIONS}
                        value={injuryInfo.swelling}
                        onChange={(value) =>
                          updateField("swelling", value)
                        }
                      />

                      <SelectField
                        id="mechanism"
                        label="إيه سبب الإصابة؟"
                        placeholder="اختار سبب الإصابة"
                        options={INJURY_CAUSES}
                        value={injuryInfo.mechanism}
                        onChange={(value) =>
                          updateField("mechanism", value)
                        }
                      />
                    </div>

                    <div className="space-y-2">
                      <label
                        htmlFor="symptoms"
                        className="block text-sm font-semibold text-secondary"
                      >
                        أعراض أو تفاصيل إضافية
                        <span className="mr-1 font-normal text-gray-400">
                          (اختياري)
                        </span>
                      </label>

                      <textarea
                        id="symptoms"
                        value={injuryInfo.symptoms}
                        onChange={(event) =>
                          updateField("symptoms", event.target.value)
                        }
                        rows={4}
                        maxLength={1000}
                        className={`${inputClass} min-h-28 resize-y`}
                        placeholder="مثلاً: فيه كدمات، صعوبة في الحركة، أو ألم بيزيد مع الحركة..."
                      />

                      <p className="text-xs text-gray-400">
                        اكتب أي تفاصيل إضافية تحب تضيفها.
                      </p>
                    </div>

                    <div className="flex items-start gap-3 rounded-xl border border-gray-200 bg-gray-50 p-4">
                      <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                      <p className="text-xs leading-6 text-gray-600">
                        المعلومات اللي بتضيفها هنا بتساعد في توثيق تفاصيل
                        التقييم. لو عندك ألم شديد أو أعراض مقلقة، اطلب
                        المساعدة الطبية فورًا بدل انتظار نتيجة المنصة.
                      </p>
                    </div>
                  </div>
                )}

                {formError && (
                  <div
                    role="alert"
                    className="mt-5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm leading-6 text-red-800"
                  >
                    {formError}
                  </div>
                )}

                {/* Navigation */}
                <div className="mt-8 flex items-center justify-between gap-3 border-t border-gray-100 pt-6">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleBack}
                    disabled={step === 1}
                    className="min-w-28"
                  >
                    <ChevronRight className="ml-2 h-4 w-4" />
                    رجوع
                  </Button>

                  <Button
                    type="button"
                    onClick={handleNext}
                    disabled={step === 1 && (!image || !prediction)}
                    className="min-w-36"
                  >
                    {step === 2 ? "عرض النتيجة" : "متابعة"}
                    <ChevronLeft className="mr-2 h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Sidebar */}
          <aside className="space-y-5">
            <SideCard
              icon={<Sun className="h-5 w-5" />}
              title="إزاي تحصل على صورة واضحة؟"
            >
              <ul className="space-y-3">
                {IMAGE_TIPS.map((tip) => (
                  <li
                    key={tip}
                    className="flex items-start gap-2.5 text-sm leading-6 text-gray-600"
                  >
                    <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-primary" />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>

              {image && (
                <div className="mt-5 overflow-hidden rounded-xl border bg-gray-50">
                  <img
                    src={image}
                    alt="معاينة صورة الأشعة"
                    className="max-h-48 w-full object-contain"
                  />
                  <p className="border-t bg-white px-3 py-2 text-center text-xs text-gray-500">
                    صورة الأشعة المختارة
                  </p>
                </div>
              )}
            </SideCard>

            <SideCard
              icon={<Bone className="h-5 w-5" />}
              title="عن تقييم الأشعة"
            >
              <div className="space-y-3 text-sm leading-7 text-gray-600">
                <p>
                  الأداة بتستخدم الذكاء الاصطناعي لتحليل صورة الأشعة
                  والبحث عن مؤشرات ممكن ترتبط بوجود كسر في العظام.
                </p>
                <p>
                  نتيجة التحليل بتقدم تقييمًا مبدئيًا يساعدك على فهم
                  مخرجات الفحص، لكنها مش بديل عن قراءة طبيب الأشعة
                  أو الفحص السريري.
                </p>
              </div>
            </SideCard>

            <SideCard
              icon={<Lock className="h-5 w-5" />}
              title="خصوصية بياناتك"
            >
              <p className="text-sm leading-7 text-gray-600">
                بنستخدم صورة الأشعة والمعلومات اللي بتدخلها علشان تنفيذ
                التقييم المطلوب. تجنب رفع صور فيها بيانات شخصية ظاهرة
                لو مش ضرورية للفحص.
              </p>
            </SideCard>

            <div
              role="note"
              className="rounded-2xl border border-amber-200 bg-amber-50 p-5"
            >
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />

                <div>
                  <h3 className="text-sm font-bold text-amber-900">
                    إمتى لازم تطلب مساعدة طبية فورًا؟
                  </h3>

                  <p className="mt-2 text-sm leading-6 text-amber-800">
                    لو فيه ألم شديد جدًا، أو تشوه واضح في الطرف، أو جرح
                    مفتوح، أو تنميل، أو برودة أو تغير لون الطرف، اطلب
                    رعاية طبية عاجلة. متستناش نتيجة تحليل الذكاء الاصطناعي.
                  </p>
                </div>
              </div>
            </div>
          </aside>
        </div>

        <div className="mx-auto mt-8 max-w-3xl rounded-2xl border border-gray-200 bg-white p-5 text-center">
          <p className="text-xs leading-6 text-gray-500">
            <strong className="text-gray-700">تنويه طبي:</strong>{" "}
            الخدمة دي بتقدم تقييمًا أوليًا لصور الأشعة بمساعدة الذكاء
            الاصطناعي، ومش بديل عن التشخيص أو الاستشارة الطبية المتخصصة.
            نتيجة التحليل ممكن تكون غير دقيقة، سواء بوجود كسر أو عدم
            وجوده. لازم طبيب مختص يراجع الأشعة والأعراض ويحدد التشخيص
            وخطة العلاج المناسبة.
          </p>
        </div>
      </main>
    </div>
  )
}

function InfoIcon() {
  return (
    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-700">
      i
    </span>
  )
}
