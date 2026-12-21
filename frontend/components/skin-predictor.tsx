
"use client"

import { useState } from "react"
import type React from "react"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { X, Scan, Camera, Sparkles } from "lucide-react"

interface SkinPredictionResult {
  diagnosis: string
  confidence: number
  condition_type?: string
  severity?: string
  treatment_recommendations?: string[]
  all_probabilities?: Record<string, number>
  notes?: string
}

interface SkinPredictorProps {
  onPredictionComplete?: (result: SkinPredictionResult) => void
  onImageUpload?: (file: File, previewUrl: string) => void
  compact?: boolean
}

export function SkinPredictor({
  onPredictionComplete,
  onImageUpload,
  compact = false,
}: SkinPredictorProps) {
  const [selectedImage, setSelectedImage] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string>("")
  const [loading, setLoading] = useState(false)
  const [prediction, setPrediction] = useState<SkinPredictionResult | null>(null)
  const [error, setError] = useState<string>("")

  const handleImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]

    if (file) {
      // التحقق من نوع الملف
      if (!file.type.startsWith("image/")) {
        setError("من فضلك ارفع ملف صورة صالح.")
        event.target.value = ""
        return
      }

      // التحقق من حجم الصورة (الحد الأقصى 10 ميجابايت)
      if (file.size > 10 * 1024 * 1024) {
        setError("حجم الصورة لازم يكون أقل من 10 ميجابايت.")
        event.target.value = ""
        return
      }

      // تنظيف رابط الصورة السابقة
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl)
      }

      setSelectedImage(file)

      const newPreviewUrl = URL.createObjectURL(file)
      setPreviewUrl(newPreviewUrl)
      setPrediction(null)
      setError("")

      // إرسال بيانات الصورة للمكون الأب
      if (onImageUpload) {
        onImageUpload(file, newPreviewUrl)
      }
    }
  }

  const clearImage = () => {
    setSelectedImage(null)
    setPrediction(null)
    setError("")

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl)
    }

    setPreviewUrl("")
  }

  const processSkinPrediction = async (file: File) => {
    const formData = new FormData()
    formData.append("file", file)

    // الحصول على رمز تسجيل الدخول
    const token =
      typeof window !== "undefined"
        ? localStorage.getItem("access_token")
        : null

    if (!token) {
      throw new Error("انتهت صلاحية تسجيل الدخول. من فضلك سجّل دخولك مرة تانية.")
    }

    const apiUrl = (
      process.env.NEXT_PUBLIC_API_BASE_URL ||
      process.env.NEXT_PUBLIC_API_URL ||
      "http://127.0.0.1:8000"
    ).replace(/\/$/, "")

    const response = await fetch(`${apiUrl}/predict-skin-defense`, {
      method: "POST",
      body: formData,
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })

    if (!response.ok) {
      let errorMessage = "حصلت مشكلة أثناء رفع الصورة وتحليلها."

      try {
        const errorData = await response.json()
        errorMessage =
          errorData.detail ||
          errorData.message ||
          errorMessage
      } catch {
        // استخدام رسالة الخطأ الافتراضية
      }

      throw new Error(errorMessage)
    }

    return await response.json()
  }

  const handlePredict = async () => {
    if (!selectedImage) return

    try {
      setLoading(true)
      setError("")

      const result = await processSkinPrediction(selectedImage)

      setPrediction(result)

      // إبلاغ المكون الأب باكتمال التقييم
      if (onPredictionComplete) {
        onPredictionComplete(result)
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "حصل خطأ غير متوقع. من فضلك حاول تاني."
      )
    } finally {
      setLoading(false)
    }
  }

  // تنسيق نسبة الثقة
  const confidencePercentage = prediction
    ? (prediction.confidence * 100).toFixed(2)
    : "0"

  // نسخة مختصرة للاستخدام داخل النماذج متعددة الخطوات
  if (compact) {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border-2 border-dashed border-gray-300 p-6 text-center">
          {!previewUrl ? (
            <div>
              <Camera className="mx-auto h-12 w-12 text-gray-400" />

              <div className="mt-4">
                <label htmlFor="skin-upload" className="cursor-pointer">
                  <Button asChild variant="outline">
                    <span>اختار صورة للبشرة</span>
                  </Button>

                  <input
                    id="skin-upload"
                    type="file"
                    accept="image/png,image/jpeg,image/jpg"
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <p className="mt-2 text-sm text-gray-500">
                الصيغ المتاحة: PNG وJPG وJPEG، بحد أقصى 10 ميجابايت.
              </p>

              <p className="mt-1 text-xs text-gray-400">
                للحصول على تقييم أفضل، استخدم صورة واضحة وإضاءتها كويسة.
              </p>
            </div>
          ) : (
            <div className="relative">
              <img
                src={previewUrl}
                alt="معاينة صورة البشرة"
                className="mx-auto max-h-64 rounded-lg object-contain"
              />

              <Button
                type="button"
                variant="destructive"
                size="sm"
                className="absolute right-2 top-2"
                onClick={clearImage}
                aria-label="حذف الصورة"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          )}
        </div>

        {selectedImage && (
          <Button
            type="button"
            onClick={handlePredict}
            disabled={loading}
            className="w-full bg-green-600 hover:bg-green-700"
          >
            {loading ? (
              <>
                <div className="mr-2 h-4 w-4 animate-spin rounded-full border-b-2 border-white" />
                جاري تقييم صورة البشرة...
              </>
            ) : (
              <>
                <Scan className="mr-2 h-4 w-4" />
                ابدأ تقييم البشرة
              </>
            )}
          </Button>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 p-4"
          >
            <p className="text-sm text-red-800">{error}</p>
          </div>
        )}

        {prediction && (
          <div
            role="status"
            className="rounded-lg border border-green-200 bg-green-50 p-4"
          >
            <h4 className="mb-2 font-semibold text-green-800">
              اكتمل التقييم بنجاح
            </h4>

            <p className="text-sm text-green-700">
              نسبة ثقة النموذج: {confidencePercentage}%
            </p>

            <p className="mt-2 text-xs leading-5 text-green-700">
              النتيجة دي تقييم أولي بمساعدة الذكاء الاصطناعي، ومش بديل عن
              استشارة طبيب الجلدية.
            </p>
          </div>
        )}
      </div>
    )
  }

  // النسخة الكاملة
  return (
    <Card className="mx-auto w-full max-w-2xl">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Camera className="h-6 w-6" />
          تقييم حالة البشرة
        </CardTitle>

        <CardDescription>
          ارفع صورة واضحة للمنطقة اللي حابب تفحصها، وسيقوم الذكاء الاصطناعي
          بتحليلها لمساعدتك على فهم الحالة بشكل مبدئي.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-6">
        {/* قسم رفع الصورة */}
        <div className="rounded-xl border-2 border-dashed border-gray-300 p-6 text-center">
          {!previewUrl ? (
            <div>
              <Camera className="mx-auto h-12 w-12 text-gray-400" />

              <div className="mt-4">
                <label htmlFor="skin-upload" className="cursor-pointer">
                  <Button asChild variant="outline">
                    <span>اختار صورة للبشرة</span>
                  </Button>

                  <input
                    id="skin-upload"
                    type="file"
                    accept="image/png,image/jpeg,image/jpg"
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <p className="mt-2 text-sm text-gray-500">
                ارفع صورة بصيغة PNG أو JPG أو JPEG، بحجم أقل من 10 ميجابايت.
              </p>

              <p className="mt-1 text-xs text-gray-400">
                للحصول على أفضل نتيجة، اختار صورة واضحة بإضاءة جيدة ومن غير
                فلاتر.
              </p>
            </div>
          ) : (
            <div className="relative">
              <img
                src={previewUrl}
                alt="معاينة صورة البشرة"
                className="mx-auto max-h-64 rounded-lg object-contain"
              />

              <Button
                type="button"
                variant="destructive"
                size="sm"
                className="absolute right-2 top-2"
                onClick={clearImage}
                aria-label="حذف الصورة"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          )}
        </div>

        {/* زر بدء التقييم */}
        {selectedImage && (
          <Button
            type="button"
            onClick={handlePredict}
            disabled={loading}
            className="w-full bg-green-600 hover:bg-green-700"
          >
            {loading ? (
              <>
                <div className="mr-2 h-4 w-4 animate-spin rounded-full border-b-2 border-white" />
                جاري تحليل الصورة، من فضلك انتظر...
              </>
            ) : (
              <>
                <Sparkles className="mr-2 h-4 w-4" />
                ابدأ تقييم حالة البشرة
              </>
            )}
          </Button>
        )}

        {/* عرض الأخطاء */}
        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 p-4"
          >
            <p className="text-sm leading-6 text-red-800">{error}</p>
          </div>
        )}

        {/* عرض نتائج التقييم */}
        {prediction && (
          <div
            role="status"
            className="rounded-xl border border-green-200 bg-green-50 p-5"
          >
            <h4 className="mb-4 flex items-center gap-2 font-semibold text-green-800">
              <Sparkles className="h-5 w-5" />
              نتيجة تقييم البشرة
            </h4>

            <div className="space-y-3 text-sm text-green-900">
              <div>
                <strong>النتيجة الأولية:</strong>
                <p className="mt-1">{prediction.diagnosis}</p>
              </div>

              <div>
                <strong>نسبة ثقة النموذج:</strong>
                <p className="mt-1">{confidencePercentage}%</p>
              </div>

              {prediction.condition_type && (
                <div>
                  <strong>نوع الحالة:</strong>
                  <p className="mt-1">{prediction.condition_type}</p>
                </div>
              )}

              {prediction.severity && (
                <div>
                  <strong>درجة الشدة المقدّرة:</strong>
                  <p className="mt-1">{prediction.severity}</p>
                </div>
              )}

              {prediction.treatment_recommendations &&
                prediction.treatment_recommendations.length > 0 && (
                  <div>
                    <strong>إرشادات مقترحة:</strong>

                    <ul className="mt-2 list-inside list-disc space-y-1">
                      {prediction.treatment_recommendations.map(
                        (recommendation, index) => (
                          <li key={index}>{recommendation}</li>
                        )
                      )}
                    </ul>
                  </div>
                )}

              {prediction.notes && (
                <div>
                  <strong>ملاحظات إضافية:</strong>
                  <p className="mt-1 leading-6">{prediction.notes}</p>
                </div>
              )}
            </div>

            <div className="mt-4 rounded-lg border border-green-200 bg-white/70 p-3">
              <p className="text-xs leading-6 text-gray-600">
                <strong>مهم:</strong> النتيجة دي مبنية على تحليل آلي للصورة،
                وبتقدم معلومات استرشادية فقط. مش تشخيصًا طبيًا نهائيًا، ولا
                تغني عن مراجعة طبيب جلدية، خصوصًا لو فيه تغير مستمر أو أعراض
                مقلقة.
              </p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
