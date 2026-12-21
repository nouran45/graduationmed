
import { AlertTriangle, CheckCircle2, ClipboardList, Lock } from "lucide-react"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { DiabetesRiskPredictor } from "@/components/diabetes-risk-predictor"
import { SiteHeader } from "@/components/site-header"
import { PageHero } from "@/components/page-hero"

const BEFORE_YOU_BEGIN = [
  "جهّز أحدث تقرير تحاليل دم عندك قبل ما تبدأ",
  "ارفع تقرير التحاليل أو أدخل النتائج يدويًا",
  "اكتب كل قيمة زي ما هي بالظبط في التقرير",
  "سيب الخانة فاضية لو مش عارف قيمتها",
]

export default function DiabetesPage() {
  return (
    <div className="min-h-screen bg-muted/40">
      <SiteHeader activeHref="/diabetes-prediction" />

      <PageHero
        crumbs={[
          { label: "الرئيسية", href: "/" },
          { label: "التقييمات المعملية", href: "/lab-assessments" },
          { label: "تقييم احتمالية الإصابة بالسكري" },
        ]}
        badge="فحص مبدئي للمخاطر الصحية"
        title="تقييم احتمالية الإصابة بالسكري"
        description="افهم نتائج تحاليل السكر في الدم من خلال إدخال نتائج تحاليلك المعملية أو رفع أحدث تقرير تحاليل عندك. التقييم بيساعد في تحديد عوامل الخطر المحتملة، وبيقدّم لك إرشادات تقدر تناقشها مع طبيبك."
        highlights={[
          "تقييم بناءً على نتائج التحاليل المعملية",
          "إمكانية إدخال النتائج يدويًا أو رفع تقرير التحاليل",
          "إرشادات مخصصة بناءً على نتيجة التقييم",
        ]}
      />

      <main className="container mx-auto max-w-6xl px-4 py-10">
        {/* قبل ما تبدأ */}
        <div className="mb-6 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
          <Card className="rounded-2xl border shadow-sm">
            <CardContent className="p-6">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10">
                  <ClipboardList className="h-5 w-5 text-primary" />
                </div>
                <h2 className="font-semibold text-secondary">قبل ما تبدأ</h2>
              </div>

              <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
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
                بياناتك الصحية بتتم معالجتها بشكل آمن، ومش بتكون متاحة للعامة أو بتتشارك بشكل علني.
              </p>
            </CardContent>
          </Card>
        </div>

        {/* نموذج التقييم */}
        <Card className="overflow-hidden rounded-2xl border shadow-sm">
          <CardHeader className="border-b bg-muted/30">
            <CardTitle className="text-lg text-secondary">بياناتك الصحية</CardTitle>
            <CardDescription>
              أدخل نتائج تحاليلك المعملية أو ارفع تقرير التحاليل علشان نقدر نعمل التقييم.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-6">
            <DiabetesRiskPredictor laboratoryOnly />
          </CardContent>
        </Card>

        {/* الحالات اللي بتحتاج رعاية عاجلة */}
        <div role="note" className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-5">
          <div className="flex gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
            <div>
              <p className="text-sm font-semibold text-amber-900">إمتى لازم تطلب رعاية طبية عاجلة؟</p>
              <p className="mt-1 text-sm leading-5 text-amber-800">
                لو بتعاني من عطش شديد، أو قيء مستمر، أو تشوش في الوعي، أو نعاس غير معتاد، أو رائحة
                نفس شبه الفاكهة، أو صعوبة في التنفس، اطلب المساعدة الطبية فورًا أو توجّه للطوارئ.
                ما تعتمدش على الأداة دي في الحالات دي.
              </p>
            </div>
          </div>
        </div>

        {/* إخلاء المسؤولية الطبية */}
        <p className="mx-auto mt-10 max-w-3xl text-center text-xs leading-5 text-gray-500">
          <strong className="font-semibold text-gray-600">تنويه طبي:</strong> التقييم ده مخصص للفحص
          المبدئي للمخاطر الصحية ولأغراض التوعية والمعلومات فقط. النتيجة مش تشخيص طبي، ومش بديل عن
          الفحوصات الطبية أو استشارة الطبيب المختص. احرص دايمًا على مراجعة متخصص رعاية صحية مؤهل
          لمناقشة نتائج تحاليل السكر في الدم وتحديد الخطوات المناسبة لحالتك.
        </p>
      </main>
    </div>
  )
}
