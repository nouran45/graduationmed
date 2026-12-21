'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import MediPet from '@/components/patient-dashboard/MediPet';
import { useMediPose } from '@/components/patient-dashboard/useMediPose';
import { ApiError, getToken } from '@/lib/auth-client';
import { useLanguage } from '@/lib/i18n';
import { diabetesApi } from '@/lib/diabetes/api';
import type {
  Report,
  TransferNAMIContribution,
  TransferNAMIRequest,
} from '@/lib/diabetes/types';
import { field, Panel, primary } from './ui';

type Option = { value: string; label: string };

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

const featureLabels: Record<string, string> = {
  age_mid: 'Age',
  bmi: 'Body mass index',
  genhlth: 'General health',
  mental_days: 'Mental health',
  physical_days: 'Physical health',
  male: 'Sex',
  obese: 'Body mass index',
  smoke: 'Smoking',
  vape: 'Vaping',
  exercise: 'Physical activity',
  high_bp: 'High blood pressure',
  high_chol: 'High cholesterol',
  married: 'Marital status',
  alcohol_any: 'Alcohol use',
  age_group: 'Age group',
  income: 'Household income',
  education: 'Education',
  race: 'Race or ethnicity',
  state: 'Geographic area',
};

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
      <select className={field} name={name} required={required} defaultValue="">
        <option value="">{t(placeholder)}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>{t(option.label)}</option>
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
        {unit && <span className="mt-2 shrink-0 text-slate-600">{t(unit)}</span>}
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

function contributionLabel(
  feature: string,
  t: (text: string, values?: Record<string, string | number>) => string,
): string {
  const normalized = feature.replace(/^(num|bin|cat)__/, '');
  const name = Object.keys(featureLabels).find((key) => (
    normalized === key || normalized.startsWith(`${key}_`)
  ));
  if (!name) return t('Other health factor');
  return t(featureLabels[name]);
}

function getContributions(report: Report | null): TransferNAMIContribution[] {
  const value = report?.result.contributions;
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is TransferNAMIContribution => (
    typeof item === 'object'
    && item !== null
    && 'features' in item
    && Array.isArray(item.features)
    && item.features.every((feature) => typeof feature === 'string')
    && 'contribution' in item
    && typeof item.contribution === 'number'
    && 'kind' in item
    && (item.kind === 'main' || item.kind === 'interaction')
  ));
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
  const [history, setHistory] = useState<Report[]>([]);
  const [historyError, setHistoryError] = useState('');
  const [historyLoading, setHistoryLoading] = useState(false);
  const lock = useRef(false);
  const { pose } = useMediPose({
    loading: busy,
    completionId: result?.id,
    needsReview: false,
  });
  const numberFormat = new Intl.NumberFormat(
    language === 'ar' ? 'ar-EG-u-nu-latn' : 'en-US',
    { maximumFractionDigits: 5 },
  );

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
          setHistory(items.filter((item) => item.result.research_mode === 'adapted_questionnaire'));
        }
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setHistoryError(cause instanceof Error ? cause.message : t('Unable to load previous assessments.'));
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
      setError(t('Sign in before starting the assessment.'));
      return;
    }
    const form = new FormData(event.currentTarget);
    const request: TransferNAMIRequest = {
      research_mode: 'adapted_questionnaire',
      age: Number(form.get('age')),
      height_cm: Number(form.get('height_cm')),
      weight_kg: Number(form.get('weight_kg')),
      genhlth: Number(form.get('genhlth')),
      mental_days: Number(form.get('mental_days')),
      physical_days: Number(form.get('physical_days')),
      sex: form.get('sex') === 'male' || form.get('sex') === 'female'
        ? form.get('sex') as 'male' | 'female'
        : null,
      smoke: nullableBoolean(form.get('smoke')),
      vape: nullableBoolean(form.get('vape')),
      exercise: nullableBoolean(form.get('exercise')),
      high_bp: nullableBoolean(form.get('high_bp')),
      high_chol: nullableBoolean(form.get('high_chol')),
      married: nullableBoolean(form.get('married')),
      alcohol_any: nullableBoolean(form.get('alcohol_any')),
      education: nullableInteger(form.get('education')),
      income: null,
      race: null,
      state: null,
    };

    lock.current = true;
    setBusy(true);
    setError('');
    setResult(null);
    try {
      const saved = await diabetesApi.aiRisk(request);
      setResult(saved);
      setHistory((previous) => [saved, ...previous.filter((item) => item.id !== saved.id)]);
    } catch (cause) {
      if (cause instanceof ApiError) setError(cause.message);
      else if (cause instanceof TypeError) setError(t('Cannot connect to the assessment service.'));
      else setError(cause instanceof Error ? cause.message : t('Assessment could not be completed.'));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  const contributions = getContributions(result);
  const topContributions = contributions.slice(0, 8);
  const optionalResponseOptions: Option[] = [
    { value: 'yes', label: 'Yes' },
    { value: 'no', label: 'No' },
  ];

  function answerFields(required: boolean): ReactNode {
    return (
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          name="sex"
          label="Sex"
          required={required}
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
            required={required}
            placeholder="Choose an answer"
            options={optionalResponseOptions}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-5" dir="auto">
      <Panel>
        <div className="space-y-3">
          <h2 className="text-xl font-semibold">{t('AI Diabetes Risk Assessment')}</h2>
          <p className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">
            {t('Experimental AI assessment. This result is not a medical diagnosis.')}
          </p>
        </div>

        {!ready ? (
          <p role="status" className="text-sm text-slate-600">{t('Checking session…')}</p>
        ) : !authenticated ? (
          <p className="rounded-lg bg-amber-50 p-4 text-sm text-amber-900">
            {t('Sign in to run and save an assessment.')}{' '}
            <Link href="/login" className="font-semibold underline">{t('Sign in')}</Link>
          </p>
        ) : null}

        <form onSubmit={submit} className="space-y-6">
          <fieldset disabled={busy || !authenticated} className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <NumberField name="age" label="Age" min={18} max={64} unit="years" />
              <NumberField name="height_cm" label="Height" min={100} max={230} unit="cm" />
              <NumberField name="weight_kg" label="Weight" min={20} max={350} unit="kg" />
              <SelectField
                name="genhlth"
                label="In general, how would you rate your health?"
                options={healthOptions}
                required
                placeholder="Choose an answer"
              />
              <NumberField name="mental_days" label="Days when mental health was not good in the past 30 days" min={0} max={30} unit="days" />
              <NumberField name="physical_days" label="Days when physical health was not good in the past 30 days" min={0} max={30} unit="days" />
            </div>

            <section className="space-y-3">
              <h3 className="font-semibold">{t('Health and lifestyle')}</h3>
              {answerFields(false)}
            </section>

            <section className="space-y-3">
              <h3 className="font-semibold">{t('Education (optional)')}</h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <SelectField
                  name="education"
                  label="Highest education completed"
                  required={false}
                  placeholder="Choose an answer or skip"
                  options={educationOptions}
                />
              </div>
            </section>

            <button type="submit" className={primary} disabled={busy || !authenticated}>
              {busy ? t('Assessing…') : t('Assess Diabetes Risk')}
            </button>
          </fieldset>
        </form>

        {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}</p>}
      </Panel>

      {result && (
        <Panel>
          <div className="flex flex-wrap items-center gap-4">
            <MediPet pose={pose} size={100} />
            <div>
              <p className="text-sm font-semibold text-slate-600">{t('Experimental AI result')}</p>
              <h3 className="text-xl font-semibold">{t(result.result.status)}</h3>
              <p className="mt-2 text-sm text-slate-600">{t('Assessment score')}</p>
              <p className="text-3xl font-bold" dir="ltr">
                <bdi>{numberFormat.format(result.result.screening_score ?? 0)}</bdi>
              </p>
            </div>
          </div>
          <section className="space-y-2 border-t border-slate-200 pt-4">
            <h4 className="font-semibold">{t('Factors influencing this result')}</h4>
            <ul className="space-y-2">
              {topContributions.map((item, index) => (
                <li key={`${item.features.join('-')}-${index}`} className="flex flex-wrap justify-between gap-2 text-sm">
                  <span dir="auto">
                    {item.features.map((feature) => contributionLabel(feature, t)).join(` ${t('and')} `)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </Panel>
      )}

      <section className="space-y-3 border-t border-slate-200 pt-5">
        <h2 className="text-lg font-semibold">{t('Previous assessments')}</h2>
        {historyLoading ? (
          <p role="status" className="text-sm text-slate-600">{t('Loading previous assessments…')}</p>
        ) : historyError ? (
          <p role="alert" className="text-sm text-red-700">{historyError}</p>
        ) : !authenticated ? (
          <p className="text-sm text-slate-600">{t('Sign in to view previous assessments.')}</p>
        ) : history.length === 0 ? (
          <p className="text-sm text-slate-600">{t('No previous assessments yet.')}</p>
        ) : (
          history.map((item) => (
            <details key={item.id} className="rounded-xl border border-slate-200 bg-white p-4">
              <summary className="cursor-pointer font-medium">
                <bdi dir="ltr">{item.date ? new Date(item.date).toLocaleDateString(locale) : t('Date unavailable')}</bdi>
                {' · '}
                {t(item.result.status)}
              </summary>
              <p className="mt-2 text-sm text-slate-600">
                {t('Assessment score')}: {' '}
                <bdi dir="ltr">{numberFormat.format(item.result.screening_score ?? 0)}</bdi>
              </p>
            </details>
          ))
        )}
      </section>
    </div>
  );
}
