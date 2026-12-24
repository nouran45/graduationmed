import { useLanguage } from '@/lib/i18n';
import type { Report } from '@/lib/diabetes/types';
import { contexts, testNames } from '@/lib/diabetes/types';
import { Panel } from './ui';

export function AssessmentResult({ report }: { report: Report }) {
  const { t } = useLanguage();
  const result = report.result;

  return (
    <Panel>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
        {t('Clinical screening result')}
      </p>
      <h3 className="text-xl font-semibold text-[#002855]">{t(result.status)}</h3>
      {result.measurements?.map((measurement, index) => (
        <div key={index} className="rounded-xl border border-slate-200 p-4">
          <div className="flex flex-wrap justify-between gap-2">
            <strong>{t(testNames[measurement.test])}</strong>
            <strong className="text-xl">{measurement.value} {measurement.unit}</strong>
          </div>
          <p className="mt-2 text-sm text-slate-600">
            {measurement.date || t('Test date not recorded')}
            {measurement.test === 'plasma_glucose'
              ? ` · ${t(contexts[measurement.context])}`
              : ''}
          </p>
          <p className="mt-2 font-medium">{t(measurement.interpretation)}</p>
          {measurement.screening_range && (
            <p>{t(measurement.screening_range)}</p>
          )}
          {measurement.attention && (
            <p className="mt-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
              {t(measurement.attention)}
            </p>
          )}
        </div>
      ))}
      {result.score !== undefined && (
        <p>
          {t('Previous questionnaire score: {score} / threshold {threshold}', {
            score: result.score,
            threshold: result.threshold ?? '',
          })}
        </p>
      )}
      {result.explanation && (
        <p className="text-sm leading-relaxed text-slate-700">{t(result.explanation)}</p>
      )}
      <p className="text-xs text-slate-500">
        {result.guideline ? t(result.guideline) : ''}
        {result.confirmed ? ` · ${t('Patient-confirmed')}` : ''}
      </p>
      <p className="text-sm text-slate-600">{t('Screening is not a confirmed diagnosis.')}</p>
    </Panel>
  );
}
