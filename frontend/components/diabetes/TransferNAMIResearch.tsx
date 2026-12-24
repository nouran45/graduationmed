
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
  { value: '1', label: 'Excellent' },
  { value: '2', label: 'Very good' },
  { value: '3', label: 'Good' },
  { value: '4', label: 'Fair' },
  { value: '5', label: 'Poor' },
];

const educationOptions: Option[] = [
  { value: '1', label: 'No formal education' },
  { value: '2', label: 'Primary education' },
  { value: '3', label: 'Some secondary education' },
  { value: '4', label: 'Completed secondary education' },
  { value: '5', label: 'Some higher education' },
  { value: '6', label: 'Completed university or technical education' },
  { value: '9', label: 'Prefer not to answer' },
];

const binaryQuestions = [
  ['smoke', 'Do you currently smoke?'],
  ['vape', 'Do you currently use e-cigarettes or vape?'],
  ['exercise', 'Have you been physically active in the past 30 days?'],
  ['high_bp', 'Have you been told you have high blood pressure?'],
  ['high_chol', 'Have you been told you have high cholesterol?'],
  ['married', 'Are you currently married?'],
  ['alcohol_any', 'Do you drink alcohol?'],
] as const;

const categories: HealthCategory[] = [
  {
    key: 'low',
    title: 'A reassuring assessment indicator',
    shortTitle: 'Reassuring',
    description: 'Your assessment score is in the lower range.',
    interpretation:
      'Your answers are associated with a lower screening score. This does not completely rule out diabetes or confirm that your blood glucose is normal.',
    color: 'text-emerald-700',
    background: 'bg-emerald-50',
    border: 'border-emerald-200',
    icon: CheckCircle2,
  },
  {
    key: 'moderate',
    title: 'Moderate assessment indicator',
    shortTitle: 'Moderate',
    description: 'Some aspects of your health may need attention.',
    interpretation:
      'Your result highlights the importance of healthy habits and discussing diabetes screening with your doctor, especially if you have additional risk factors or a family history.',
    color: 'text-amber-700',
    background: 'bg-amber-50',
    border: 'border-amber-200',
    icon: Activity,
  },
  {
    key: 'elevated',
    title: 'Elevated assessment indicator',
    shortTitle: 'Elevated',
    description: 'The result highlights the importance of focusing on your health and reviewing risk factors.',
    interpretation:
      'Your assessment score is elevated. Consider scheduling an appointment to review your risk factors and whether blood tests, such as HbA1c or fasting blood glucose, are appropriate.',
    color: 'text-orange-700',
    background: 'bg-orange-50',
    border: 'border-orange-200',
    icon: AlertCircle,
  },
  {
    key: 'high',
    title: 'High assessment indicator',
    shortTitle: 'High',
    description: 'A medical review and appropriate testing are recommended.',
    interpretation:
      'Your score is in the highest screening range. This is not a diabetes diagnosis, but it does highlight the importance of discussing appropriate tests and your health with a doctor soon.',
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
  { value: 'yes', label: 'Yes, I do' },
  { value: 'no', label: 'No, I don\'t' },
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
          step={unit === 'years' || unit === 'days' ? 1 : 'any'}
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
      title: t('Review your weight and diet'),
      description: t(
        'Your height and weight may be worth discussing with a doctor or dietitian to set a healthy goal. Focus on balanced meals and gradual changes, and avoid restrictive diets.',
      ),
      priority: t('Lifestyle'),
    });
  }

  if (answers.exercise === false) {
    recommendations.push({
      title: t('Gradually increase your physical activity'),
      description: t(
        'If your health allows, gradually increase your movement and choose an activity that suits you, such as walking. Regular activity supports heart health and blood glucose regulation.',
      ),
      priority: t('Lifestyle'),
    });
  }

  if (answers.smoke === true || answers.vape === true) {
    recommendations.push({
      title: t('Consider stopping smoking or vaping'),
      description: t(
        'Ask your doctor about available ways to stop smoking or vaping. Avoiding tobacco supports heart and metabolic health.',
      ),
      priority: t('Lifestyle'),
    });
  }

  if (answers.high_bp === true) {
    recommendations.push({
      title: t('Monitor your blood pressure regularly'),
      description: t(
        'Follow your doctor\'s instructions and measure your blood pressure as scheduled. Regular monitoring and control are important for long-term heart health.',
      ),
      priority: t('Medical follow-up'),
    });
  }

  if (answers.high_chol === true) {
    recommendations.push({
      title: t('Monitor your cholesterol'),
      description: t(
        'Discuss your cholesterol results and heart disease risks with your doctor, and follow the treatment and follow-up plan they recommend.',
      ),
      priority: t('Medical follow-up'),
    });
  }

  if (answers.genhlth >= 4 || answers.physical_days >= 14) {
    recommendations.push({
      title: t('Review ongoing health concerns'),
      description: t(
        'You reported that your general health may not be at its best or that you had many days of poor physical health. If symptoms persist or affect daily activities, discuss them with a doctor.',
      ),
      priority: t('Medical follow-up'),
    });
  }

  if (answers.mental_days >= 14) {
    recommendations.push({
      title: t('Take care of your mental health'),
      description: t(
        'You reported many days of poor mental health. If this continues, consider seeking appropriate support. Mental health is an important part of overall health.',
      ),
      priority: t('Mental health'),
    });
  }

  if (recommendations.length === 0) {
    recommendations.push({
      title: t('Maintain your healthy habits'),
      description: t(
        'Continue eating balanced meals, staying physically active, getting enough sleep, and following preventive screening guidance appropriate for you.',
      ),
      priority: t('Prevention'),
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
          title: t('Maintain a balanced diet'),
          description: t(
            'Include vegetables, fruit, whole grains, legumes, and suitable protein sources in your diet. Limit sweetened drinks and highly processed foods.',
          ),
        },
        {
          title: t('Stay physically active'),
          description: t(
            'Try to be physically active regularly during the week and increase activity gradually based on your fitness and any medical advice.',
          ),
        },
        {
          title: t('Continue preventive screening'),
          description: t(
            'A lower indicator does not completely rule out diabetes. Follow screening guidance, especially if new symptoms appear or you have additional risk factors.',
          ),
        },
      ];

    case 'moderate':
      return [
        {
          title: t('Review your daily habits'),
          description: t(
            'Pay attention to food quality and portion sizes, limit sweetened drinks, and try to organize your sleep and physical activity. Choose small changes you can maintain.',
          ),
        },
        {
          title: t('Discuss diabetes screening with your doctor'),
          description: t(
            'Ask your doctor whether HbA1c or fasting blood glucose testing is appropriate based on your age, health history, and risk factors.',
          ),
        },
        {
          title: t('Monitor changes in your health'),
          description: t(
            'Watch for new symptoms or unexplained weight changes, and follow up on known blood pressure or cholesterol concerns.',
          ),
        },
      ];

    case 'elevated':
      return [
        {
          title: t('Schedule a health review'),
          description: t(
            'A doctor can evaluate your risk factors and decide which laboratory tests are appropriate for you.',
          ),
        },
        {
          title: t('Ask about HbA1c and blood glucose testing'),
          description: t(
            'HbA1c and fasting blood glucose are commonly used to assess blood glucose. Your doctor can decide which test and follow-up timing are appropriate.',
          ),
        },
        {
          title: t('Start with small healthy changes'),
          description: t(
            'Limit sweetened drinks, choose fiber-rich foods, try safe physical activity, and work toward a healthy weight if your doctor recommends it.',
          ),
        },
      ];

    default:
      return [
        {
          title: t('Make a medical review a priority'),
          description: t(
            'Schedule a doctor\'s appointment soon and do not rely on an online assessment alone. A doctor can review your symptoms and health history and decide which tests are needed.',
          ),
        },
        {
          title: t('Confirm your blood glucose with laboratory tests'),
          description: t(
            'Ask about HbA1c and fasting blood glucose testing. An assessment score alone cannot confirm diabetes; medical evaluation and laboratory tests are needed.',
          ),
        },
        {
          title: t('Take care of yourself while waiting for your appointment'),
          description: t(
            'Choose water instead of sweetened drinks, eat balanced meals, and be physically active in a way that suits your health. Do not start or stop medicine based on this assessment.',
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
            {t('Assessment score')}
          </p>

          <div className="mt-2 flex flex-wrap items-baseline gap-2">
            <span
              className="text-5xl font-bold tracking-tight text-[#002855]"
              dir="ltr"
            >
              {Math.round(percentage)}%
            </span>

            <span className="text-sm text-slate-500">
              {t('On a scale of 100')}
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
          <span>{t('Reassuring')}</span>
          <span>{t('Moderate')}</span>
          <span>{t('Elevated')}</span>
          <span>{t('High')}</span>
        </div>
      </div>

      <div className="mt-5 flex items-start gap-2 rounded-xl bg-blue-50 p-3 text-xs leading-5 text-blue-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          {t(
            'This percentage represents the model\'s assessment score rescaled from 0 to 100. It is not a confirmed probability of diabetes and does not replace medical diagnosis or laboratory testing.',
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
            <h3 className="font-semibold">{t('Unable to display the result')}</h3>
            <p className="mt-1 text-sm leading-6">
              {t('The assessment service did not return a valid numeric score. Please try again later.')}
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
          <MediPet pose="caring" size={92} />

          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-slate-500">
              {t('Your health assessment result')}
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
                {t('What does this result mean for your health?')}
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
              {t('Steps to consider next')}
            </h3>

            <p className="mt-1 text-sm leading-6 text-slate-600">
              {t('Practical recommendations based on your assessment result and the health information you provided.')}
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
            {t('Health guidance for your result')}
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
              {t('Symptoms you should not ignore')}
            </h3>

            <p className="mt-1 text-sm leading-6 text-slate-600">
              {t(
                'Some symptoms may be associated with elevated blood glucose. If symptoms persist or have no clear cause, consult a doctor for an evaluation.',
              )}
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {[
            'Persistent or increased thirst',
            'Frequent urination',
            'Persistent tiredness or fatigue',
            'Blurred or unclear vision',
            'Unexplained weight loss',
            'Increased hunger',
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
            {t('When should you seek urgent medical help?')}
          </h4>

          <p className="mt-1 text-sm leading-6 text-red-800">
            {t(
              'Seek emergency care for persistent vomiting, difficulty breathing, confusion, or unusual severe drowsiness, especially with signs of high blood glucose.',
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
              {t('How can you confirm your blood glucose level?')}
            </h3>

            <p className="mt-1 text-sm leading-6 text-slate-600">
              {t(
                'A questionnaire alone cannot confirm or rule out diabetes. Blood glucose assessment relies on laboratory tests selected by a doctor based on your circumstances.',
              )}
            </p>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-200 p-4">
            <h4 className="font-semibold text-[#002855]">
              HbA1c – {t('Average blood glucose')}
            </h4>

            <p className="mt-2 text-sm leading-6 text-slate-600">
              {t(
                'Shows average blood glucose over approximately the previous two to three months.',
              )}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 p-4">
            <h4 className="font-semibold text-[#002855]">
              {t('Fasting blood glucose')}
            </h4>

            <p className="mt-2 text-sm leading-6 text-slate-600">
              {t(
                'Measures blood glucose after fasting for the period specified by your doctor or laboratory.',
              )}
            </p>
          </div>
        </div>

        <p className="mt-4 text-sm leading-6 text-slate-600">
          {t(
            'A doctor interprets test results alongside your health history and decides whether repeat or additional testing is needed.',
          )}
        </p>
      </Panel>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-slate-600" />

          <div>
            <h4 className="font-semibold text-slate-800">
              {t('Important medical information')}
            </h4>

            <p className="mt-1 text-sm leading-6 text-slate-600">
              {t(
                'This experimental AI assessment provides an initial indicator to help understand some risk factors. It does not diagnose diabetes or replace laboratory tests or consultation with a medical professional. Do not start or stop medicine based on this result.',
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
              : t('We can\'t load previous assessments right now.'),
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
      setError(t('Sign in first to start the assessment.'));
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
          t('We can\'t connect to the assessment service. Check your internet connection and try again.'),
        );
      } else {
        setError(
          cause instanceof Error
            ? cause.message
            : t('Something went wrong while completing the assessment. Try again.'),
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
          label="Type"
          required={false}
          placeholder="Choose an answer"
          options={[
            { value: 'male', label: 'Male' },
            { value: 'female', label: 'Female' },
          ]}
        />

        {binaryQuestions.map(([name, label]) => (
          <SelectField
            key={name}
            name={name}
            label={label}
            required={false}
            placeholder="Choose an answer"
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
                {t('Diabetes risk assessment')}
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                {t('Answer a few questions about your health and lifestyle to receive an initial health assessment.')}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
            <div className="flex items-start gap-2">
              <Info className="mt-0.5 h-5 w-5 shrink-0 text-amber-800" />

              <p className="text-sm leading-6 text-amber-900">
                {t(
                  'This is an experimental AI assessment. It provides an initial indicator to help understand risk factors, but it is not a medical diagnosis of diabetes.',
                )}
              </p>
            </div>
          </div>
        </div>

        {!ready ? (
          <p role="status" className="mt-4 text-sm text-slate-600">
            {t('Checking your session...')}
          </p>
        ) : !authenticated ? (
          <p className="mt-4 rounded-lg bg-amber-50 p-4 text-sm text-amber-900">
            {t('Sign in to complete the assessment and save your result.')}{' '}
            <Link href="/login" className="font-semibold underline">
              {t('Sign In')}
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
                  {t('Your basic health information')}
                </h3>

                <p className="mt-1 text-sm text-slate-500">
                  {t('This information helps us better understand your health.')}
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <NumberField
                  name="age"
                  label="Age"
                  min={18}
                  max={64}
                  unit="years"
                />

                <NumberField
                  name="height_cm"
                  label="Height"
                  min={100}
                  max={230}
                  unit="cm"
                />

                <NumberField
                  name="weight_kg"
                  label="Weight"
                  min={20}
                  max={350}
                  unit="kg"
                />

                <SelectField
                  name="genhlth"
                  label="How would you rate your general health?"
                  options={healthOptions}
                  required
                  placeholder="Choose an answer"
                />

                <NumberField
                  name="mental_days"
                  label="During the past 30 days, how many days was your mental health not good?"
                  min={0}
                  max={30}
                  unit="days"
                />

                <NumberField
                  name="physical_days"
                  label="During the past 30 days, how many days was your physical health not good?"
                  min={0}
                  max={30}
                  unit="days"
                />
              </div>
            </section>

            <div className="border-t border-slate-200" />

            <section className="space-y-4">
              <div>
                <h3 className="font-semibold text-[#002855]">
                  {t('Health and lifestyle')}
                </h3>

                <p className="mt-1 text-sm text-slate-500">
                  {t('Answer the following questions based on your current circumstances.')}
                </p>
              </div>

              {answerFields()}
            </section>

            <div className="border-t border-slate-200" />

            <section className="space-y-3">
              <div>
                <h3 className="font-semibold text-[#002855]">
                  {t('Education level (optional)')}
                </h3>

                <p className="mt-1 text-sm text-slate-500">
                  {t('You can skip this question if you prefer not to answer.')}
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <SelectField
                  name="education"
                  label="Highest education level completed"
                  required={false}
                  placeholder="Choose an answer or skip this question"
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
                  {t('Assessing your answers...')}
                </>
              ) : (
                <>
                  <Activity className="h-4 w-4" />
                  {t('Start diabetes risk assessment')}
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
            {t(error)}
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
            {t('Previous assessments')}
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            {t('Review results from assessments you have completed.')}
          </p>
        </div>

        {historyLoading ? (
          <p role="status" className="text-sm text-slate-600">
            {t('Loading previous assessments...')}
          </p>
        ) : historyError ? (
          <p role="alert" className="text-sm text-red-700">
            {t(historyError)}
          </p>
        ) : !authenticated ? (
          <p className="text-sm text-slate-600">
            {t('Sign in to view your previous assessments.')}
          </p>
        ) : history.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
            <ClipboardCheck className="mx-auto h-8 w-8 text-slate-400" />

            <p className="mt-2 font-medium text-slate-700">
              {t('You haven\'t completed any assessments yet.')}
            </p>

            <p className="mt-1 text-sm text-slate-500">
              {t('Any completed assessment result will be saved here.')}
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
                          : t('Assessment saved')}
                      </p>

                      <p className="mt-1 text-xs text-slate-500">
                        <bdi dir="ltr">
                          {item.date
                            ? new Date(item.date).toLocaleDateString(locale)
                            : t('Date unavailable')}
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
                        : t('Assessment saved successfully.')}
                    </p>

                    <p className="mt-3 text-xs leading-5 text-slate-500">
                      {t(
                        'This previous assessment is an initial indicator to help understand risk factors, not a medical diagnosis.',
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
