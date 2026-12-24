
'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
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
  Lock,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';

import MediPet from '@/components/patient-dashboard/MediPet';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { SiteHeader } from '@/components/site-header';
import { PageHero } from '@/components/page-hero';
import { useLanguage } from '@/lib/i18n';

type AnemiaApiResult = {
  success?: boolean;
  prediction?: number | string;
  has_anemia?: boolean;
  confidence?: number;
  probability_no_anemia?: number;
  probability_anemia?: number;
  risk_level?: string;
  disease?: string;
  diagnosis?: string;
  anemia_type?: string;
  message?: string;
  id?: string | number;
  [key: string]: unknown;
};

type AnemiaFormData = {
  gender: string;
  hemoglobin: string;
  mch: string;
  mchc: string;
  mcv: string;
};

const inputClass =
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-secondary shadow-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10 disabled:cursor-not-allowed disabled:bg-gray-100';

const BEFORE_YOU_BEGIN = [
  'Prepare your recent complete blood count (CBC) report.',
  'Use results from a recent test, preferably from the past few months.',
  'Enter values exactly as they appear on the report.',
  'Check that the units in your report match the units shown in each field.',
];

const REFERENCE_RANGES = [
  {
    label: 'Hemoglobin (Hemoglobin)',
    range: 'Men 130–170 g/L · Women 120–150 g/L',
  },
  { label: 'MCH', range: '27–31 pg' },
  { label: 'MCHC', range: '32–36 g/dL' },
  { label: 'MCV', range: '80–100 fL' },
];

const initialFormData: AnemiaFormData = {
  gender: '',
  hemoglobin: '',
  mch: '',
  mchc: '',
  mcv: '',
};

function Field({
  id,
  label,
  hint,
  children,
}: {
  id: string;
  label: string;
  hint: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label
        htmlFor={id}
        className="mb-1.5 block text-sm font-medium text-secondary"
      >
        {label}
      </label>
      {children}
      <p className="mt-1.5 text-xs leading-5 text-gray-500">{hint}</p>
    </div>
  );
}

function normalizePercent(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;

  const percentage = value >= 0 && value <= 1 ? value * 100 : value;

  return Math.min(100, Math.max(0, percentage));
}

function getAnemiaProbability(result: AnemiaApiResult): number | null {
  return normalizePercent(result.probability_anemia);
}

function getNoAnemiaProbability(result: AnemiaApiResult): number | null {
  return normalizePercent(result.probability_no_anemia);
}

function getHasAnemia(result: AnemiaApiResult): boolean | null {
  if (typeof result.has_anemia === 'boolean') {
    return result.has_anemia;
  }

  if (typeof result.prediction === 'number') {
    return result.prediction === 1;
  }

  if (typeof result.prediction === 'string') {
    const prediction = result.prediction.toLowerCase().trim();

    if (['1', 'true', 'anemia', 'positive', 'yes'].includes(prediction)) {
      return true;
    }

    if (
      ['0', 'false', 'no anemia', 'negative', 'no'].includes(prediction)
    ) {
      return false;
    }
  }

  return null;
}

function getRiskDetails(result: AnemiaApiResult, t: (text: string) => string) {
  const probability = getAnemiaProbability(result);
  const hasAnemia = getHasAnemia(result);
  const rawRisk = String(result.risk_level ?? '').toLowerCase();

  if (
    rawRisk.includes('high') ||
    rawRisk.includes(t('مرتفع')) ||
    rawRisk.includes(t('عالي'))
  ) {
    return {
      key: 'high',
      title: t('مؤشر احتمالية الأنيميا مرتفع'),
      shortTitle: t('مرتفع'),
      description:
        t('النتيجة بتشير إلى أهمية مراجعة الطبيب لمناقشة نتائج صورة الدم وتحديد إذا كنت محتاج فحوصات إضافية.'),
      interpretation:
        t('المؤشرات اللي دخلتها أظهرت نمطًا يستحق المتابعة الطبية. الطبيب يقدر يراجع صورة الدم كاملة، والأعراض، والتاريخ الصحي علشان يحدد السبب والخطوات المناسبة.'),
      color: 'text-red-700',
      background: 'bg-red-50',
      border: 'border-red-200',
      icon: AlertCircle,
    };
  }

  if (
    rawRisk.includes('moderate') ||
    rawRisk.includes('medium') ||
    rawRisk.includes(t('متوسط'))
  ) {
    return {
      key: 'moderate',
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
    rawRisk.includes('low') ||
    rawRisk.includes(t('منخفض')) ||
    rawRisk.includes(t('مطمئن'))
  ) {
    return {
      key: 'low',
      title: t('مؤشر التقييم مطمئن'),
      shortTitle: t('منخفض'),
      description:
        t('النتيجة ضمن النطاق الأقل حسب تصنيف النموذج، مع أهمية متابعة صحتك بشكل طبيعي.'),
      interpretation:
        t('المؤشرات اللي دخلتها مرتبطة بدرجة تقييم أقل في الفحص ده. لكن النتيجة وحدها مش كافية لاستبعاد الأنيميا بشكل مؤكد، خصوصًا لو عندك أعراض أو نتائج أخرى غير طبيعية.'),
      color: 'text-emerald-700',
      background: 'bg-emerald-50',
      border: 'border-emerald-200',
      icon: CheckCircle2,
    };
  }

  if (probability !== null) {
    if (probability >= 70) {
      return {
        key: 'high',
        title: t('مؤشر احتمالية الأنيميا مرتفع'),
        shortTitle: t('مرتفع'),
        description:
          t('النتيجة بتشير إلى أهمية مراجعة الطبيب ومناقشة نتائج التحليل.'),
        interpretation:
          t('النموذج أعطى درجة مرتفعة لاحتمالية الأنيميا. ده مؤشر مبدئي، مش تشخيص نهائي، ولازم يتراجع مع الطبيب وباقي نتائج صورة الدم.'),
        color: 'text-red-700',
        background: 'bg-red-50',
        border: 'border-red-200',
        icon: AlertCircle,
      };
    }

    if (probability >= 40) {
      return {
        key: 'moderate',
        title: t('مؤشر احتمالية الأنيميا متوسط'),
        shortTitle: t('متوسط'),
        description: t('النتيجة تستحق المتابعة ومراجعة باقي مؤشرات صورة الدم.'),
        interpretation:
          t('النموذج أعطى درجة متوسطة لاحتمالية الأنيميا. يُفضّل مراجعة الطبيب لوضع النتيجة في سياق الأعراض وباقي التحاليل.'),
        color: 'text-amber-700',
        background: 'bg-amber-50',
        border: 'border-amber-200',
        icon: Activity,
      };
    }

    return {
      key: 'low',
      title: t('مؤشر التقييم مطمئن'),
      shortTitle: t('منخفض'),
      description: t('النتيجة ضمن النطاق الأقل حسب تقدير النموذج.'),
      interpretation:
        t('النموذج أعطى درجة أقل لاحتمالية الأنيميا، لكن ده مش معناه استبعادها بشكل قاطع. لو عندك أعراض مستمرة، راجع طبيبك.'),
      color: 'text-emerald-700',
      background: 'bg-emerald-50',
      border: 'border-emerald-200',
      icon: CheckCircle2,
    };
  }

  if (hasAnemia === true) {
    return {
      key: 'high',
      title: t('المؤشرات قد تكون مرتبطة بالأنيميا'),
      shortTitle: t('يحتاج متابعة'),
      description: t('نتيجة النموذج تشير إلى وجود مؤشرات تستحق المراجعة الطبية.'),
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
      key: 'low',
      title: t('مؤشر التقييم مطمئن'),
      shortTitle: t('منخفض'),
      description: t('النموذج لم يكتشف مؤشرًا إيجابيًا للأنيميا في البيانات المدخلة.'),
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

function getMarkerInterpretation(
  formData: AnemiaFormData,
  t: (text: string) => string,
): { title: string; description: string }[] {
  const hemoglobin = Number(formData.hemoglobin);
  const mch = Number(formData.mch);
  const mchc = Number(formData.mchc);
  const mcv = Number(formData.mcv);

  const items: { title: string; description: string }[] = [];

  const hemoglobinLow =
    formData.gender === 'male'
      ? hemoglobin < 130
      : hemoglobin < 120;

  if (hemoglobinLow) {
    items.push({
      title: t('الهيموجلوبين أقل من النطاق المرجعي المعتاد'),
      description:
        t('انخفاض الهيموجلوبين ممكن يكون مرتبطًا بالأنيميا، لكن تحديد السبب محتاج مراجعة باقي صورة الدم والتقييم الطبي.'),
    });
  } else {
    items.push({
      title: t('الهيموجلوبين'),
      description:
        t('القيمة المدخلة مش أقل من الحد المرجعي المعتاد المذكور هنا. لازم تتفسر مع باقي مؤشرات التحليل والمدى المرجعي الخاص بالمعمل.'),
    });
  }

  if (mcv < 80 && mch < 27) {
    items.push({
      title: t('MCV وMCH أقل من النطاق المعتاد'),
      description:
        t('النمط ده ممكن يظهر في الأنيميا صغيرة الكريات أو ناقصة الصبغة، ومن أسبابه المحتملة نقص الحديد أو حالات أخرى. الطبيب قد يطلب فحوصات إضافية لتحديد السبب.'),
    });
  } else if (mcv > 100) {
    items.push({
      title: t('MCV أعلى من النطاق المعتاد'),
      description:
        t('ارتفاع متوسط حجم كريات الدم الحمراء ممكن يظهر في بعض أنواع الأنيميا كبيرة الكريات، ومنها حالات مرتبطة بنقص فيتامين B12 أو حمض الفوليك، لكن محتاج تقييم طبي.'),
    });
  } else if (mcv >= 80 && mcv <= 100) {
    items.push({
      title: t('MCV ضمن النطاق المرجعي المعتاد'),
      description:
        t('حجم كريات الدم الحمراء ضمن النطاق المعتاد المذكور، وده لا يستبعد وجود أنيميا؛ لأن بعض الحالات ممكن يكون فيها MCV طبيعي.'),
    });
  } else {
    items.push({
      title: t('MCH وMCV'),
      description:
        t('القيم المدخلة محتاجة تتراجع مع التقرير الأصلي والمدى المرجعي الخاص بالمعمل.'),
    });
  }

  if (mchc < 32) {
    items.push({
      title: t('MCHC أقل من النطاق المعتاد'),
      description:
        t('انخفاض تركيز الهيموجلوبين داخل كريات الدم الحمراء ممكن يظهر في بعض أنواع الأنيميا، ويحتاج يتفسر مع باقي المؤشرات.'),
    });
  } else if (mchc > 36) {
    items.push({
      title: t('MCHC أعلى من النطاق المعتاد'),
      description:
        t('ارتفاع القيمة ممكن يكون له أسباب مختلفة، والأفضل مراجعة النتيجة مع الطبيب والتأكد من الوحدات والمدى المرجعي.'),
    });
  } else {
    items.push({
      title: t('MCHC ضمن النطاق المرجعي المعتاد'),
      description:
        t('القيمة ضمن النطاق المرجعي المعتاد المذكور، مع ضرورة تفسيرها بجانب باقي نتائج صورة الدم.'),
    });
  }

  return items;
}

function getRecommendations(
  result: AnemiaApiResult,
  formData: AnemiaFormData,
  t: (text: string) => string,
) {
  const hasAnemia = getHasAnemia(result);
  const probability = getAnemiaProbability(result);
  const hemoglobin = Number(formData.hemoglobin);
  const recommendations: {
    title: string;
    description: string;
    priority: string;
  }[] = [];

  if (hasAnemia === true || (probability !== null && probability >= 40)) {
    recommendations.push({
      title: t('راجع طبيبك لمناقشة نتيجة صورة الدم'),
      description:
        t('اعرض تقرير CBC كامل على الطبيب، مش القيم الأربعة بس، علشان يراجع عدد كريات الدم ومؤشراتها وباقي النتائج مع الأعراض والتاريخ الصحي.'),
      priority: t('متابعة طبية'),
    });
  } else {
    recommendations.push({
      title: t('حافظ على المتابعة الصحية'),
      description:
        t('حتى لو النتيجة مطمئنة، استمر في متابعة صحتك وراجع الطبيب لو عندك تعب مستمر أو دوخة أو أعراض غير معتادة.'),
      priority: t('متابعة'),
    });
  }

  if (hemoglobin < 100) {
    recommendations.push({
      title: t('اهتم بمراجعة مستوى الهيموجلوبين'),
      description:
        t('القيمة المدخلة أقل بوضوح من النطاق المرجعي المعتاد. يُفضّل التواصل مع طبيبك قريبًا لتقييم النتيجة وتحديد مدى الحاجة لفحوصات إضافية.'),
      priority: t('أولوية طبية'),
    });
  }

  recommendations.push({
    title: t('اسأل الطبيب عن الفحوصات المكملة عند الحاجة'),
    description:
      t('حسب نتيجة CBC والأعراض، الطبيب ممكن يطلب فحوصات زي Ferritin ومخزون الحديد، أو فيتامين B12 وحمض الفوليك، لتحديد السبب المحتمل.'),
    priority: t('فحوصات'),
  });

  recommendations.push({
    title: t('اهتم بالتغذية المتوازنة'),
    description:
      t('احرص على تناول وجبات متنوعة تحتوي على مصادر الحديد والبروتين والخضروات. التغذية مهمة للصحة، لكنها مش بديل عن تحديد سبب الأنيميا وعلاجها.'),
    priority: t('نمط الحياة'),
  });

  recommendations.push({
    title: t('ما تبدأش مكملات من نفسك'),
    description:
      t('مش كل أنواع الأنيميا سببها نقص الحديد. ما تبدأش مكملات الحديد أو الفيتامينات إلا بعد تقييم الطبيب وتحديد احتياجك.'),
    priority: t('معلومة مهمة'),
  });

  return recommendations;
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
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">{t('نسبة احتمالية الأنيميا حسب النموذج')}</p>

          <div className="mt-2 flex flex-wrap items-baseline gap-2">
            <span
              className="text-5xl font-bold tracking-tight text-[#002855]"
              dir="ltr"
            >
              {Math.round(percentage)}%
            </span>

            <span className="text-sm text-slate-500">{t('تقدير النموذج')}</span>
          </div>

          <p className="mt-3 text-sm leading-6 text-slate-600">{t('النسبة دي تقدير ناتج عن النموذج، وليست احتمالًا طبيًا مؤكدًا أو تشخيصًا.')}</p>
        </div>

        <div
          className={`flex items-center gap-2 self-start rounded-full border px-4 py-2 text-sm font-semibold ${category.background} ${category.border} ${category.color}`}
        >
          <category.icon className="h-5 w-5" />
          {category.shortTitle}
        </div>
      </div>

      <div className="mt-7">
        <div className="relative h-4 overflow-hidden rounded-full bg-slate-100">
          <div
            className="absolute inset-y-0 right-0 rounded-full bg-gradient-to-l from-emerald-500 via-amber-400 to-red-500 transition-all duration-700"
            style={{ width: `${percentage}%` }}
          />
          <div
            className="absolute -top-1 h-6 w-1 rounded-full bg-[#002855] shadow"
            style={{ right: `calc(${percentage}% - 2px)` }}
          />
        </div>

        <div className="mt-3 grid grid-cols-3 gap-1 text-center text-xs font-medium text-slate-500">
          <span>{t('أقل')}</span>
          <span>{t('متوسط')}</span>
          <span>{t('أعلى')}</span>
        </div>
      </div>

      <div className="mt-5 flex items-start gap-2 rounded-xl bg-blue-50 p-3 text-xs leading-5 text-blue-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          {t('النسبة بتوضح تقدير النموذج بناءً على البيانات المدخلة. ما ينفعش')}
          {t('الاعتماد عليها وحدها لتأكيد أو استبعاد الأنيميا.')}
        </p>
      </div>
    </div>
  );
}

function RecommendationCard({
  title,
  description,
  priority,
  t,
}: {
  title: string;
  description: string;
  priority: string;
  t: (text: string) => string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-semibold text-[#002855]">{title}</h4>
        <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-800">
          {priority}
        </span>
      </div>
      <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
    </div>
  );
}

function ResultDetails({
  result,
  formData,
  onNewTest,
  t,
}: {
  result: AnemiaApiResult;
  formData: AnemiaFormData;
  onNewTest: () => void;
  t: (text: string) => string;
}) {
  const category = getRiskDetails(result, t);
  const probability = getAnemiaProbability(result);
  const noAnemiaProbability = getNoAnemiaProbability(result);
  const confidence = normalizePercent(result.confidence);
  const hasAnemia = getHasAnemia(result);
  const markerDetails = getMarkerInterpretation(formData, t);
  const recommendations = getRecommendations(result, formData, t);
  const CategoryIcon = category?.icon;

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
                  t('تم استلام نتيجة التحليل. راجع التفاصيل التالية، وناقشها مع الطبيب.')}
              </p>
            </div>
          </div>

          {category && CategoryIcon && (
            <>
              {probability !== null && (
                <div className="mt-6">
                  <AssessmentMeter
                    percentage={probability}
                    category={category}
                    t={t}
                  />
                </div>
              )}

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
            </>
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
                <p className="mt-1 text-lg font-bold text-[#002855]" dir="ltr">
                  {confidence.toFixed(1)}%
                </p>
              </div>
            )}

            {probability !== null && noAnemiaProbability !== null && (
              <>
                <div className="rounded-xl border border-red-100 bg-red-50 p-4">
                  <p className="text-sm text-red-700">{t('احتمالية الأنيميا حسب النموذج')}</p>
                  <p className="mt-1 text-lg font-bold text-red-800" dir="ltr">
                    {probability.toFixed(1)}%
                  </p>
                </div>

                <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-4">
                  <p className="text-sm text-emerald-700">{t('احتمالية عدم الأنيميا حسب النموذج')}</p>
                  <p
                    className="mt-1 text-lg font-bold text-emerald-800"
                    dir="ltr"
                  >
                    {noAnemiaProbability.toFixed(1)}%
                  </p>
                </div>
              </>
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

      <Card className="rounded-2xl border shadow-sm">
        <CardContent className="p-5 sm:p-7">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-blue-50 p-3 text-blue-800">
              <Droplets className="h-6 w-6" />
            </div>

            <div>
              <h3 className="text-lg font-semibold text-[#002855]">{t('فهم مؤشرات تحليل الدم')}</h3>
              <p className="mt-1 text-sm leading-6 text-slate-600">
                {t('دي قراءة مبدئية للقيم اللي أدخلتها، مش تفسير نهائي للتقرير')}
                {t('الطبي بالكامل.')}
              </p>
            </div>
          </div>

          <div className="mt-5 space-y-3">
            {markerDetails.map((item, index) => (
              <div
                key={`${item.title}-${index}`}
                className="rounded-xl border border-slate-200 bg-white p-4"
              >
                <h4 className="font-semibold text-[#002855]">{item.title}</h4>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-2xl border shadow-sm">
        <CardContent className="p-5 sm:p-7">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-emerald-50 p-3 text-emerald-800">
              <ClipboardCheck className="h-6 w-6" />
            </div>

            <div>
              <h3 className="text-lg font-semibold text-[#002855]">{t('الخطوات اللي بننصحك تبدأ بيها')}</h3>
              <p className="mt-1 text-sm leading-6 text-slate-600">{t('إرشادات عامة تساعدك تعرف الخطوة المناسبة بعد ظهور النتيجة.')}</p>
            </div>
          </div>

          <div className="mt-5 space-y-3">
            {recommendations.map((item, index) => (
              <RecommendationCard
                key={`${item.title}-${index}`}
                title={item.title}
                description={item.description}
                priority={item.priority}
                t={t}
              />
            ))}
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-2xl border shadow-sm">
        <CardContent className="p-5 sm:p-7">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-amber-50 p-3 text-amber-800">
              <HeartPulse className="h-6 w-6" />
            </div>

            <div>
              <h3 className="text-lg font-semibold text-[#002855]">{t('أعراض مهم ما تتجاهلهاش')}</h3>
              <p className="mt-1 text-sm leading-6 text-slate-600">
                {t('بعض الأعراض ممكن تكون مرتبطة بالأنيميا، لكنها ممكن تحصل')}
                {t('لأسباب صحية مختلفة.')}
              </p>
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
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
              {t('واضح، اطلب رعاية طبية عاجلة بدلًا من الاعتماد على التقييم')}
              {t('الإلكتروني.')}
            </p>
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-2xl border shadow-sm">
        <CardContent className="p-5 sm:p-7">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-blue-50 p-3 text-blue-800">
              <Stethoscope className="h-6 w-6" />
            </div>

            <div>
              <h3 className="text-lg font-semibold text-[#002855]">{t('إزاي تتأكد من سبب الأنيميا؟')}</h3>
              <p className="mt-1 text-sm leading-6 text-slate-600">
                {t('تحليل CBC بيساعد في اكتشاف أنماط مختلفة، لكن تحديد السبب')}
                {t('ممكن يحتاج فحوصات إضافية حسب تقييم الطبيب.')}
              </p>
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 p-4">
              <h4 className="font-semibold text-[#002855]">{t('Ferritin ومخزون الحديد')}</h4>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                {t('ممكن يساعد في تقييم مخزون الحديد بالجسم، خصوصًا لو الطبيب')}
                {t('شاكك في نقص الحديد.')}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 p-4">
              <h4 className="font-semibold text-[#002855]">{t('فيتامين B12 وحمض الفوليك')}</h4>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                {t('ممكن الطبيب يطلب قياسهم لو نمط صورة الدم أو الأعراض بتشير')}
                {t('لاحتمال وجود نقص في أي منهم.')}
              </p>
            </div>
          </div>

          <p className="mt-4 text-sm leading-6 text-slate-600">
            {t('الطبيب هو اللي بيحدد الفحوصات المناسبة بناءً على صورة الدم')}
            {t('الكاملة، والأعراض، والتاريخ الصحي.')}
          </p>
        </CardContent>
      </Card>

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

      <div className="flex flex-col gap-3 sm:flex-row sm:justify-between">
        <Button
          type="button"
          onClick={onNewTest}
          className="gap-2 bg-primary text-white hover:bg-primary/90"
        >
          <RefreshCw className="h-4 w-4" />{t('إجراء تحليل جديد')}</Button>
      </div>
    </div>
  );
}

export default function AnemiaPrediction() {
  const { t } = useLanguage()
  const [formData, setFormData] =
    useState<AnemiaFormData>(initialFormData);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnemiaApiResult | null>(null);

  const handleInputChange = (
    field: keyof AnemiaFormData,
    value: string,
  ) => {
    setFormData((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  const isFormValid = () => {
    const fields = [
      formData.hemoglobin,
      formData.mch,
      formData.mchc,
      formData.mcv,
    ];

    return (
      Boolean(formData.gender) &&
      fields.every((value) => {
        const number = Number(value);
        return (
          value.trim() !== '' &&
          Number.isFinite(number) &&
          number > 0
        );
      })
    );
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!isFormValid()) {
      setError(t('راجع البيانات المدخلة واتأكد إن كل القيم أرقام صحيحة.'));
      return;
    }

    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const apiData = {
        gender: formData.gender,
        hemoglobin: Number(formData.hemoglobin),
        mch: Number(formData.mch),
        mchc: Number(formData.mchc),
        mcv: Number(formData.mcv),
      };

      const token = localStorage.getItem('access_token');

      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8000'}/predict-anemia`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify(apiData),
        },
      );

      const responseText = await response.text();

      let payload: unknown;

      try {
        payload = responseText ? JSON.parse(responseText) : {};
      } catch {
        throw new Error(t('استجابة غير صالحة من الخادم.'));
      }

      const responseObject =
        payload && typeof payload === 'object'
          ? (payload as Record<string, unknown>)
          : {};

      if (!response.ok) {
        console.error('Anemia API error:', responseObject);

        throw new Error(
          String(
            responseObject.detail ||
            responseObject.message ||
            `حصل خطأ أثناء تحليل البيانات (${response.status}).`,
          ),
        );
      }

      if (!payload || typeof payload !== 'object') {
        throw new Error(t('الخادم لم يرجع نتيجة صالحة.'));
      }

      // دعم الاستجابة المباشرة أو النتيجة الموجودة داخل data/result.
      const nestedResult =
        responseObject.data &&
          typeof responseObject.data === 'object'
          ? responseObject.data
          : responseObject.result &&
            typeof responseObject.result === 'object'
            ? responseObject.result
            : payload;

      setResult(nestedResult as AnemiaApiResult);
    } catch (caught) {
      console.error('Anemia submission error:', caught);

      setError(
        caught instanceof Error
          ? caught.message
          : t('مش قادرين نحلل نتائجك حاليًا. راجع القيم اللي أدخلتها وحاول تاني.'),
      );
    } finally {
      setLoading(false);
    }
  };

  const handleNewTest = () => {
    setResult(null);
    setError(null);
    setFormData(initialFormData);

    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    });
  };

  return (
    <div className="min-h-screen bg-muted/40">
      <SiteHeader activeHref="/lab-assessments" />

      <PageHero
        crumbs={[
          { label: t('الرئيسية'), href: '/' },
          { label: t('التقييمات المعملية'), href: '/lab-assessments' },
          { label: t('تقييم احتمالية الإصابة بالأنيميا') },
        ]}
        badge={t('فحص مبدئي اعتمادًا على التحاليل')}
        title={t('تقييم احتمالية الإصابة بالأنيميا')}
        description={t('أدخل نتائج صورة الدم الكاملة (CBC) علشان نقيّم احتمالية الإصابة بالأنيميا ونوضح لك المؤشرات اللي ممكن تساعد في فهم النتيجة.')}
        highlights={[
          t('بيعتمد على الهيموجلوبين وMCH وMCHC وMCV'),
          t('نطاقات مرجعية مختلفة حسب النوع'),
          t('شرح واضح لدلالات النتائج المحتملة'),
        ]}
      />

      <main className="container mx-auto max-w-6xl px-4 py-10">
        <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
          <div className="space-y-6">
            <Card className="overflow-hidden rounded-2xl border shadow-sm">
              <CardHeader className="border-b bg-muted/30">
                <CardTitle className="flex items-center gap-2 text-lg text-secondary">
                  <Droplets className="h-5 w-5 text-primary" />{t('بيانات تحليل الدم')}</CardTitle>

                <CardDescription>
                  {t('أدخل نتائج صورة الدم الكاملة (CBC) في الخانات التالية.')}
                  {t('خليك عارف إن النطاقات المرجعية ممكن تختلف من معمل للتاني.')}
                </CardDescription>
              </CardHeader>

              <CardContent className="p-6">
                <form onSubmit={handleSubmit} className="space-y-6">
                  {error && (
                    <div
                      role="alert"
                      className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm leading-6 text-red-700"
                    >
                      {error}
                    </div>
                  )}

                  <fieldset
                    disabled={loading}
                    className="space-y-6 disabled:opacity-60"
                  >
                    <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                      <Field
                        id="gender"
                        label={t('النوع')}
                        hint={t('بنستخدم نطاقات مرجعية مختلفة حسب النوع علشان يكون التقييم أدق.')}
                      >
                        <select
                          id="gender"
                          className={inputClass}
                          value={formData.gender}
                          onChange={(event) =>
                            handleInputChange('gender', event.target.value)
                          }
                          required
                        >
                          <option value="">{t('اختار النوع')}</option>
                          <option value="male">{t('ذكر')}</option>
                          <option value="female">{t('أنثى')}</option>
                        </select>
                      </Field>

                      <Field
                        id="hemoglobin"
                        label={t('الهيموجلوبين (g/L)')}
                        hint={t('المعدل المرجعي المعتاد: الرجال 130–170 g/L، والنساء 120–150 g/L.')}
                      >
                        <input
                          id="hemoglobin"
                          type="number"
                          min="1"
                          step="0.1"
                          className={inputClass}
                          placeholder={t('مثال: 135')}
                          value={formData.hemoglobin}
                          onChange={(event) =>
                            handleInputChange(
                              'hemoglobin',
                              event.target.value,
                            )
                          }
                          required
                        />
                      </Field>

                      <Field
                        id="mch"
                        label={t('MCH – متوسط كمية الهيموجلوبين في كرية الدم الحمراء (pg)')}
                        hint={t('المعدل المرجعي المعتاد: 27–31 pg.')}
                      >
                        <input
                          id="mch"
                          type="number"
                          min="0.1"
                          step="0.1"
                          className={inputClass}
                          placeholder={t('مثال: 27.5')}
                          value={formData.mch}
                          onChange={(event) =>
                            handleInputChange('mch', event.target.value)
                          }
                          required
                        />
                      </Field>

                      <Field
                        id="mchc"
                        label={t('MCHC – متوسط تركيز الهيموجلوبين في كريات الدم الحمراء (g/dL)')}
                        hint={t('المعدل المرجعي المعتاد: 32–36 g/dL.')}
                      >
                        <input
                          id="mchc"
                          type="number"
                          min="0.1"
                          step="0.1"
                          className={inputClass}
                          placeholder={t('مثال: 33.5')}
                          value={formData.mchc}
                          onChange={(event) =>
                            handleInputChange('mchc', event.target.value)
                          }
                          required
                        />
                      </Field>

                      <Field
                        id="mcv"
                        label={t('MCV – متوسط حجم كريات الدم الحمراء (fL)')}
                        hint={t('المعدل المرجعي المعتاد: 80–100 fL.')}
                      >
                        <input
                          id="mcv"
                          type="number"
                          min="0.1"
                          step="0.1"
                          className={inputClass}
                          placeholder={t('مثال: 88')}
                          value={formData.mcv}
                          onChange={(event) =>
                            handleInputChange('mcv', event.target.value)
                          }
                          required
                        />
                      </Field>

                      <div>
                        <p className="mb-1.5 text-sm font-medium text-secondary">{t('دليل مبسط لفهم نتائج التحليل')}</p>
                        <div className="rounded-lg border bg-muted/40 p-3 text-sm leading-6 text-gray-600">
                          <p>
                            <strong className="text-secondary">{t('انخفاض MCV مع انخفاض MCH:')}</strong>{' '}
                            {t('ممكن يرتبط بأنيميا صغيرة الكريات.')}
                          </p>
                          <p>
                            <strong className="text-secondary">{t('ارتفاع MCV:')}</strong>{' '}
                            {t('ممكن يرتبط بأنيميا كبيرة الكريات.')}
                          </p>
                          <p>
                            <strong className="text-secondary">{t('MCV في المعدل المرجعي:')}</strong>{' '}
                            {t('ممكن يظهر في بعض أنواع الأنيميا طبيعية حجم الكريات.')}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex justify-end border-t pt-6">
                      <Button
                        type="submit"
                        className="min-w-48 gap-2 bg-primary px-8 text-white hover:bg-primary/90"
                        disabled={!isFormValid() || loading}
                      >
                        {loading ? (
                          <>
                            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />{t('جاري تحليل النتائج...')}</>
                        ) : (
                          <>{t('تحليل نتائج الدم')}<ArrowRight className="h-4 w-4" />
                          </>
                        )}
                      </Button>
                    </div>
                  </fieldset>
                </form>
              </CardContent>
            </Card>

            {loading && (
              <div
                role="status"
                className="rounded-2xl border border-blue-200 bg-blue-50 p-5"
              >
                <div className="flex items-center gap-3">
                  <MediPet pose="thinking" size={68} />
                  <div>
                    <h3 className="font-semibold text-[#002855]">{t('بنحلل نتائج صورة الدم...')}</h3>
                    <p className="mt-1 text-sm leading-6 text-slate-600">{t('استنى لحظات لحد ما نجهز نتيجة التقييم.')}</p>
                  </div>
                </div>
              </div>
            )}

            {result && (
              <div id="anemia-results">
                <ResultDetails
                  result={result}
                  formData={formData}
                  onNewTest={handleNewTest}
                  t={t}
                />
              </div>
            )}

            <Card className="rounded-2xl border shadow-sm">
              <CardContent className="p-6">
                <h2 className="font-semibold text-secondary">{t('عن تقييم الأنيميا')}</h2>

                <div className="mt-3 space-y-3 text-sm leading-6 text-gray-600">
                  <p>
                    <strong className="text-secondary">{t('الأنيميا (فقر الدم)')}</strong>{' '}
                    {t('هي حالة طبية بيقل فيها مستوى الهيموجلوبين عن المعدل')}
                    {t('المناسب، وده ممكن يقلل قدرة الدم على نقل الأكسجين')}
                    {t('لأجزاء الجسم المختلفة. التقييم ده بيحلل مجموعة من')}
                    {t('المؤشرات الأساسية في صورة الدم الكاملة (CBC).')}
                  </p>

                  <p>
                    {t('المؤشرات اللي بنحللها بتشمل مستوى الهيموجلوبين، ومتوسط')}
                    {t('كمية الهيموجلوبين في كرية الدم الحمراء (MCH)، ومتوسط')}
                    {t('تركيز الهيموجلوبين داخل كريات الدم الحمراء (MCHC)،')}
                    {t('ومتوسط حجم كريات الدم الحمراء (MCV).')}
                  </p>

                  <p>
                    {t('المؤشرات دي ممكن تساعد الطبيب في تقييم احتمالات مختلفة،')}
                    {t('زي أنيميا نقص الحديد أو نقص فيتامين B12 أو حمض الفوليك،')}
                    {t('لكنها مش كافية لوحدها لتحديد السبب أو تأكيد التشخيص.')}
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>

          <aside className="space-y-6">
            <Card className="rounded-2xl border shadow-sm">
              <CardContent className="p-6">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10">
                    <ClipboardCheck className="h-5 w-5 text-primary" />
                  </div>
                  <h2 className="font-semibold text-secondary">{t('قبل ما تبدأ')}</h2>
                </div>

                <ul className="mt-4 space-y-2.5">
                  {BEFORE_YOU_BEGIN.map((tip) => (
                    <li
                      key={tip}
                      className="flex gap-2.5 text-sm leading-5 text-gray-600"
                    >
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                      {t(tip)}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>

            <Card className="rounded-2xl border shadow-sm">
              <CardContent className="p-6">
                <h2 className="font-semibold text-secondary">{t('النطاقات المرجعية المعتادة')}</h2>

                <dl className="mt-4 divide-y text-sm">
                  {REFERENCE_RANGES.map((item) => (
                    <div
                      key={item.label}
                      className="flex justify-between gap-4 py-2.5"
                    >
                      <dt className="font-medium text-secondary">
                        {t(item.label)}
                      </dt>
                      <dd className="text-left text-gray-600">
                        {t(item.range)}
                      </dd>
                    </div>
                  ))}
                </dl>

                <p className="mt-3 text-xs leading-5 text-gray-500">
                  {t('القيم المرجعية ممكن تختلف حسب المعمل وطريقة القياس والحالة')}
                  {t('الصحية.')}
                </p>
              </CardContent>
            </Card>

            <Card className="rounded-2xl border shadow-sm">
              <CardContent className="p-6">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10">
                    <Lock className="h-5 w-5 text-primary" />
                  </div>
                  <h2 className="font-semibold text-secondary">{t('خصوصية بياناتك')}</h2>
                </div>

                <p className="mt-3 text-sm leading-6 text-gray-600">
                  {t('بياناتك الصحية بتتنقل للخادم لمعالجة التقييم، وبيتم التعامل')}
                  {t('معاها وفق آليات حماية البيانات المعتمدة في التطبيق.')}
                </p>
              </CardContent>
            </Card>

            <div
              role="note"
              className="rounded-2xl border border-amber-200 bg-amber-50 p-5"
            >
              <div className="flex gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                <div>
                  <p className="text-sm font-semibold text-amber-900">{t('إمتى لازم تطلب رعاية طبية عاجلة؟')}</p>
                  <p className="mt-1 text-sm leading-5 text-amber-800">
                    {t('لو عندك ضيق شديد في التنفس أو ألم في الصدر أو إغماء أو')}
                    {t('نزيف واضح، اطلب رعاية طبية عاجلة بدلًا من الاعتماد على')}
                    {t('التقييم الإلكتروني.')}
                  </p>
                </div>
              </div>
            </div>
          </aside>
        </div>

        <p className="mx-auto mt-10 max-w-3xl text-center text-xs leading-5 text-gray-500">
          {t("This assessment provides health insights and does not replace professional medical advice.")}
        </p>
      </main>
    </div>
  );
}
