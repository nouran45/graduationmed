
'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  HeartPulse,
  Info,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';

import MediPet from '@/components/patient-dashboard/MediPet';
import { useMediPose } from '@/components/patient-dashboard/useMediPose';
import { ApiError, getToken } from '@/lib/auth-client';
import { useLanguage } from '@/lib/i18n';
import { diabetesApi } from '@/lib/diabetes/api';
import type {
  Report,
  TransferNAMIRequest,
} from '@/lib/diabetes/types';
import { field, Panel, primary } from './ui';

type Option = { value: string; label: string };

type Answers = {
  age: number;
  height_cm: number;
  weight_kg: number;
  genhlth: number;
  mental_days: number;
  physical_days: number;
  sex: 'male' | 'female' | null;
  smoke: boolean | null;
  vape: boolean | null;
  exercise: boolean | null;
  high_bp: boolean | null;
  high_chol: boolean | null;
  married: boolean | null;
  alcohol_any: boolean | null;
};

type HealthCategory = {
  key: string;
  title: string;
  shortTitle: string;
  description: string;
  interpretation: string;
  color: string;
  background: string;
  border: string;
  icon: typeof CheckCircle2;
};

const healthOptions: Option[] = [
  { value: '1', label: 'ممتازة' },
  { value: '2', label: 'جيدة جدًا' },
  { value: '3', label: 'جيدة' },
  { value: '4', label: 'متوسطة' },
  { value: '5', label: 'ضعيفة' },
];

const educationOptions: Option[] = [
  { value: '1', label: 'بدون تعليم رسمي' },
  { value: '2', label: 'التعليم الابتدائي' },
  { value: '3', label: 'بعض سنوات التعليم الإعدادي أو الثانوي' },
  { value: '4', label: 'إتمام التعليم الثانوي' },
  { value: '5', label: 'بعض سنوات التعليم الجامعي' },
  { value: '6', label: 'إتمام التعليم الجامعي أو الفني' },
  { value: '9', label: 'أفضل عدم الإجابة' },
];

const binaryQuestions = [
  ['smoke', 'هل بتدخن حاليًا؟'],
  ['vape', 'هل بتستخدم السجائر الإلكترونية أو الفيب؟'],
  ['exercise', 'هل مارست أي نشاط بدني خلال آخر 30 يوم؟'],
  ['high_bp', 'هل سبق وقالك طبيب إن عندك ضغط دم مرتفع؟'],
  ['high_chol', 'هل سبق وقالك طبيب إن عندك كوليسترول مرتفع؟'],
  ['married', 'هل أنت متزوج حاليًا؟'],
  ['alcohol_any', 'هل بتتناول مشروبات كحولية؟'],
] as const;

const categories: HealthCategory[] = [
  {
    key: 'low',
    title: 'مؤشر التقييم مطمئن',
    shortTitle: 'مطمئن',
    description: 'درجة التقييم عندك ضمن النطاق الأقل.',
    interpretation:
      'الإجابات اللي قدمتها مرتبطة بدرجة تقييم أقل في الفحص ده. لكن ده مش معناه إن الإصابة بالسكري مستبعدة تمامًا، أو إن مستوى السكر في الدم طبيعي بشكل مؤكد.',
    color: 'text-emerald-700',
    background: 'bg-emerald-50',
    border: 'border-emerald-200',
    icon: CheckCircle2,
  },
  {
    key: 'moderate',
    title: 'مؤشر التقييم متوسط',
    shortTitle: 'متوسط',
    description: 'في بعض الجوانب الصحية اللي محتاجة اهتمام.',
    interpretation:
      'نتيجتك بتوضح أهمية الاهتمام ببعض العادات الصحية ومناقشة فحوصات السكري مع طبيبك، خصوصًا لو عندك عوامل خطورة إضافية أو تاريخ عائلي للإصابة بالمرض.',
    color: 'text-amber-700',
    background: 'bg-amber-50',
    border: 'border-amber-200',
    icon: Activity,
  },
  {
    key: 'elevated',
    title: 'مؤشر التقييم مرتفع',
    shortTitle: 'مرتفع',
    description: 'النتيجة بتشير إلى أهمية الاهتمام بصحتك ومراجعة عوامل الخطورة.',
    interpretation:
      'درجة التقييم عندك مرتفعة. يُفضّل تحجز موعد مع طبيب لمراجعة عوامل الخطورة وتحديد إذا كنت محتاج تعمل تحاليل للسكر، زي السكر التراكمي أو سكر الدم الصائم.',
    color: 'text-orange-700',
    background: 'bg-orange-50',
    border: 'border-orange-200',
    icon: AlertCircle,
  },
  {
    key: 'high',
    title: 'مؤشر التقييم مرتفع جدًا',
    shortTitle: 'مرتفع جدًا',
    description: 'يُنصح بمراجعة الطبيب وإجراء الفحوصات المناسبة.',
    interpretation:
      'درجة التقييم عندك ضمن أعلى نطاق في الفحص ده. النتيجة مش تشخيص لمرض السكري، لكنها بتوضح أهمية مراجعة الطبيب في أقرب وقت مناسب لمناقشة الفحوصات اللازمة وتقييم حالتك.',
    color: 'text-red-700',
    background: 'bg-red-50',
    border: 'border-red-200',
    icon: Stethoscope,
  },
];

// تقسيمات للعرض فقط، وليست حدودًا طبية معتمدة لتشخيص السكري.
const CATEGORY_BANDS = [
  { min: 0, max: 25, key: 'low' },
  { min: 25, max: 50, key: 'moderate' },
  { min: 50, max: 75, key: 'elevated' },
  { min: 75, max: 100, key: 'high' },
] as const;

const optionalResponseOptions: Option[] = [
  { value: 'yes', label: 'أيوه' },
  { value: 'no', label: 'لأ' },
];

function SelectField({
  name,
  label,
  options,
  required,
  placeholder,
}: {
  name: string;
  label: string;
  options: Option[];
  required: boolean;
  placeholder: string;
}) {
  const { t } = useLanguage();

  return (
    <label className="block text-sm font-medium text-[#002855]">
      {t(label)}
      <select
        className={field}
        name={name}
        required={required}
        defaultValue=""
      >
        <option value="">{t(placeholder)}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {t(option.label)}
          </option>
        ))}
      </select>
    </label>
  );
}

function NumberField({
  name,
  label,
  min,
  max,
  unit,
}: {
  name: string;
  label: string;
  min: number;
  max: number;
  unit?: string;
}) {
  const { t } = useLanguage();

  return (
    <label className="block text-sm font-medium text-[#002855]">
      {t(label)}
      <span className="flex items-center gap-2">
        <input
          className={field}
          name={name}
          type="number"
          min={min}
          max={max}
          step={unit === 'سنة' || unit === 'يوم' ? 1 : 'any'}
          required
          dir="ltr"
        />
        {unit && (
          <span className="mt-2 shrink-0 text-slate-600">
            {t(unit)}
          </span>
        )}
      </span>
    </label>
  );
}

function nullableInteger(value: FormDataEntryValue | null): number | null {
  return value === null || value === '' ? null : Number(value);
}

function nullableBoolean(value: FormDataEntryValue | null): boolean | null {
  return value === 'yes' ? true : value === 'no' ? false : null;
}

function getScorePercentage(score: number | null | undefined): number | null {
  if (typeof score !== 'number' || !Number.isFinite(score)) return null;

  // عرض الدرجة على مقياس من 0 إلى 100.
  // ده لا يعني إن الدرجة احتمال طبي مؤكد للإصابة بالسكري.
  const percentage = score >= 0 && score <= 1 ? score * 100 : score;

  return Math.min(100, Math.max(0, percentage));
}

function getCategory(percentage: number | null): HealthCategory | null {
  if (percentage === null) return null;

  const band = CATEGORY_BANDS.find((item) => (
    percentage >= item.min && percentage <= item.max
  ));

  return categories.find((item) => item.key === band?.key) ?? categories[0];
}

function getPersonalRecommendations(
  answers: Answers | null,
  t: (text: string) => string,
) {
  if (!answers) return [];

  const recommendations: {
    title: string;
    description: string;
    priority: string;
  }[] = [];

  const heightM = answers.height_cm / 100;
  const bmi = heightM > 0 ? answers.weight_kg / (heightM * heightM) : 0;

  if (bmi >= 25) {
    recommendations.push({
      title: t('راجع وزنك ونظامك الغذائي'),
      description: t(
        'الطول والوزن اللي سجلتهم ممكن يكونوا سبب إنك تحتاج تناقش هدف مناسب وصحي للوزن مع طبيب أو أخصائي تغذية. ركّز على الوجبات المتوازنة والتغييرات التدريجية، وابعد عن الأنظمة الغذائية القاسية.',
      ),
      priority: t('نمط الحياة'),
    });
  }

  if (answers.exercise === false) {
    recommendations.push({
      title: t('اهتم بزيادة نشاطك البدني تدريجيًا'),
      description: t(
        'لو حالتك الصحية تسمح، حاول تزود حركتك تدريجيًا وتختار نشاط مناسب ليك، زي المشي. الانتظام في الحركة بيساعد في دعم صحة القلب وتنظيم مستوى السكر في الدم.',
      ),
      priority: t('نمط الحياة'),
    });
  }

  if (answers.smoke === true || answers.vape === true) {
    recommendations.push({
      title: t('فكّر في التوقف عن التدخين أو الفيب'),
      description: t(
        'اسأل طبيبك عن الطرق المتاحة لمساعدتك على التوقف عن التدخين أو استخدام السجائر الإلكترونية. الابتعاد عن التبغ بيساعد في الحفاظ على صحة القلب والتمثيل الغذائي.',
      ),
      priority: t('نمط الحياة'),
    });
  }

  if (answers.high_bp === true) {
    recommendations.push({
      title: t('تابع قياس ضغط الدم بانتظام'),
      description: t(
        'التزم بتعليمات الطبيب، وقيس ضغط الدم حسب المواعيد اللي يحددها لك. المتابعة المنتظمة والتحكم في ضغط الدم مهمين لصحة القلب على المدى الطويل.',
      ),
      priority: t('متابعة طبية'),
    });
  }

  if (answers.high_chol === true) {
    recommendations.push({
      title: t('تابع مستوى الكوليسترول'),
      description: t(
        'ناقش نتائج الكوليسترول ومخاطر أمراض القلب مع طبيبك، والتزم بخطة العلاج والمتابعة اللي يوصي بيها.',
      ),
      priority: t('متابعة طبية'),
    });
  }

  if (answers.genhlth >= 4 || answers.physical_days >= 14) {
    recommendations.push({
      title: t('راجع أي مشكلات صحية مستمرة'),
      description: t(
        'ذكرت إن حالتك الصحية العامة مش في أفضل حالاتها أو إنك مرّيت بأيام كتير كنت فيها تعبان جسديًا. لو الأعراض مستمرة أو بتأثر على نشاطك اليومي، الأفضل تناقشها مع طبيب.',
      ),
      priority: t('متابعة طبية'),
    });
  }

  if (answers.mental_days >= 14) {
    recommendations.push({
      title: t('اهتم بصحتك النفسية'),
      description: t(
        'ذكرت إنك مرّيت بأيام كتير كانت فيها حالتك النفسية مش كويسة. لو الإحساس ده مستمر، حاول تطلب الدعم المناسب. الصحة النفسية جزء مهم من صحتك العامة.',
      ),
      priority: t('الصحة النفسية'),
    });
  }

  if (recommendations.length === 0) {
    recommendations.push({
      title: t('حافظ على عاداتك الصحية'),
      description: t(
        'استمر في تناول وجبات متوازنة، وممارسة النشاط البدني بانتظام، والحصول على نوم كافي، والاهتمام بالفحوصات الدورية حسب احتياجك الصحي.',
      ),
      priority: t('الوقاية'),
    });
  }

  return recommendations;
}

function getGeneralAdvice(
  category: HealthCategory,
  t: (text: string) => string,
) {
  switch (category.key) {
    case 'low':
      return [
        {
          title: t('حافظ على نظام غذائي متوازن'),
          description: t(
            'نوّع في أكلك بين الخضار والفاكهة والحبوب الكاملة والبقوليات ومصادر البروتين المناسبة. قلّل المشروبات المحلاة والأطعمة المصنعة بشكل متكرر.',
          ),
        },
        {
          title: t('حافظ على نشاطك البدني'),
          description: t(
            'حاول تمارس نشاط بدني بانتظام خلال الأسبوع، وزوّد مستوى الحركة تدريجيًا حسب لياقتك وأي تعليمات طبية عندك.',
          ),
        },
        {
          title: t('استمر في الفحوصات الوقائية'),
          description: t(
            'المؤشر الأقل لا يستبعد الإصابة بالسكري بشكل كامل. التزم بإرشادات الفحص الدوري، خصوصًا لو ظهرت أعراض جديدة أو عندك عوامل خطورة إضافية.',
          ),
        },
      ];

    case 'moderate':
      return [
        {
          title: t('راجع عاداتك اليومية'),
          description: t(
            'اهتم بجودة الأكل وكميات الوجبات، وقلّل المشروبات المحلاة، وحاول تنظم نومك ونشاطك البدني. اختار تغييرات بسيطة تقدر تستمر عليها.',
          ),
        },
        {
          title: t('ناقش فحوصات السكري مع طبيبك'),
          description: t(
            'اسأل الطبيب إذا كنت محتاج تعمل تحليل السكر التراكمي HbA1c أو تحليل سكر الدم الصائم، بناءً على عمرك وتاريخك الصحي وعوامل الخطورة عندك.',
          ),
        },
        {
          title: t('تابع أي تغيّرات في صحتك'),
          description: t(
            'خلي بالك من ظهور أعراض جديدة أو تغيّرات غير مفسرة في الوزن، وتابع أي مشكلات معروفة في ضغط الدم أو الكوليسترول.',
          ),
        },
      ];

    case 'elevated':
      return [
        {
          title: t('احجز موعد لمراجعة حالتك الصحية'),
          description: t(
            'الأفضل تراجع طبيب علشان يقيّم عوامل الخطورة عندك ويحدد الفحوصات المعملية المناسبة لحالتك.',
          ),
        },
        {
          title: t('اسأل عن تحليل السكر التراكمي وسكر الدم'),
          description: t(
            'تحليل السكر التراكمي HbA1c وتحليل سكر الدم الصائم من الفحوصات الشائعة لتقييم مستوى السكر. الطبيب هو اللي يحدد التحليل المناسب وموعد المتابعة.',
          ),
        },
        {
          title: t('ابدأ تغييرات صحية بسيطة'),
          description: t(
            'قلّل المشروبات المحلاة، واختار أطعمة غنية بالألياف، وحاول تمارس نشاط بدني آمن ليك، واهتم بالوصول لوزن صحي لو الطبيب نصحك بكده.',
          ),
        },
      ];

    default:
      return [
        {
          title: t('خلّي مراجعة الطبيب أولوية'),
          description: t(
            'احجز موعد مع طبيب في أقرب وقت مناسب، وما تعتمدش على نتيجة التقييم الإلكتروني وحدها. الطبيب يقدر يراجع الأعراض والتاريخ الصحي ويحدد الفحوصات المطلوبة.',
          ),
        },
        {
          title: t('اتأكد من مستوى السكر بالتحاليل'),
          description: t(
            'اسأل الطبيب عن تحليل السكر التراكمي HbA1c وتحليل سكر الدم الصائم. نتيجة التقييم وحدها مش كافية لتأكيد الإصابة بالسكري، ولازم تقييم طبي وفحوصات معملية.',
          ),
        },
        {
          title: t('اهتم بصحتك لحد موعد الكشف'),
          description: t(
            'اختار المياه بدل المشروبات المحلاة، وحافظ على وجبات متوازنة، ومارس نشاط بدني مناسب لحالتك. ما تبدأش أو توقف أي دواء بناءً على نتيجة التقييم.',
          ),
        },
      ];
  }
}

function AssessmentMeter({
  percentage,
  category,
  t,
}: {
  percentage: number;
  category: HealthCategory;
  t: (text: string) => string;
}) {
  const { language } = useLanguage();
  const isArabic = language === 'ar';

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">
            {t('درجة التقييم')}
          </p>

          <div className="mt-2 flex flex-wrap items-baseline gap-2">
            <span
              className="text-5xl font-bold tracking-tight text-[#002855]"
              dir="ltr"
            >
              {Math.round(percentage)}%
            </span>

            <span className="text-sm text-slate-500">
              {t('على مقياس من 100')}
            </span>
          </div>

          <p className="mt-3 text-sm leading-6 text-slate-600">
            {t(category.description)}
          </p>
        </div>

        <div
          className={`flex items-center gap-2 self-start rounded-full border px-4 py-2 text-sm font-semibold ${category.background} ${category.border} ${category.color}`}
        >
          <category.icon className="h-5 w-5" />
          {t(category.shortTitle)}
        </div>
      </div>

      <div className="mt-7">
        <div
          className="relative h-4 overflow-hidden rounded-full bg-slate-100"
          dir={isArabic ? 'rtl' : 'ltr'}
        >
          <div
            className="absolute inset-y-0 rounded-full bg-gradient-to-r from-emerald-500 via-amber-400 to-red-500 transition-all duration-700"
            style={{
              width: `${percentage}%`,
              [isArabic ? 'right' : 'left']: 0,
            }}
          />

          <div
            className="absolute -top-1 h-6 w-1 rounded-full bg-[#002855] shadow"
            style={{
              [isArabic ? 'right' : 'left']: `calc(${percentage}% - 2px)`,
            }}
          />
        </div>

        <div className="mt-3 grid grid-cols-4 gap-1 text-center text-[11px] font-medium text-slate-500 sm:text-xs">
          <span>{t('مطمئن')}</span>
          <span>{t('متوسط')}</span>
          <span>{t('مرتفع')}</span>
          <span>{t('مرتفع جدًا')}</span>
        </div>
      </div>

      <div className="mt-5 flex items-start gap-2 rounded-xl bg-blue-50 p-3 text-xs leading-5 text-blue-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          {t(
            'النسبة دي بتعبّر عن درجة التقييم اللي النموذج حسبها بعد عرضها على مقياس من 0 لـ100. مش معناها إنها احتمال مؤكد للإصابة بالسكري، ومش بديل عن التشخيص الطبي أو التحاليل.',
          )}
        </p>
      </div>
    </div>
  );
}

function RecommendationCard({
  title,
  description,
  priority,
}: {
  title: string;
  description: string;
  priority: string;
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
  answers,
  t,
}: {
  result: Report;
  answers: Answers | null;
  t: (text: string, values?: Record<string, string | number>) => string;
}) {
  const percentage = getScorePercentage(result.result.screening_score);
  const category = getCategory(percentage);

  const recommendations = getPersonalRecommendations(answers, t);

  if (percentage === null || !category) {
    return (
      <Panel>
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <h3 className="font-semibold">{t('تعذّر عرض النتيجة')}</h3>
            <p className="mt-1 text-sm leading-6">
              {t('خدمة التقييم ما رجّعتش درجة رقمية صحيحة. من فضلك حاول تاني بعد شوية.')}
            </p>
          </div>
        </div>
      </Panel>
    );
  }

  const advice = getGeneralAdvice(category, t);
  const CategoryIcon = category.icon;

  return (
    <div className="space-y-5">
      <Panel>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <MediPet pose="happy" size={92} />

          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-slate-500">
              {t('نتيجة تقييمك الصحي')}
            </p>

            <h2 className="mt-1 text-2xl font-bold text-[#002855]">
              {t(category.title)}
            </h2>

            <p className="mt-2 text-sm leading-6 text-slate-600">
              {t(category.interpretation)}
            </p>
          </div>
        </div>

        <div className="mt-6">
          <AssessmentMeter
            percentage={percentage}
            category={category}
            t={t}
          />
        </div>

        <div
          className={`mt-5 rounded-xl border p-4 ${category.background} ${category.border}`}
        >
          <div className="flex items-start gap-3">
            <CategoryIcon
              className={`mt-0.5 h-5 w-5 shrink-0 ${category.color}`}
            />

            <div>
              <h3 className={`font-semibold ${category.color}`}>
                {t('إيه معنى النتيجة دي بالنسبة لصحتك؟')}
              </h3>

              <p className="mt-1 text-sm leading-6 text-slate-700">
                {t(category.interpretation)}
              </p>
            </div>
          </div>
        </div>
      </Panel>

      <Panel>
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-emerald-50 p-3 text-emerald-800">
            <ClipboardCheck className="h-6 w-6" />
          </div>

          <div>
            <h3 className="text-lg font-semibold text-[#002855]">
              {t('الخطوات اللي بننصحك تبدأ بيها')}
            </h3>

            <p className="mt-1 text-sm leading-6 text-slate-600">
              {t('توصيات عملية بناءً على نتيجة التقييم والمعلومات الصحية اللي قدمتها.')}
            </p>
          </div>
        </div>

        <div className="mt-5 space-y-3">
          {recommendations.map((item, index) => (
            <RecommendationCard
              key={`${item.title}-${index}`}
              title={item.title}
              description={item.description}
              priority={item.priority}
            />
          ))}
        </div>

        <div className="mt-6 border-t border-slate-200 pt-5">
          <h4 className="mb-3 flex items-center gap-2 font-semibold text-[#002855]">
            <span className="text-amber-500">✦</span>
            {t('إرشادات صحية مناسبة لنتيجتك')}
          </h4>

          <div className="space-y-3">
            {advice.map((item, index) => (
              <div key={`${item.title}-${index}`} className="flex gap-3">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-bold text-blue-800">
                  {index + 1}
                </span>

                <div>
                  <h5 className="font-semibold text-[#002855]">
                    {t(item.title)}
                  </h5>

                  <p className="mt-1 text-sm leading-6 text-slate-600">
                    {t(item.description)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </Panel>

      <Panel>
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-amber-50 p-3 text-amber-800">
            <HeartPulse className="h-6 w-6" />
          </div>

          <div>
            <h3 className="text-lg font-semibold text-[#002855]">
              {t('أعراض مهم ما تتجاهلهاش')}
            </h3>

            <p className="mt-1 text-sm leading-6 text-slate-600">
              {t(
                'في أعراض ممكن تكون مرتبطة بارتفاع مستوى السكر في الدم. لو لاحظت أعراض مستمرة أو من غير سبب واضح، الأفضل تراجع طبيب علشان يقيّم حالتك.',
              )}
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {[
            'العطش المستمر أو زيادة الإحساس بالعطش',
            'التبول بشكل متكرر',
            'الإحساس بالتعب أو الإرهاق المستمر',
            'زغللة أو تشوش في الرؤية',
            'فقدان الوزن من غير سبب واضح',
            'زيادة الإحساس بالجوع',
          ].map((symptom) => (
            <div
              key={symptom}
              className="flex items-center gap-2 rounded-lg bg-slate-50 p-3 text-sm text-slate-700"
            >
              <Info className="h-4 w-4 shrink-0 text-blue-700" />
              {t(symptom)}
            </div>
          ))}
        </div>

        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4">
          <h4 className="font-semibold text-red-900">
            {t('إمتى لازم تطلب مساعدة طبية عاجلة؟')}
          </h4>

          <p className="mt-1 text-sm leading-6 text-red-800">
            {t(
              'اطلب المساعدة الطبية الطارئة لو حصل قيء مستمر، أو صعوبة في التنفس، أو تشوش في الوعي، أو نعاس شديد وغير معتاد، خصوصًا لو الأعراض دي مصحوبة بعلامات ارتفاع السكر.',
            )}
          </p>
        </div>
      </Panel>

      <Panel>
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-blue-50 p-3 text-blue-800">
            <Stethoscope className="h-6 w-6" />
          </div>

          <div>
            <h3 className="text-lg font-semibold text-[#002855]">
              {t('إزاي تتأكد من مستوى السكر في الدم؟')}
            </h3>

            <p className="mt-1 text-sm leading-6 text-slate-600">
              {t(
                'الاستبيان وحده مش كافي لتأكيد أو استبعاد الإصابة بالسكري. تقييم مستوى السكر بيعتمد على تحاليل معملية بيحددها الطبيب حسب حالتك.',
              )}
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-200 p-4">
            <h4 className="font-semibold text-[#002855]">
              HbA1c – السكر التراكمي
            </h4>

            <p className="mt-2 text-sm leading-6 text-slate-600">
              {t(
                'بيوضح متوسط مستوى السكر في الدم خلال الشهرين أو الثلاثة أشهر اللي فاتوا تقريبًا.',
              )}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 p-4">
            <h4 className="font-semibold text-[#002855]">
              {t('سكر الدم الصائم')}
            </h4>

            <p className="mt-2 text-sm leading-6 text-slate-600">
              {t(
                'بيقيس مستوى السكر في الدم بعد الصيام للمدة اللي يحددها الطبيب أو المعمل.',
              )}
            </p>
          </div>
        </div>

        <p className="mt-4 text-sm leading-6 text-slate-600">
          {t(
            'الطبيب هو اللي بيقيّم نتائج التحاليل مع تاريخك الصحي، وبيحدد إذا كنت محتاج تعيد التحليل أو تعمل فحوصات إضافية.',
          )}
        </p>
      </Panel>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-slate-600" />

          <div>
            <h4 className="font-semibold text-slate-800">
              {t('معلومات طبية مهمة')}
            </h4>

            <p className="mt-1 text-sm leading-6 text-slate-600">
              {t(
                'التقييم ده تجريبي وبيعتمد على الذكاء الاصطناعي، والغرض منه تقديم مؤشر مبدئي للمساعدة في فهم بعض عوامل الخطورة. مش بيشخّص مرض السكري، ومش بديل عن التحاليل المعملية أو استشارة طبيب متخصص. ما تبدأش أو توقف أي دواء بناءً على النتيجة دي.',
              )}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function TransferNAMIResearch({
  ready,
  authenticated,
}: {
  ready: boolean;
  authenticated: boolean;
}) {
  const { language, locale, t } = useLanguage();

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<Report | null>(null);
  const [answers, setAnswers] = useState<Answers | null>(null);
  const [history, setHistory] = useState<Report[]>([]);
  const [historyError, setHistoryError] = useState('');
  const [historyLoading, setHistoryLoading] = useState(false);

  const lock = useRef(false);

  const { pose } = useMediPose({
    loading: busy,
    completionId: result?.id,
    needsReview: false,
  });

  useEffect(() => {
    if (!ready || !authenticated) {
      setHistory([]);
      setHistoryLoading(false);
      return;
    }

    const controller = new AbortController();
    setHistoryLoading(true);
    setHistoryError('');

    diabetesApi.researchHistory(controller.signal)
      .then((items) => {
        if (!controller.signal.aborted) {
          setHistory(
            items.filter(
              (item) => item.result.research_mode === 'adapted_questionnaire',
            ),
          );
        }
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setHistoryError(
            cause instanceof Error
              ? cause.message
              : t('مش قادرين نحمّل التقييمات السابقة حاليًا.'),
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setHistoryLoading(false);
      });

    return () => controller.abort();
  }, [authenticated, ready, t]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (lock.current) return;

    if (!getToken()) {
      setError(t('سجّل دخولك الأول علشان تبدأ التقييم.'));
      return;
    }

    const form = new FormData(event.currentTarget);

    const submittedAnswers: Answers = {
      age: Number(form.get('age')),
      height_cm: Number(form.get('height_cm')),
      weight_kg: Number(form.get('weight_kg')),
      genhlth: Number(form.get('genhlth')),
      mental_days: Number(form.get('mental_days')),
      physical_days: Number(form.get('physical_days')),
      sex:
        form.get('sex') === 'male' || form.get('sex') === 'female'
          ? (form.get('sex') as 'male' | 'female')
          : null,
      smoke: nullableBoolean(form.get('smoke')),
      vape: nullableBoolean(form.get('vape')),
      exercise: nullableBoolean(form.get('exercise')),
      high_bp: nullableBoolean(form.get('high_bp')),
      high_chol: nullableBoolean(form.get('high_chol')),
      married: nullableBoolean(form.get('married')),
      alcohol_any: nullableBoolean(form.get('alcohol_any')),
    };

    const request: TransferNAMIRequest = {
      research_mode: 'adapted_questionnaire',
      age: submittedAnswers.age,
      height_cm: submittedAnswers.height_cm,
      weight_kg: submittedAnswers.weight_kg,
      genhlth: submittedAnswers.genhlth,
      mental_days: submittedAnswers.mental_days,
      physical_days: submittedAnswers.physical_days,
      sex: submittedAnswers.sex,
      smoke: submittedAnswers.smoke,
      vape: submittedAnswers.vape,
      exercise: submittedAnswers.exercise,
      high_bp: submittedAnswers.high_bp,
      high_chol: submittedAnswers.high_chol,
      married: submittedAnswers.married,
      alcohol_any: submittedAnswers.alcohol_any,
      education: nullableInteger(form.get('education')),
      income: null,
      race: null,
      state: null,
    };

    lock.current = true;
    setBusy(true);
    setError('');
    setResult(null);
    setAnswers(null);

    try {
      const saved = await diabetesApi.aiRisk(request);

      setResult(saved);
      setAnswers(submittedAnswers);

      setHistory((previous) => [
        saved,
        ...previous.filter((item) => item.id !== saved.id),
      ]);
    } catch (cause) {
      if (cause instanceof ApiError) {
        setError(cause.message);
      } else if (cause instanceof TypeError) {
        setError(
          t('مش قادرين نتصل بخدمة التقييم. اتأكد من اتصالك بالإنترنت وحاول تاني.'),
        );
      } else {
        setError(
          cause instanceof Error
            ? cause.message
            : t('حصلت مشكلة أثناء إتمام التقييم. حاول تاني.'),
        );
      }
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  function answerFields(): ReactNode {
    return (
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          name="sex"
          label="النوع"
          required={false}
          placeholder="اختار إجابة"
          options={[
            { value: 'male', label: 'ذكر' },
            { value: 'female', label: 'أنثى' },
          ]}
        />

        {binaryQuestions.map(([name, label]) => (
          <SelectField
            key={name}
            name={name}
            label={label}
            required={false}
            placeholder="اختار إجابة"
            options={optionalResponseOptions}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6" dir="auto">
      <Panel>
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-blue-50 p-3 text-blue-800">
              <Activity className="h-6 w-6" />
            </div>

            <div>
              <h2 className="text-xl font-bold text-[#002855]">
                {t('تقييم احتمالية الإصابة بالسكري')}
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                {t('جاوب على شوية أسئلة عن صحتك ونمط حياتك علشان تحصل على تقييم مبدئي لحالتك الصحية.')}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
            <div className="flex items-start gap-2">
              <Info className="mt-0.5 h-5 w-5 shrink-0 text-amber-800" />

              <p className="text-sm leading-6 text-amber-900">
                {t(
                  'التقييم ده تجريبي وبيعتمد على الذكاء الاصطناعي. النتيجة بتقدم مؤشر مبدئي للمساعدة في فهم عوامل الخطورة، لكنها مش تشخيص طبي لمرض السكري.',
                )}
              </p>
            </div>
          </div>
        </div>

        {!ready ? (
          <p role="status" className="mt-4 text-sm text-slate-600">
            {t('جاري التحقق من الجلسة...')}
          </p>
        ) : !authenticated ? (
          <p className="mt-4 rounded-lg bg-amber-50 p-4 text-sm text-amber-900">
            {t('سجّل دخولك علشان تقدر تعمل التقييم وتحفظ نتيجتك.')}{' '}
            <Link href="/login" className="font-semibold underline">
              {t('تسجيل الدخول')}
            </Link>
          </p>
        ) : null}

        <form onSubmit={submit} className="mt-6 space-y-6">
          <fieldset
            disabled={busy || !authenticated}
            className="space-y-6 disabled:opacity-60"
          >
            <section className="space-y-4">
              <div>
                <h3 className="font-semibold text-[#002855]">
                  {t('معلوماتك الصحية الأساسية')}
                </h3>

                <p className="mt-1 text-sm text-slate-500">
                  {t('المعلومات دي بتساعدنا نكوّن صورة أوضح عن حالتك الصحية.')}
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <NumberField
                  name="age"
                  label="العمر"
                  min={18}
                  max={64}
                  unit="سنة"
                />

                <NumberField
                  name="height_cm"
                  label="الطول"
                  min={100}
                  max={230}
                  unit="سم"
                />

                <NumberField
                  name="weight_kg"
                  label="الوزن"
                  min={20}
                  max={350}
                  unit="كجم"
                />

                <SelectField
                  name="genhlth"
                  label="بشكل عام، تقيّم حالتك الصحية إزاي؟"
                  options={healthOptions}
                  required
                  placeholder="اختار إجابة"
                />

                <NumberField
                  name="mental_days"
                  label="خلال آخر 30 يوم، كام يوم حسّيت إن حالتك النفسية مش كويسة؟"
                  min={0}
                  max={30}
                  unit="يوم"
                />

                <NumberField
                  name="physical_days"
                  label="خلال آخر 30 يوم، كام يوم حسّيت إن حالتك الصحية أو البدنية مش كويسة؟"
                  min={0}
                  max={30}
                  unit="يوم"
                />
              </div>
            </section>

            <div className="border-t border-slate-200" />

            <section className="space-y-4">
              <div>
                <h3 className="font-semibold text-[#002855]">
                  {t('الصحة ونمط الحياة')}
                </h3>

                <p className="mt-1 text-sm text-slate-500">
                  {t('جاوب على الأسئلة الجاية بناءً على حالتك الحالية.')}
                </p>
              </div>

              {answerFields()}
            </section>

            <div className="border-t border-slate-200" />

            <section className="space-y-3">
              <div>
                <h3 className="font-semibold text-[#002855]">
                  {t('المستوى التعليمي (اختياري)')}
                </h3>

                <p className="mt-1 text-sm text-slate-500">
                  {t('تقدر تتخطى السؤال ده لو مش حابب تجاوب عليه.')}
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <SelectField
                  name="education"
                  label="آخر مستوى تعليمي وصلت له"
                  required={false}
                  placeholder="اختار إجابة أو تخطى السؤال"
                  options={educationOptions}
                />
              </div>
            </section>

            <button
              type="submit"
              className={`${primary} flex w-full items-center justify-center gap-2 sm:w-auto`}
              disabled={busy || !authenticated}
            >
              {busy ? (
                <>
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                  {t('جاري تقييم إجاباتك...')}
                </>
              ) : (
                <>
                  <Activity className="h-4 w-4" />
                  {t('ابدأ تقييم احتمالية الإصابة بالسكري')}
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </fieldset>
        </form>

        {error && (
          <p
            role="alert"
            className="mt-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800"
          >
            {error}
          </p>
        )}
      </Panel>

      {result && (
        <ResultDetails
          result={result}
          answers={answers}
          t={t}
        />
      )}

      <section className="space-y-4 border-t border-slate-200 pt-6">
        <div>
          <h2 className="text-lg font-bold text-[#002855]">
            {t('التقييمات السابقة')}
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            {t('تقدر تراجع نتائج التقييمات اللي عملتها قبل كده.')}
          </p>
        </div>

        {historyLoading ? (
          <p role="status" className="text-sm text-slate-600">
            {t('جاري تحميل التقييمات السابقة...')}
          </p>
        ) : historyError ? (
          <p role="alert" className="text-sm text-red-700">
            {historyError}
          </p>
        ) : !authenticated ? (
          <p className="text-sm text-slate-600">
            {t('سجّل دخولك علشان تقدر تشوف تقييماتك السابقة.')}
          </p>
        ) : history.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
            <ClipboardCheck className="mx-auto h-8 w-8 text-slate-400" />

            <p className="mt-2 font-medium text-slate-700">
              {t('لسه ما عملتش أي تقييمات قبل كده.')}
            </p>

            <p className="mt-1 text-sm text-slate-500">
              {t('أي تقييم تكمله هتلاقي نتيجته محفوظة هنا.')}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {history.map((item) => {
              const score = getScorePercentage(item.result.screening_score);
              const itemCategory = getCategory(score);

              return (
                <details
                  key={item.id}
                  className="group rounded-xl border border-slate-200 bg-white p-4 transition hover:border-blue-200"
                >
                  <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-[#002855]">
                        {itemCategory
                          ? t(itemCategory.title)
                          : t('تم حفظ التقييم')}
                      </p>

                      <p className="mt-1 text-xs text-slate-500">
                        <bdi dir="ltr">
                          {item.date
                            ? new Date(item.date).toLocaleDateString(locale)
                            : t('التاريخ غير متاح')}
                        </bdi>
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      {score !== null && (
                        <span
                          className="text-lg font-bold text-[#002855]"
                          dir="ltr"
                        >
                          {Math.round(score)}%
                        </span>
                      )}

                      <ChevronDown className="h-5 w-5 text-slate-500 transition group-open:rotate-180" />
                    </div>
                  </summary>

                  <div className="mt-4 border-t border-slate-100 pt-4">
                    <p className="text-sm leading-6 text-slate-600">
                      {itemCategory
                        ? t(itemCategory.interpretation)
                        : t('تم حفظ التقييم بنجاح.')}
                    </p>

                    <p className="mt-3 text-xs leading-5 text-slate-500">
                      {t(
                        'التقييم السابق ده مؤشر مبدئي للمساعدة في فهم عوامل الخطورة، ومش تشخيص طبي.',
                      )}
                    </p>
                  </div>
                </details>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
