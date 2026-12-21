import { AlertTriangle, CheckCircle2, ClipboardList, Lock } from "lucide-react"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { KidneyDiseasePredictor } from "@/components/kidney-disease-predictor"
import { SiteHeader } from "@/components/site-header"
import { PageHero } from "@/components/page-hero"

const BEFORE_YOU_BEGIN = [
    "جهّز أحدث نتائج التحاليل الطبية الخاصة بيك",
    "استخدم أحدث قراءات ضغط الدم لو متوفرة عندك",
    "اكتب القيم زي ما هي موجودة في تقرير التحاليل بالظبط",
    "سيب أي خانة فاضية بس لو مش عارف قيمتها",
]

export default function KidneyPredictionPage() {
    return (
        <div className="min-h-screen bg-muted/40">
            <SiteHeader activeHref="/kidney-prediction" />

            <PageHero
                crumbs={[
                    { label: "الرئيسية", href: "/" },
                    { label: "التقييمات المعملية", href: "/lab-assessments" },
                    { label: "تقييم صحة الكلى" },
                ]}
                badge="تقييم مبدئي للمخاطر الصحية"
                title="تقييم خطر الإصابة بأمراض الكلى"
                description="قيّم احتمالية إصابتك بأمراض الكلى باستخدام المؤشرات الطبية ونتائج التحاليل المعملية. التقييم بيساعد في تحديد عوامل الخطر المحتملة، وبيقدم توصيات مخصصة تقدر تناقشها مع طبيبك."
                highlights={[
                    "بيعتمد على المؤشرات الطبية ونتائج التحاليل",
                    "بيساعد في اكتشاف عوامل الخطر المحتملة بدري",
                    "بيقدم توصيات مخصصة مع نتيجة التقييم",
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
                                بياناتك الصحية بتتنقل بشكل آمن، ومش بيتم مشاركتها بشكل علني مع أي جهة.
                            </p>
                        </CardContent>
                    </Card>
                </div>

                {/* نموذج التقييم */}
                <Card className="overflow-hidden rounded-2xl border shadow-sm">
                    <CardHeader className="border-b bg-muted/30">
                        <CardTitle className="text-lg text-secondary">بياناتك الصحية</CardTitle>
                        <CardDescription>كمّل البيانات المطلوبة عشان تحصل على تقييم مستوى الخطر.</CardDescription>
                    </CardHeader>
                    <CardContent className="p-6">
                        <KidneyDiseasePredictor />
                    </CardContent>
                </Card>

                {/* الحالات اللي بتحتاج رعاية عاجلة */}
                <div role="note" className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-5">
                    <div className="flex gap-3">
                        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                        <div>
                            <p className="text-sm font-semibold text-amber-900">إمتى لازم تطلب رعاية طبية عاجلة؟</p>
                            <p className="mt-1 text-sm leading-5 text-amber-800">
                                لو عندك تورّم شديد، أو انخفاض ملحوظ في كمية البول، أو ألم في الصدر، أو تشوش ذهني،
                                أو صعوبة في التنفس، تواصل مع طبيب أو خدمات الطوارئ فورًا بدلًا من استخدام الأداة دي.
                            </p>
                        </div>
                    </div>
                </div>

                {/* إخلاء المسؤولية الطبية */}
                <p className="mx-auto mt-10 max-w-3xl text-center text-xs leading-5 text-gray-500">
                    <strong className="font-semibold text-gray-600">إخلاء المسؤولية الطبية:</strong> التقييم ده بيقدّر مستوى الخطر لأغراض التوعية وتقديم المعلومات فقط. مش تشخيص طبي، ومش بديل عن استشارة الطبيب أو التشخيص أو العلاج المتخصص. لازم تستشير متخصص مؤهل في الرعاية الصحية بخصوص صحة الكلى.
                </p>
            </main>
        </div>
    )
}