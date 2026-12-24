
'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Droplets,
  HeartPulse,
  Info,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';

import MediPet from '@/components/patient-dashboard/MediPet';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
} from '@/components/ui/card';
import { SiteHeader } from '@/components/site-header';
import { PageHero } from '@/components/page-hero';
import { useLanguage } from '@/lib/i18n';

type AnemiaFormData = {
  gender: string;
  hemoglobin: string;
  mch: string;
  mchc: string;
  mcv: string;
};

type AnemiaApiResult = {
  success?: boolean;
  prediction?: number | string | boolean;
  has_anemia?: boolean;
  confidence?: number;
  probability_no_anemia?: number;
  probability_anemia?: number;
  risk_level?: string;
  disease?: string;
  diagnosis?: string;
  anemia_type?: string;
  message?: string;
  [key: string]: unknown;
};

type StoredAssessment = {
  result: AnemiaApiResult;
  formData: AnemiaFormData;
};

const STORAGE_KEY = 'anemia_assessment_result';

function normalizePercent(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }

  const percentage =
    value >= 0 && value <= 1 ? value * 100 : value;

  return Math.min(100, Math.max(0, percentage));
}

function getHasAnemia(result: AnemiaApiResult): boolean | null {
  if (typeof result.has_anemia === 'boolean') {
    return result.has_anemia;
  }

  if (typeof result.prediction === 'boolean') {
    return result.prediction;
  }

  if (typeof result.prediction === 'number') {
    return result.prediction === 1;
  }

  if (typeof result.prediction === 'string') {
    const value = result.prediction.toLowerCase().trim();

    if (['1', 'true', 'anemia', 'positive', 'yes'].includes(value)) {
      return true;
    }

    if (
      ['0', 'false', 'no anemia', 'negative', 'no'].includes(value)
    ) {
      return false;
    }
  }

  return null;
}

function getRiskDetails(result: AnemiaApiResult, t: (text: string) => string) {
  const probability = normalizePercent(result.probability_anemia);
  const hasAnemia = getHasAnemia(result);
  const risk = String(result.risk_level ?? '').toLowerCase();

  if (
    risk.includes('high') ||
    risk.includes(t('مرتفع')) ||
    risk.includes(t('عالي')) ||
    (probability !== null && probability >= 70)
  ) {
    return {
      title: t('مؤشر احتمالية الأنيميا مرتفع'),
      shortTitle: t('مرتفع'),
      description:
        t('النتيجة بتشير إلى أهمية مراجعة الطبيب لمناقشة نتائج صورة الدم وتحديد إذا كنت محتاج فحوصات إضافية.'),
      interpretation:
        t('النموذج أعطى مؤشرًا مرتفعًا لاحتمالية الأنيميا. ده تقييم مبدئي، مش تشخيص نهائي، ولازم يتراجع مع الطبيب وباقي نتائج صورة الدم.'),
      color: 'text-red-700',
      background: 'bg-red-50',
      border: 'border-red-200',
      icon: AlertCircle,
    };
  }

  if (
    risk.includes('moderate') ||
    risk.includes('medium') ||
    risk.includes(t('متوسط')) ||
    (probability !== null && probability >= 40)
  ) {
    return {
      title: t('مؤشر احتمالية الأنيميا متوسط'),
      shortTitle: t('متوسط'),
      description:
        t('بعض المؤشرات محتاجة اهتمام ومراجعة في سياق باقي نتائج التحليل.'),
      interpretation:
        t('النتيجة بتوضح وجود مؤشرات تستحق المراجعة. يُفضّل مناقشة تحليل CBC مع طبيبك، خصوصًا لو عندك أعراض زي التعب أو الدوخة أو ضيق النفس.'),
      color: 'text-amber-700',
      background: 'bg-amber-50',
      border: 'border-amber-200',
      icon: Activity,
    };
  }

  if (
    risk.includes('low') ||
    risk.includes(t('منخفض')) ||
    risk.includes(t('مطمئن')) ||
    (probability !== null && probability < 40)
  ) {
    return {
      title: t('مؤشر التقييم مطمئن'),
      shortTitle: t('منخفض'),
      description:
        t('النتيجة ضمن النطاق الأقل حسب تصنيف النموذج.'),
      interpretation:
        t('المؤشرات المدخلة مرتبطة بدرجة تقييم أقل في الفحص ده. لكن النتيجة وحدها مش كافية لاستبعاد الأنيميا بشكل مؤكد، خصوصًا لو عندك أعراض.'),
      color: 'text-emerald-700',
      background: 'bg-emerald-50',
      border: 'border-emerald-200',
      icon: CheckCircle2,
    };
  }

  if (hasAnemia === true) {
    return {
      title: t('المؤشرات قد تكون مرتبطة بالأنيميا'),
      shortTitle: t('يحتاج متابعة'),
      description:
        t('نتيجة النموذج تشير إلى وجود مؤشرات تستحق المراجعة الطبية.'),
      interpretation:
        t('نتيجة الفحص تشير إلى احتمال وجود أنيميا. راجع الطبيب لتقييم صورة الدم كاملة وتحديد السبب المحتمل.'),
      color: 'text-red-700',
      background: 'bg-red-50',
      border: 'border-red-200',
      icon: AlertCircle,
    };
  }

  if (hasAnemia === false) {
    return {
      title: t('مؤشر التقييم مطمئن'),
      shortTitle: t('منخفض'),
      description:
        t('النموذج لم يكتشف مؤشرًا إيجابيًا للأنيميا في البيانات المدخلة.'),
      interpretation:
        t('النتيجة مطمئنة حسب البيانات اللي تم إدخالها، لكنها لا تستبعد الأنيميا بشكل كامل ولا تغني عن مراجعة الطبيب عند وجود أعراض.'),
      color: 'text-emerald-700',
      background: 'bg-emerald-50',
      border: 'border-emerald-200',
      icon: CheckCircle2,
    };
  }

  return null;
}

function SectionCard({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: React.ElementType;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="rounded-2xl border shadow-sm">
      <CardContent className="p-5 sm:p-7">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-blue-50 p-3 text-blue-800">
            <Icon className="h-6 w-6" />
          </div>

          <div>
            <h3 className="text-lg font-semibold text-[#002855]">
              {title}
            </h3>
            {description && (
              <p className="mt-1 text-sm leading-6 text-slate-600">
                {description}
              </p>
            )}
          </div>
        </div>

        <div className="mt-5">{children}</div>
      </CardContent>
    </Card>
  );
}

function AssessmentMeter({
  percentage,
  category,
  t,
}: {
  percentage: number;
  category: NonNullable<ReturnType<typeof getRiskDetails>>;
  t: (text: string) => string;
}) {
  const Icon = category.icon;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">{t('نسبة احتمالية الأنيميا حسب النموذج')}</p>

          <div className="mt-2 flex items-baseline gap-2">
            <span
              className="text-5xl font-bold tracking-tight text-[#002855]"
              dir="ltr"
            >
              {percentage.toFixed(1)}%
            </span>
            <span className="text-sm text-slate-500">{t('تقدير النموذج')}</span>
          </div>
        </div>

        <div
          className={`flex items-center gap-2 self-start rounded-full border px-4 py-2 text-sm font-semibold ${category.background} ${category.border} ${category.color}`}
        >
          <Icon className="h-5 w-5" />
          {category.shortTitle}
        </div>
      </div>

      <div className="mt-7">
        <div className="relative h-4 overflow-hidden rounded-full bg-slate-100">
          <div
            className="absolute inset-y-0 right-0 rounded-full bg-gradient-to-l from-emerald-500 via-amber-400 to-red-500 transition-all duration-700"
            style={{ width: `${percentage}%` }}
          />
        </div>

        <div className="mt-3 grid grid-cols-3 text-center text-xs font-medium text-slate-500">
          <span>{t('أقل')}</span>
          <span>{t('متوسط')}</span>
          <span>{t('أعلى')}</span>
        </div>
      </div>

      <div className="mt-5 flex items-start gap-2 rounded-xl bg-blue-50 p-3 text-xs leading-5 text-blue-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          {t('النسبة دي تقدير صادر عن النموذج بناءً على البيانات المدخلة،')}
          {t('وليست احتمالًا طبيًا مؤكدًا أو تشخيصًا.')}
        </p>
      </div>
    </div>
  );
}

function ResultDetails({
  result,
  formData,
  t,
}: {
  result: AnemiaApiResult;
  formData: AnemiaFormData;
  t: (text: string) => string;
}) {
  const category = getRiskDetails(result, t);
  const probability = normalizePercent(result.probability_anemia);
  const noAnemiaProbability = normalizePercent(
    result.probability_no_anemia,
  );
  const confidence = normalizePercent(result.confidence);
  const hasAnemia = getHasAnemia(result);
  const CategoryIcon = category?.icon;

  const recommendations = [
    {
      title: t('راجع طبيبك لمناقشة نتيجة صورة الدم'),
      description:
        t('اعرض تقرير CBC كامل على الطبيب، مش القيم الأربعة بس، علشان يراجع عدد كريات الدم ومؤشراتها وباقي النتائج مع الأعراض والتاريخ الصحي.'),
      priority: t('متابعة طبية'),
    },
    {
      title: t('اسأل الطبيب عن الفحوصات المكملة عند الحاجة'),
      description:
        t('حسب نتيجة CBC والأعراض، الطبيب ممكن يطلب فحوصات زي Ferritin ومخزون الحديد، أو فيتامين B12 وحمض الفوليك، لتحديد السبب المحتمل.'),
      priority: t('فحوصات'),
    },
    {
      title: t('اهتم بالتغذية المتوازنة'),
      description:
        t('احرص على تناول وجبات متنوعة تحتوي على مصادر الحديد والبروتين والخضروات. التغذية مهمة للصحة، لكنها مش بديل عن تحديد سبب الأنيميا وعلاجها.'),
      priority: t('نمط الحياة'),
    },
    {
      title: t('ما تبدأش مكملات من نفسك'),
      description:
        t('مش كل أنواع الأنيميا سببها نقص الحديد. ما تبدأش مكملات الحديد أو الفيتامينات إلا بعد تقييم الطبيب وتحديد احتياجك.'),
      priority: t('معلومة مهمة'),
    },
  ];

  return (
    <div className="space-y-5">
      <Card className="overflow-hidden rounded-2xl border shadow-sm">
        <CardContent className="p-5 sm:p-7">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <MediPet pose="caring" size={92} />

            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-slate-500">{t('نتيجة تقييمك الصحي')}</p>

              <h2 className="mt-1 text-2xl font-bold text-[#002855]">
                {category?.title ?? t('تم استلام نتيجة التحليل')}
              </h2>

              <p className="mt-2 text-sm leading-6 text-slate-600">
                {category?.description ??
                  t('تم استلام نتيجة التحليل. راجع التفاصيل التالية وناقشها مع الطبيب.')}
              </p>
            </div>
          </div>

          {probability !== null && category && (
            <div className="mt-6">
              <AssessmentMeter
                percentage={probability}
                category={category}
                t={t}
              />
            </div>
          )}

          {category && CategoryIcon && (
            <div
              className={`mt-5 rounded-xl border p-4 ${category.background} ${category.border}`}
            >
              <div className="flex items-start gap-3">
                <CategoryIcon
                  className={`mt-0.5 h-5 w-5 shrink-0 ${category.color}`}
                />
                <div>
                  <h3 className={`font-semibold ${category.color}`}>{t('إيه معنى النتيجة دي؟')}</h3>
                  <p className="mt-1 text-sm leading-6 text-slate-700">
                    {category.interpretation}
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 p-4">
              <p className="text-sm text-slate-500">{t('نتيجة التصنيف')}</p>
              <p className="mt-1 text-lg font-bold text-[#002855]">
                {hasAnemia === null
                  ? t('غير محددة')
                  : hasAnemia
                    ? t('مؤشر إيجابي للأنيميا')
                    : t('مؤشر سلبي للأنيميا')}
              </p>
            </div>

            {confidence !== null && (
              <div className="rounded-xl border border-slate-200 p-4">
                <p className="text-sm text-slate-500">{t('ثقة النموذج')}</p>
                <p
                  className="mt-1 text-lg font-bold text-[#002855]"
                  dir="ltr"
                >
                  {confidence.toFixed(1)}%
                </p>
              </div>
            )}

            {probability !== null && (
              <div className="rounded-xl border border-red-100 bg-red-50 p-4">
                <p className="text-sm text-red-700">{t('احتمالية الأنيميا حسب النموذج')}</p>
                <p className="mt-1 text-lg font-bold text-red-800" dir="ltr">
                  {probability.toFixed(1)}%
                </p>
              </div>
            )}

            {noAnemiaProbability !== null && (
              <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-4">
                <p className="text-sm text-emerald-700">{t('احتمالية عدم الأنيميا حسب النموذج')}</p>
                <p
                  className="mt-1 text-lg font-bold text-emerald-800"
                  dir="ltr"
                >
                  {noAnemiaProbability.toFixed(1)}%
                </p>
              </div>
            )}
          </div>

          {(result.anemia_type || result.diagnosis || result.disease) && (
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <h3 className="font-semibold text-[#002855]">{t('تفاصيل إضافية من نتيجة النموذج')}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-700">
                {String(
                  result.anemia_type ??
                  result.diagnosis ??
                  result.disease,
                )}
              </p>
            </div>
          )}

          {result.message && (
            <p className="mt-4 rounded-xl bg-blue-50 p-4 text-sm leading-6 text-blue-900">
              {String(result.message)}
            </p>
          )}
        </CardContent>
      </Card>

      <SectionCard
        icon={Droplets}
        title={t('نتائج تحليل الدم اللي أدخلتها')}
        description={t('القيم دي هي البيانات المستخدمة في التقييم.')}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            {
              label: t('النوع'),
              value: formData.gender === 'male' ? t('ذكر') : t('أنثى'),
              unit: '',
            },
            {
              label: 'Hemoglobin',
              value: formData.hemoglobin,
              unit: 'g/L',
            },
            { label: 'MCH', value: formData.mch, unit: 'pg' },
            { label: 'MCHC', value: formData.mchc, unit: 'g/dL' },
            { label: 'MCV', value: formData.mcv, unit: 'fL' },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-xl border border-slate-200 bg-white p-4"
            >
              <p className="text-sm text-slate-500">{item.label}</p>
              <p className="mt-1 text-xl font-bold text-[#002855]" dir="ltr">
                {item.value} {item.unit}
              </p>
            </div>
          ))}
        </div>
      </SectionCard>

      <SectionCard
        icon={ClipboardCheck}
        title={t('الخطوات اللي بننصحك تبدأ بيها')}
        description={t('إرشادات عامة تساعدك تعرف الخطوة المناسبة بعد ظهور النتيجة.')}
      >
        <div className="space-y-3">
          {recommendations.map((item) => (
            <div
              key={item.title}
              className="rounded-xl border border-slate-200 bg-white p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-semibold text-[#002855]">
                  {item.title}
                </h4>
                <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-800">
                  {item.priority}
                </span>
              </div>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                {item.description}
              </p>
            </div>
          ))}
        </div>
      </SectionCard>

      <SectionCard
        icon={HeartPulse}
        title={t('أعراض مهم ما تتجاهلهاش')}
        description={t('بعض الأعراض ممكن تكون مرتبطة بالأنيميا، لكنها ممكن تحصل لأسباب صحية مختلفة.')}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            t('التعب والإرهاق المستمر'),
            t('الدوخة أو الصداع المتكرر'),
            t('شحوب البشرة'),
            t('ضيق النفس مع المجهود'),
            t('خفقان القلب'),
            t('برودة اليدين والقدمين'),
          ].map((symptom) => (
            <div
              key={symptom}
              className="flex items-center gap-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-700"
            >
              <Info className="h-4 w-4 shrink-0 text-blue-700" />
              {symptom}
            </div>
          ))}
        </div>

        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4">
          <h4 className="font-semibold text-red-900">{t('إمتى لازم تطلب رعاية طبية عاجلة؟')}</h4>
          <p className="mt-1 text-sm leading-6 text-red-800">
            {t('لو عندك ضيق شديد في التنفس، أو ألم في الصدر، أو إغماء، أو نزيف')}
            {t('واضح، اطلب رعاية طبية عاجلة بدلًا من الاعتماد على التقييم الإلكتروني.')}
          </p>
        </div>
      </SectionCard>

      <SectionCard
        icon={Stethoscope}
        title={t('إزاي تتأكد من سبب الأنيميا؟')}
        description={t('تحليل CBC بيساعد في اكتشاف أنماط مختلفة، لكن تحديد السبب ممكن يحتاج فحوصات إضافية حسب تقييم الطبيب.')}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-200 p-4">
            <h4 className="font-semibold text-[#002855]">{t('Ferritin ومخزون الحديد')}</h4>
            <p className="mt-2 text-sm leading-6 text-slate-600">{t('ممكن يساعد في تقييم مخزون الحديد بالجسم، خصوصًا لو الطبيب شاكك في نقص الحديد.')}</p>
          </div>

          <div className="rounded-xl border border-slate-200 p-4">
            <h4 className="font-semibold text-[#002855]">{t('فيتامين B12 وحمض الفوليك')}</h4>
            <p className="mt-2 text-sm leading-6 text-slate-600">{t('ممكن الطبيب يطلب قياسهم لو نمط صورة الدم أو الأعراض بتشير لاحتمال وجود نقص في أي منهم.')}</p>
          </div>
        </div>
      </SectionCard>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-slate-600" />
          <div>
            <h4 className="font-semibold text-slate-800">{t('معلومات طبية مهمة')}</h4>
            <p className="mt-1 text-sm leading-6 text-slate-600">
              {t('التقييم ده أداة فحص مبدئي بتعتمد على نموذج ذكاء اصطناعي،')}
              {t('والغرض منه تقديم مؤشر مساعد لفهم بعض نتائج صورة الدم. مش')}
              {t('تشخيص طبي، ومش بديل عن مراجعة الطبيب أو التحاليل الإضافية.')}
              {t('ما تبدأش أو توقف أي دواء أو مكمل غذائي بناءً على النتيجة دي.')}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AnemiaResultsPage() {
  const { t } = useLanguage()
  const [assessment, setAssessment] = useState<StoredAssessment | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    try {
      const stored = sessionStorage.getItem(STORAGE_KEY);

      if (!stored) {
        setAssessment(null);
        return;
      }

      const parsed = JSON.parse(stored) as StoredAssessment;

      if (!parsed?.result || !parsed?.formData) {
        setAssessment(null);
        return;
      }

      setAssessment(parsed);
    } catch (error) {
      console.error('Unable to load anemia result:', error);
      setAssessment(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleNewTest = () => {
    sessionStorage.removeItem(STORAGE_KEY);
    window.location.href = '/anemia-prediction';
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-muted/40">
        <SiteHeader activeHref="/lab-assessments" />
        <div className="container mx-auto flex min-h-[60vh] items-center justify-center px-4">
          <div className="text-center">
            <MediPet pose="thinking" size={80} />
            <p className="mt-4 font-medium text-[#002855]">{t('بنجهز نتيجة تقييمك...')}</p>
          </div>
        </div>
      </div>
    );
  }

  if (!assessment) {
    return (
      <div className="min-h-screen bg-muted/40">
        <SiteHeader activeHref="/lab-assessments" />

        <main className="container mx-auto max-w-3xl px-4 py-16">
          <Card className="rounded-2xl border shadow-sm">
            <CardContent className="p-8 text-center">
              <MediPet pose="thinking" size={92} />

              <h1 className="mt-4 text-2xl font-bold text-[#002855]">{t('مفيش نتيجة متاحة حاليًا')}</h1>

              <p className="mt-3 text-sm leading-6 text-slate-600">{t('ابدأ تقييم الأنيميا الأول علشان نقدر نعرض نتيجة التحليل هنا.')}</p>

              <Button asChild className="mt-6 gap-2">
                <Link href="/anemia-prediction">{t('ابدأ تقييم الأنيميا')}<ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </CardContent>
          </Card>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-muted/40">
      <SiteHeader activeHref="/lab-assessments" />

      <PageHero
        crumbs={[
          { label: t('الرئيسية'), href: '/' },
          { label: t('التقييمات المعملية'), href: '/lab-assessments' },
          { label: t('تقييم احتمالية الإصابة بالأنيميا'), href: '/anemia-prediction' },
          { label: t('نتيجة التقييم') },
        ]}
        badge={t('نتيجة الفحص المبدئي')}
        title={t('نتيجة تقييم الأنيميا')}
        description={t('راجع نتيجة التقييم والمؤشرات اللي أدخلتها، واعرف الخطوات المقترحة لمتابعة صحتك.')}
        highlights={[
          t('ملخص نتيجة التقييم'),
          t('مراجعة قيم صورة الدم'),
          t('إرشادات للمتابعة الصحية'),
        ]}
      />

      <main className="container mx-auto max-w-5xl space-y-6 px-4 py-10">
        <ResultDetails
          result={assessment.result}
          formData={assessment.formData}
          t={t}
        />

        <div className="flex flex-col gap-3 sm:flex-row sm:justify-between">
          <Button
            type="button"
            onClick={handleNewTest}
            className="gap-2 bg-primary text-white hover:bg-primary/90"
          >
            <RefreshCw className="h-4 w-4" />{t('إجراء تقييم جديد')}</Button>

          <Button asChild variant="outline" className="gap-2">
            <Link href="/lab-assessments">{t('العودة للتقييمات المعملية')}<ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        </div>

        <p className="mx-auto max-w-3xl text-center text-xs leading-5 text-gray-500">
          {t("This assessment provides health insights and does not replace professional medical advice.")}
        </p>
      </main>
    </div>
  );
}
