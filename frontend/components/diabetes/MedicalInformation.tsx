import type { Measurement } from '@/lib/diabetes/types';
import { useLanguage } from '@/lib/i18n';
import { Question } from './ui';

export function MedicalInformation({ measurements }: { measurements: Measurement[] }) {
  const { t } = useLanguage();

  return (
    <div className="space-y-6">
      <Question name="adult" label="Are you 18 or older?" />
      <Question name="pregnant" label="Are you currently pregnant?" />
      <Question
        name="diagnosed"
        label="Have you already been diagnosed with diabetes?"
        help="Do not include diabetes that occurred only during a previous pregnancy."
      />
      {measurements.some((measurement) => measurement.test === 'a1c') && (
        <Question
          name="reliable"
          label="Is your HbA1c result reliable?"
          help="Choose Yes only for a standardized laboratory test without known interference, such as anemia, recent transfusion or a hemoglobin variant. If unsure, choose Not sure."
          unknown
        />
      )}
      {measurements.some((measurement) => (
        measurement.test === 'plasma_glucose' && measurement.context === 'random'
      )) && (
        <Question
          name="symptoms"
          label="Did you have excessive thirst, frequent urination or unexplained weight loss when the random glucose test was taken?"
          unknown
        />
      )}
      <label className="flex items-start gap-3 rounded-xl bg-slate-50 p-4 text-sm">
        <input name="confirmed" type="checkbox" required className="mt-1 accent-green-700" />
        {t('I have checked the measurements against my report and confirm that the information is correct.')}
      </label>
    </div>
  );
}
