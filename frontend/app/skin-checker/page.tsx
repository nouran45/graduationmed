
"use client"

import { AlertTriangle, CheckCircle2, Lock, Sun } from "lucide-react"

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { ImageUpload } from "@/components/image-upload"
import { SiteHeader } from "@/components/site-header"
import { PageHero } from "@/components/page-hero"

const PHOTO_TIPS = [
  "اختار مكان فيه إضاءة طبيعية أو إضاءة قوية وواضحة.",
  "اتأكد إن المنطقة ظاهرة بوضوح، وصوّرها من مسافة حوالي 10 لـ 20 سم.",
  "خلّي جزء بسيط من الجلد المحيط بالمنطقة ظاهر في الصورة.",
  "ابعد عن الفلاتر والظلال القوية وانعكاس ضوء الفلاش.",
  "يفضّل تشيل الكريمات أو مستحضرات التجميل من المنطقة قبل التصوير، لو أمكن.",
]

export default function SkinCheckerPage() {
  return (
    <div className="min-h-screen bg-muted/40">
      <SiteHeader activeHref="/skin-checker" />

      <PageHero
        crumbs={[
          { label: "الرئيسية", href: "/" },
          { label: "تقييم البشرة" },
        ]}
        badge="تقييم البشرة بمساعدة الذكاء الاصطناعي"
        title="اطمّن على بشرتك"
        description="ارفع صورة واضحة للمنطقة اللي حابب تقيّمها، وسيتم فحص جودة الصورة والتأكد من إنها مناسبة للتحليل قبل ما تبدأ العملية، علشان تحصل على تقييم مبدئي مبني على صورة واضحة."
        highlights={[
          "ارفع صورتك بسهولة",
          "فحص تلقائي للصورة",
          "اعرف نتيجة التقييم",
        ]}
      />

      <main className="container mx-auto max-w-6xl px-4 py-10">
        <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
          {/* Upload */}
          <Card className="overflow-hidden rounded-2xl border shadow-sm">
            <CardHeader className="border-b bg-muted/30">
              <CardTitle className="text-lg text-secondary">
                ارفع صورة بشرتك
              </CardTitle>

              <CardDescription>
                ارفع صورة بصيغة JPG أو PNG. هنستخدم الصورة علشان نعمل التقييم
                المطلوب، مع الحفاظ على خصوصية بياناتك.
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

                  <h2 className="font-semibold text-secondary">
                    إزاي تحصل على أفضل نتيجة؟
                  </h2>
                </div>

                <ul className="mt-4 space-y-2.5">
                  {PHOTO_TIPS.map((tip) => (
                    <li
                      key={tip}
                      className="flex gap-2.5 text-sm leading-6 text-gray-600"
                    >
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

                  <h2 className="font-semibold text-secondary">
                    خصوصيتك وأمان بياناتك
                  </h2>
                </div>

                <p className="mt-3 text-sm leading-6 text-gray-600">
                  بنهتم بخصوصية صورك وبياناتك. الصور بتتنقل بشكل آمن وبتتحفظ
                  بشكل خاص داخل حسابك، ومش بتكون متاحة للعامة أو منشورة بشكل
                  علني.
                </p>
              </CardContent>
            </Card>

            {/* Medical Warning */}
            <div
              role="note"
              className="rounded-2xl border border-amber-200 bg-amber-50 p-5"
            >
              <div className="flex gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />

                <div>
                  <p className="text-sm font-semibold text-amber-900">
                    إمتى لازم تطلب مساعدة طبية فورًا؟
                  </p>

                  <p className="mt-1 text-sm leading-6 text-amber-800">
                    لو لاحظت نزيف، أو انتشار سريع للتغيرات الجلدية، أو ألم شديد،
                    أو أعراض مصاحبة زي ارتفاع درجة الحرارة، اطلب المساعدة الطبية
                    فورًا. ولو عندك صعوبة في التنفس، توجّه للطوارئ مباشرة.
                    متعتمدش على التقييم الإلكتروني في الحالات دي.
                  </p>
                </div>
              </div>
            </div>
          </aside>
        </div>

        {/* Medical Disclaimer */}
        <p className="mx-auto mt-10 max-w-3xl text-center text-xs leading-6 text-gray-500">
          <strong className="font-semibold text-gray-600">
            تنويه طبي مهم:
          </strong>{" "}
          الأداة دي بتقدّم تقييمًا مبدئيًا بمساعدة الذكاء الاصطناعي لأغراض
          معلوماتية وتوعوية فقط، ومش بديل عن استشارة طبيب الجلدية أو التشخيص
          الطبي أو العلاج. لو عندك أي أعراض أو مخاوف بخصوص بشرتك، الأفضل ترجع
          لطبيب متخصص علشان تحصل على التقييم والرعاية المناسبة.
        </p>
      </main>
    </div>
  )
}
