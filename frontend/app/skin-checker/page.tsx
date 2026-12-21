
"use client"

import { AlertTriangle, CheckCircle2, Lock, Sun } from "lucide-react"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ImageUpload } from "@/components/image-upload"
import { SiteHeader } from "@/components/site-header"
import { PageHero } from "@/components/page-hero"

const PHOTO_TIPS = [
  "استخدم إضاءة طبيعية أو ساطعة ومتوازنة",
  "احرص على وضوح المنطقة والتقط الصورة من مسافة 10 إلى 20 سم",
  "أظهر جزءًا صغيرًا من الجلد المحيط بالمنطقة",
  "تجنب الفلاتر والظلال القوية وانعكاس ضوء الفلاش",
  "أزل الكريمات أو مستحضرات التجميل عن المنطقة إن أمكن",
]

export default function SkinCheckerPage() {
  return (
    <div className="min-h-screen bg-muted/40">
      <SiteHeader activeHref="/skin-checker" />

      <PageHero
        crumbs={[{ label: "الرئيسية", href: "/" }, { label: "تقييم البشرة" }]}
        badge="فحص جلدي بمساعدة الذكاء الاصطناعي"
        title="تقييم حالة البشرة"
        description="ارفع صورة واضحة لإجراء فحص أولي. يتم التحقق من جودة كل صورة وسلامتها قبل التحليل، لضمان أن النتيجة التي تحصل عليها تستند إلى صورة موثوقة."
        highlights={["ارفع صورة", "فحص آلي", "راجع نتيجتك"]}
      />

      <main className="container mx-auto max-w-6xl px-4 py-10">
        <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
          {/* Upload */}
          <Card className="overflow-hidden rounded-2xl border shadow-sm">
            <CardHeader className="border-b bg-muted/30">
              <CardTitle className="text-lg text-secondary">ارفع صورتك</CardTitle>
              <CardDescription>
                الصيغ المقبولة: JPG وPNG. تُستخدم صورتك فقط لإجراء هذا التقييم.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-6">
              <ImageUpload />
            </CardContent>
          </Card>

          {/* Guidance */}
          <aside className="space-y-6">
            <Card className="rounded-2xl border shadow-sm">
              <CardContent className="p-6">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10">
                    <Sun className="h-5 w-5 text-primary" />
                  </div>
                  <h2 className="font-semibold text-secondary">للحصول على أفضل النتائج</h2>
                </div>

                <ul className="mt-4 space-y-2.5">
                  {PHOTO_TIPS.map((tip) => (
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
                  <h2 className="font-semibold text-secondary">خصوصيتك</h2>
                </div>
                <p className="mt-3 text-sm leading-6 text-gray-600">
                  تُنقل الصور بشكل آمن وتُحفظ بخصوصية داخل حسابك. ولا تتم مشاركتها بشكل علني مطلقًا.
                </p>
              </CardContent>
            </Card>

            <div role="note" className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
              <div className="flex gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                <div>
                  <p className="text-sm font-semibold text-amber-900">متى يجب طلب الرعاية الطبية العاجلة؟</p>
                  <p className="mt-1 text-sm leading-5 text-amber-800">
                    إذا كان تغير الجلد مصحوبًا بنزيف، أو ينتشر بسرعة، أو يسبب ألمًا شديدًا، أو يصاحبه
                    ارتفاع في درجة الحرارة أو صعوبة في التنفس، فتواصل فورًا مع أحد مقدمي الرعاية الصحية
                    أو خدمات الطوارئ بدلًا من استخدام هذه الأداة.
                  </p>
                </div>
              </div>
            </div>
          </aside>
        </div>

        <p className="mx-auto mt-10 max-w-3xl text-center text-xs leading-5 text-gray-500">
          <strong className="font-semibold text-gray-600">إخلاء المسؤولية الطبية:</strong> تقدم هذه الأداة
          فحصًا أوليًا لأغراض معلوماتية فقط، ولا تُعد بديلًا عن الاستشارة الطبية المتخصصة أو التشخيص أو
          العلاج. احرص دائمًا على استشارة أحد المتخصصين المؤهلين في الرعاية الصحية بشأن أي مخاوف تتعلق
          ببشرتك.
        </p>
      </main>
    </div>
  )
}
