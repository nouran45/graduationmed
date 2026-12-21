
"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronLeft, Droplets, AlertTriangle, CheckCircle, Clock, BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Logo } from "@/components/logo";

interface AnemiaApiResult {
  success?: boolean;
  prediction?: number;
  has_anemia?: boolean;
  confidence?: number;               // 0..1 or 0..100
  probability_no_anemia?: number;    // 0..1 or 0..100
  probability_anemia?: number;       // 0..1 or 0..100
  risk_level?: string;
  disease?: string;
  diagnosis?: string;
  anemia_type?: string;
  message?: string;
}

const normalizePercent = (v: unknown): number | undefined => {
  const n = Number(v);
  if (!Number.isFinite(n)) return undefined;
  return n <= 1 ? n * 100 : n;
};

export default function AnemiaResults() {
  const router = useRouter();
  const [results, setResults] = useState<AnemiaApiResult | null>(null);

  useEffect(() => {
    const raw = sessionStorage.getItem("anemiaResults");
    if (!raw) {
      router.push("/anemia-prediction");
      return;
    }
    try {
      const parsed = JSON.parse(raw) as AnemiaApiResult;

      // توحيد القيم الرقمية وتحويلها لنسب مئوية
      const confidence = normalizePercent(parsed.confidence);
      const probAnemia = normalizePercent(parsed.probability_anemia);
      const probNoAnemia = normalizePercent(parsed.probability_no_anemia);

      setResults({
        ...parsed,
        ...(confidence !== undefined ? { confidence } : {}),
        ...(probAnemia !== undefined ? { probability_anemia: probAnemia } : {}),
        ...(probNoAnemia !== undefined ? { probability_no_anemia: probNoAnemia } : {}),
      });
    } catch {
      router.push("/anemia-prediction");
    }
  }, [router]);

  const { riskLabel, riskColorClass, riskIcon } = useMemo(() => {
    if (!results) {
      return {
        riskLabel: "غير محدد",
        riskColorClass: "text-gray-600",
        riskIcon: <Clock className="h-8 w-8 text-gray-600" />,
      };
    }

    const level = results.risk_level?.toLowerCase();

    let label = results.risk_level || "غير محدد";
    let color = "text-gray-600";
    let icon = <Clock className="h-8 w-8 text-gray-600" />;

    if (level === "low") {
      label = "منخفض";
      color = "text-green-600";
      icon = <CheckCircle className="h-8 w-8 text-green-600" />;
    } else if (level === "moderate") {
      label = "متوسط";
      color = "text-yellow-600";
      icon = <AlertTriangle className="h-8 w-8 text-yellow-600" />;
    } else if (level === "high") {
      label = "مرتفع";
      color = "text-red-600";
      icon = <AlertTriangle className="h-8 w-8 text-red-600" />;
    } else if (!results.risk_level) {
      // تحديد مستوى الخطورة بشكل مبدئي لو الـ backend لم يُرجع قيمة risk_level
      // لو has_anemia = true → مرتفع، ولو احتمال الأنيميا >= 50 → متوسط، غير كده منخفض.
      const pa = Number(results.probability_anemia ?? 0);
      if (results.has_anemia) {
        label = "مرتفع";
        color = "text-red-600";
        icon = <AlertTriangle className="h-8 w-8 text-red-600" />;
      } else if (pa >= 50) {
        label = "متوسط";
        color = "text-yellow-600";
        icon = <AlertTriangle className="h-8 w-8 text-yellow-600" />;
      } else {
        label = "منخفض";
        color = "text-green-600";
        icon = <CheckCircle className="h-8 w-8 text-green-600" />;
      }
    }

    return { riskLabel: label, riskColorClass: color, riskIcon: icon };
  }, [results]);

  if (!results) {
    return <div className="min-h-screen bg-muted flex items-center justify-center">جاري تحميل النتائج...</div>;
  }

  const confidenceDisplay = (results.confidence ?? 0).toFixed(1);
  const probAnemiaPct = (results.probability_anemia ?? 0).toFixed(1);
  const probNoAnemiaPct = (results.probability_no_anemia ?? 0).toFixed(1);

  return (
    <div className="min-h-screen bg-muted">
      <header className="bg-white border-b border-gray-200 sticky top-0 z-50">
        <div className="bg-primary py-2">
          <div className="container flex justify-between items-center">
            <div className="flex items-center gap-2 text-white text-sm">
              <span>دعم المرضى: (800) 555-1234</span>
            </div>
            <div className="flex items-center gap-4">
              <div id="auth-links">
                <Link href="/login" className="text-white text-sm hover:underline">
                  بوابة المرضى
                </Link>
              </div>
              <div id="user-links" className="hidden">
                <Link href="/dashboard" className="text-white text-sm hover:underline">
                  لوحة التحكم
                </Link>
              </div>
              <Link href="/about" className="text-white text-sm hover:underline">
                من نحن
              </Link>
              <Link href="/contact" className="text-white text-sm hover:underline">
                تواصل معنا
              </Link>
            </div>
          </div>
        </div>
        <div className="container py-4">
          <div className="flex justify-between items-center">
            <Logo />
            <div className="flex items-center gap-4">
              <Link href="/anemia-prediction" className="flex items-center gap-2 text-secondary hover:text-primary transition-colors">
                <ChevronLeft className="h-4 w-4" />
                <span>الرجوع لتقييم الأنيميا</span>
              </Link>
            </div>
          </div>
        </div>
      </header>

      <div className="container max-w-4xl py-8">
        <div className="flex flex-col items-center text-center mb-8">
          <div className="bg-blue-100 p-4 rounded-full mb-4">
            <Droplets className="h-12 w-12 text-primary" />
          </div>
          <h1 className="text-3xl font-bold text-secondary mb-4">نتائج تحليل صورة الدم الكاملة</h1>
          <p className="text-gray-600">بناءً على تحليل مؤشرات صورة الدم اللي أدخلتها</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
          <Card className="border-0 shadow-md">
            <CardContent className="p-6 text-center">
              <div className="flex justify-center mb-4">{riskIcon}</div>
              <h3 className={`text - 2xl font - bold mb - 2 ${ riskColorClass } `}>{riskLabel}</h3>
              <p className="text-gray-600">مستوى احتمالية الإصابة بالأنيميا</p>
            </CardContent>
          </Card>

          <Card className="border-0 shadow-md">
            <CardContent className="p-6 text-center">
              <div className="text-3xl font-bold text-primary mb-2">{confidenceDisplay}%</div>
              <h3 className="text-lg font-semibold mb-2">درجة الثقة</h3>
              <p className="text-gray-600">مدى ثقة النموذج في نتيجة التحليل</p>
            </CardContent>
          </Card>

          <Card className="border-0 shadow-md">
            <CardContent className="p-6 text-center">
              <div className="text-3xl font-bold text-primary mb-2">
                {results.has_anemia ? "تم رصدها" : "لم يتم رصدها"}
              </div>
              <h3 className="text-lg font-semibold mb-2">حالة الأنيميا</h3>
              <p className="text-gray-600">نتيجة الفحص</p>
            </CardContent>
          </Card>
        </div>

        {/* تفاصيل الاحتمالات */}
        <Card className="border-0 shadow-md mb-6">
          <CardContent className="p-6">
            <h2 className="text-xl font-bold text-secondary mb-4">تفاصيل نسب الاحتمالات</h2>
            <div className="grid grid-cols-2 gap-4">
              <div className="text-center p-4 bg-red-50 rounded-lg">
                <div className="text-2xl font-bold text-red-600">{probAnemiaPct}%</div>
                <div className="text-sm text-gray-600">احتمالية الإصابة بالأنيميا</div>
              </div>
              <div className="text-center p-4 bg-green-50 rounded-lg">
                <div className="text-2xl font-bold text-green-600">{probNoAnemiaPct}%</div>
                <div className="text-sm text-gray-600">احتمالية عدم الإصابة بالأنيميا</div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-0 shadow-md mb-6">
          <CardContent className="p-6">
            <h2 className="text-xl font-bold text-secondary mb-4 flex items-center">
              <BookOpen className="h-5 w-5 mr-2" />
              ملخص تحليل الدم
            </h2>
            <p className="text-gray-700 mb-4">{results.diagnosis || results.message || "لا تتوفر نتيجة تشخيصية"}</p>
            <p className="text-gray-700">
              <strong>الحالة:</strong> {results.disease || results.anemia_type || "غير محددة"}
            </p>

            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mt-4">
              <h3 className="font-semibold text-blue-800 mb-2">إزاي تفهم نتائجك؟</h3>
              <p className="text-blue-700 text-sm">
                التحليل ده بيقيّم مجموعة من المؤشرات الأساسية في صورة الدم الكاملة (CBC)، ومنها
                الهيموجلوبين، وMCH (متوسط كمية الهيموجلوبين في كرية الدم الحمراء)، وMCHC (متوسط
                تركيز الهيموجلوبين داخل كريات الدم الحمراء)، وMCV (متوسط حجم كريات الدم الحمراء).
                المؤشرات دي بتساعد في تحديد أنواع الأنيميا المحتملة وتوضيح الخطوات الطبية المناسبة
                اللي ممكن تحتاجها بعد كده.
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-0 shadow-md">
          <CardContent className="p-6">
            <h2 className="text-xl font-bold text-secondary mb-4">التوصيات الطبية والخطوات التالية</h2>
            <ul className="space-y-3">
              {results.has_anemia ? (
                <>
                  <li className="flex items-start">
                    <CheckCircle className="h-5 w-5 text-green-600 mr-3 mt-0.5 flex-shrink-0" />
                    <span className="text-gray-700">استشر طبيب أمراض دم لإجراء تقييم طبي شامل.</span>
                  </li>
                  <li className="flex items-start">
                    <CheckCircle className="h-5 w-5 text-green-600 mr-3 mt-0.5 flex-shrink-0" />
                    <span className="text-gray-700">اهتم بتناول الأطعمة الغنية بالحديد، زي اللحوم الحمراء والخضروات الورقية والبقوليات.</span>
                  </li>
                  <li className="flex items-start">
                    <CheckCircle className="h-5 w-5 text-green-600 mr-3 mt-0.5 flex-shrink-0" />
                    <span className="text-gray-700">ممكن تحتاج لمكملات الحديد، لكن لازم تكون تحت إشراف طبي.</span>
                  </li>
                  <li className="flex items-start">
                    <CheckCircle className="h-5 w-5 text-green-600 mr-3 mt-0.5 flex-shrink-0" />
                    <span className="text-gray-700">حدّد موعد لإعادة تحاليل الدم خلال شهرين إلى 3 شهور حسب توجيهات الطبيب.</span>
                  </li>
                </>
              ) : (
                <>
                  <li className="flex items-start">
                    <CheckCircle className="h-5 w-5 text-green-600 mr-3 mt-0.5 flex-shrink-0" />
                    <span className="text-gray-700">استمر في اتباع نظام غذائي متوازن وغني بالحديد.</span>
                  </li>
                  <li className="flex items-start">
                    <CheckCircle className="h-5 w-5 text-green-600 mr-3 mt-0.5 flex-shrink-0" />
                    <span className="text-gray-700">احرص على إجراء فحوصات دورية للاطمئنان على صحتك مرة كل سنة.</span>
                  </li>
                  <li className="flex items-start">
                    <CheckCircle className="h-5 w-5 text-green-600 mr-3 mt-0.5 flex-shrink-0" />
                    <span className="text-gray-700">تابع مؤشرات الدم ضمن فحوصاتك الطبية الدورية.</span>
                  </li>
                </>
              )}
            </ul>
          </CardContent>
        </Card>

        <div className="flex justify-center gap-4 mt-8">
          <Button asChild className="bg-primary text-white hover:bg-primary/90">
            <Link href="/services">الرجوع للخدمات</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/contact">استشارة طبيب أمراض دم</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/anemia-prediction">إجراء تحليل جديد</Link>
          </Button>
        </div>

        <div className="mt-6 text-center">
          <p className="text-xs text-gray-500 max-w-[700px] mx-auto">
            <strong>تنويه طبي:</strong> التحليل ده بيعتمد على التفسير الطبي المعتاد لمؤشرات صورة الدم
            الكاملة، ومش بديل عن التقييم الطبي المتخصص. النطاقات المرجعية للتحاليل ممكن تختلف من معمل
            للتاني. احرص دايمًا على استشارة متخصص رعاية صحية للحصول على تشخيص وعلاج دقيقين.
          </p>
        </div>
      </div>
    </div>
  );
}
