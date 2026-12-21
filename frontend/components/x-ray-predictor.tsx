
"use client"

import { useEffect, useState, type ChangeEvent } from "react"
import {
  Upload,
  X,
  Scan,
  AlertTriangle,
  CheckCircle2,
  Info,
  ShieldCheck,
  Image as ImageIcon,
  FileImage,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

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

export interface XRayPredictionResult {
  success?: boolean
  diagnosis: string
  disease?: string
  confidence: number
  label?: number
  severity?: string
  treatment?: string
  all_probabilities?: Record<string, number>
  probability_fracture?: number
  probability_no_fracture?: number
  notes?: string
  type?: string
  stage?: string
  ensemble?: StageEEnsembleInfo
  clinical_tier?: string
  clinical_action?: string
  needs_radiologist_review?: boolean
}

interface XRayPredictorProps {
  onPredictionComplete?: (result: XRayPredictionResult) => void
  onImageUpload?: (file: File, previewUrl: string) => void
  compact?: boolean
}

function toPercent(value?: number): string {
  if (value === undefined || value === null || Number.isNaN(Number(value))) {
    return "غير متاح"
  }

  const numericValue = Number(value)
  const percentValue = numericValue <= 1 ? numericValue * 100 : numericValue

  return `${percentValue.toFixed(1)}٪`
}

function getProbability(
  result: XRayPredictionResult,
  key: "fracture" | "no_fracture"
): number | undefined {
  if (key === "fracture") {
    return (
      result.probability_fracture ??
      result.all_probabilities?.["Fracture"] ??
      result.all_probabilities?.["fracture"]
    )
  }

  return (
    result.probability_no_fracture ??
    result.all_probabilities?.["No Fracture"] ??
    result.all_probabilities?.["no_fracture"] ??
    result.all_probabilities?.["not fractured"]
  )
}

function getDiagnosisStyle(diagnosis?: string) {
  const diagnosisText = diagnosis?.toLowerCase() || ""

  const possibleFracture =
    diagnosisText.includes("fracture") &&
    !diagnosisText.includes("no fracture")

  if (possibleFracture) {
    return {
      container: "border-red-200 bg-red-50",
      title: "text-red-900",
      text: "text-red-800",
      icon: <AlertTriangle className="h-5 w-5 text-red-700" />,
      label: "مؤشرات تستدعي مراجعة طبية",
    }
  }

  return {
    container: "border-green-200 bg-green-50",
    title: "text-green-900",
    text: "text-green-800",
    icon: <CheckCircle2 className="h-5 w-5 text-green-700" />,
    label: "لم تظهر مؤشرات واضحة على وجود كسر",
  }
}

function XRayResultCard({
  prediction,
}: {
  prediction: XRayPredictionResult
}) {
  const style = getDiagnosisStyle(prediction.diagnosis)

  const fractureProbability = getProbability(prediction, "fracture")
  const noFractureProbability = getProbability(prediction, "no_fracture")

  const diagnosis =
    prediction.diagnosis ||
    prediction.disease ||
    "لم يتم استلام نتيجة واضحة من التحليل"

  return (
    <div dir="rtl" className={`space-y-4 rounded-2xl border p-5 ${style.container}`}>
      <div className="flex items-start gap-3">
        <div className="mt-0.5">{style.icon}</div>
        <div className="min-w-0 flex-1">
          <h3 className={`font-bold ${style.title}`}>
            اكتمل تحليل صورة الأشعة
          </h3>
          <p className={`mt-1 text-sm leading-6 ${style.text}`}>
            {style.label}
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-white/80 bg-white/80 p-4">
          <p className="text-xs text-gray-500">نتيجة التقييم المبدئي</p>
          <p className={`mt-1 text-base font-bold ${style.title}`}>
            {diagnosis}
          </p>
        </div>

        <div className="rounded-xl border border-white/80 bg-white/80 p-4">
          <p className="text-xs text-gray-500">مستوى ثقة النموذج</p>
          <p className={`mt-1 text-base font-bold ${style.title}`}>
            {toPercent(prediction.confidence)}
          </p>
          <p className="mt-1 text-xs leading-5 text-gray-500">
            هذه النسبة تعبّر عن ثقة النموذج في مخرجاته، وليست احتمالًا مؤكدًا للتشخيص.
          </p>
        </div>
      </div>

      {(fractureProbability !== undefined || noFractureProbability !== undefined) && (
        <div className="grid gap-3 sm:grid-cols-2">
          {fractureProbability !== undefined && (
            <div className="rounded-xl border border-white/80 bg-white/80 p-4">
              <p className="text-xs text-gray-500">مؤشر وجود كسر</p>
              <p className="mt-1 text-lg font-bold text-gray-900">
                {toPercent(fractureProbability)}
              </p>
            </div>
          )}

          {noFractureProbability !== undefined && (
            <div className="rounded-xl border border-white/80 bg-white/80 p-4">
              <p className="text-xs text-gray-500">مؤشر عدم وجود كسر</p>
              <p className="mt-1 text-lg font-bold text-gray-900">
                {toPercent(noFractureProbability)}
              </p>
            </div>
          )}
        </div>
      )}

      {prediction.severity && (
        <div className="rounded-xl border border-white/80 bg-white/80 p-4">
          <p className="text-xs text-gray-500">درجة الإصابة حسب نتيجة النموذج</p>
          <p className="mt-1 font-semibold text-gray-900">
            {prediction.severity}
          </p>
        </div>
      )}

      {prediction.clinical_tier && (
        <div className="rounded-xl border border-white/80 bg-white/80 p-4">
          <div className="mb-1 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            <p className="text-xs text-gray-500">مستوى التقييم</p>
          </div>
          <p className="font-semibold text-gray-900">
            {prediction.clinical_tier}
          </p>
        </div>
      )}

      {prediction.clinical_action && (
        <div className="rounded-xl border border-white/80 bg-white/80 p-4">
          <p className="text-xs text-gray-500">الإجراء المقترح</p>
          <p className="mt-1 leading-6 text-gray-900">
            {prediction.clinical_action}
          </p>
        </div>
      )}

      {typeof prediction.needs_radiologist_review === "boolean" && (
        <div
          className={`rounded-xl border p-4 ${prediction.needs_radiologist_review
              ? "border-orange-200 bg-orange-50"
              : "border-green-200 bg-green-50"
            }`}
        >
          <p className="text-xs text-gray-500">مراجعة طبيب الأشعة</p>
          <p
            className={`mt-1 text-sm font-semibold ${prediction.needs_radiologist_review
                ? "text-orange-800"
                : "text-green-800"
              }`}
          >
            {prediction.needs_radiologist_review
              ? "يوصى بمراجعة طبيب أشعة"
              : "لم يطلب النموذج مراجعة إضافية، لكن يظل التقييم الطبي مهمًا"}
          </p>
        </div>
      )}

      {prediction.treatment && (
        <div className="rounded-xl border border-white/80 bg-white/80 p-4">
          <p className="text-xs font-semibold text-gray-600">
            توصية النظام
          </p>
          <p className="mt-2 text-sm leading-7 text-gray-800">
            {prediction.treatment}
          </p>
        </div>
      )}

      {prediction.notes && (
        <div className="flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50 p-4">
          <Info className="mt-1 h-4 w-4 shrink-0 text-blue-700" />
          <p className="text-sm leading-6 text-blue-900">
            {prediction.notes}
          </p>
        </div>
      )}

      <div className="rounded-xl border border-gray-200 bg-white/80 p-4">
        <div className="flex items-start gap-2">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <p className="text-xs leading-6 text-gray-600">
            النتيجة دي فحص مبدئي بمساعدة الذكاء الاصطناعي، ومش تشخيصًا طبيًا نهائيًا.
            حتى لو النتيجة مش بتشير لوجود كسر، ده ما يستبعدش الإصابة بشكل قاطع.
            اعرض الأشعة على طبيب مختص لتأكيد النتيجة وتحديد الخطوة المناسبة.
          </p>
        </div>
      </div>
    </div>
  )
}

export function XRayPredictor({
  onPredictionComplete,
  onImageUpload,
  compact = false,
}: XRayPredictorProps) {
  const [selectedImage, setSelectedImage] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState("")
  const [loading, setLoading] = useState(false)
  const [prediction, setPrediction] = useState<XRayPredictionResult | null>(null)
  const [error, setError] = useState("")

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  const handleImageUpload = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return

    if (!file.type.startsWith("image/")) {
      setError("من فضلك ارفع صورة بصيغة صحيحة مثل PNG أو JPG.")
      event.target.value = ""
      return
    }

    if (file.size > 10 * 1024 * 1024) {
      setError("حجم الصورة أكبر من 10 ميجابايت. اختار صورة أصغر.")
      event.target.value = ""
      return
    }

    const newPreviewUrl = URL.createObjectURL(file)

    setSelectedImage(file)
    setPreviewUrl(newPreviewUrl)
    setPrediction(null)
    setError("")

    onImageUpload?.(file, newPreviewUrl)
  }

  const clearImage = () => {
    setSelectedImage(null)
    setPreviewUrl("")
    setPrediction(null)
    setError("")
  }

  const processXRayPrediction = async (file: File) => {
    const formData = new FormData()
    formData.append("file", file)

    const token =
      typeof window !== "undefined"
        ? localStorage.getItem("access_token")
        : null

    if (!token) {
      throw new Error("لازم تسجل دخولك الأول علشان تقدر تحلل صورة الأشعة.")
    }

    const apiUrl =
      process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000"

    const response = await fetch(`${apiUrl}/predict-fracture`, {
      method: "POST",
      body: formData,
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })

    if (!response.ok) {
      let message = "حصلت مشكلة أثناء رفع صورة الأشعة."

      try {
        const errorData = await response.json()
        message = errorData.detail || errorData.message || message
      } catch {
        // Keep the general error message if the response is not JSON.
      }

      throw new Error(message)
    }

    return (await response.json()) as XRayPredictionResult
  }

  const handlePredict = async () => {
    if (!selectedImage) return

    try {
      setLoading(true)
      setError("")

      const result = await processXRayPrediction(selectedImage)

      setPrediction(result)
      onPredictionComplete?.(result)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "حصل خطأ غير متوقع. حاول تاني."
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <div dir="rtl" className="space-y-5">
      <div className="rounded-2xl border-2 border-dashed border-gray-200 bg-gray-50/70 p-5 text-center transition-colors hover:border-primary/40">
        {!previewUrl ? (
          <div className="py-5">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10">
              <FileImage className="h-8 w-8 text-primary" />
            </div>

            <h3 className="mt-4 font-semibold text-secondary">
              ارفع صورة الأشعة
            </h3>

            <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-gray-500">
              اختار صورة الأشعة من جهازك علشان تبدأ الفحص المبدئي.
              يُفضّل استخدام ملف الصورة الأصلي بجودة واضحة.
            </p>

            <div className="mt-5">
              <label htmlFor={compact ? "xray-upload-compact" : "xray-upload-full"}>
                <Button asChild variant="outline" className="cursor-pointer">
                  <span>
                    <Upload className="ml-2 h-4 w-4" />
                    اختار صورة الأشعة
                  </span>
                </Button>

                <input
                  id={compact ? "xray-upload-compact" : "xray-upload-full"}
                  type="file"
                  accept="image/png,image/jpeg,image/jpg,image/webp"
                  onChange={handleImageUpload}
                  className="sr-only"
                />
              </label>
            </div>

            <p className="mt-3 text-xs text-gray-400">
              الصيغ المدعومة: PNG وJPG وJPEG وWEBP · الحد الأقصى 10 ميجابايت
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="relative mx-auto max-w-lg overflow-hidden rounded-xl border bg-black">
              <img
                src={previewUrl}
                alt="معاينة صورة الأشعة"
                className="mx-auto max-h-80 w-full object-contain"
              />

              <button
                type="button"
                onClick={clearImage}
                aria-label="حذف الصورة"
                className="absolute left-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-gray-700 shadow transition hover:bg-red-50 hover:text-red-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center justify-center gap-2 text-sm text-green-700">
              <CheckCircle2 className="h-4 w-4" />
              تم اختيار صورة الأشعة بنجاح
            </div>

            {selectedImage && (
              <p className="text-xs text-gray-500">
                {selectedImage.name}
              </p>
            )}
          </div>
        )}
      </div>

      {selectedImage && !prediction && (
        <Button
          onClick={handlePredict}
          disabled={loading}
          className="h-12 w-full"
        >
          {loading ? (
            <>
              <span className="ml-2 h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
              جاري تحليل صورة الأشعة...
            </>
          ) : (
            <>
              <Scan className="ml-2 h-4 w-4" />
              ابدأ تحليل الأشعة
            </>
          )}
        </Button>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <p className="text-sm leading-6 text-red-800">{error}</p>
        </div>
      )}

      {prediction && (
        <div className="space-y-4">
          <XRayResultCard prediction={prediction} />

          <Button
            variant="outline"
            onClick={() => {
              setPrediction(null)
              setError("")
            }}
            className="w-full"
          >
            إعادة عرض التحليل
          </Button>
        </div>
      )}
    </div>
  )
}
