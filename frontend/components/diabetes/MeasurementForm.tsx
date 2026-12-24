import { Plus, Trash2 } from 'lucide-react';
import { useLanguage } from '@/lib/i18n';
import { contexts, testNames, units, type Draft } from '@/lib/diabetes/types';
import { field, secondary } from './ui';

export function MeasurementForm({
  rows,
  onChange,
  onAdd,
  onRemove,
}: {
  rows: Draft[];
  onChange: (id: number, patch: Partial<Draft>) => void;
  onAdd: () => void;
  onRemove: (id: number) => void;
}) {
  const { t } = useLanguage();

  return (
    <div className="space-y-4">
      {rows.map((row, index) => (
        <fieldset
          key={row.id}
          className="grid gap-4 rounded-xl border border-slate-200 p-4 sm:grid-cols-2"
        >
          <legend className="px-2 text-sm font-semibold text-[#002855]">
            {t('Measurement #{number}', { number: index + 1 })}
          </legend>

          {row.evidence && (
            <div className="rounded-lg bg-slate-50 p-3 text-sm sm:col-span-2">
              <p className="font-medium">
                {t('Data extracted from the report')}
                {row.page ? ` · ${t('Page')} ${row.page}` : ''}
              </p>
              <p className="break-words">{row.evidence}</p>
              {row.reference_range && (
                <p>{t('Reference range in the report: {range}', { range: row.reference_range })}</p>
              )}
              {row.duplicate && (
                <p>{t('This result may be a duplicate. Review it before saving.')}</p>
              )}
              {row.ocr_quality != null && row.ocr_quality < 75 && (
                <p>{t('The reading confidence is low. Check all values yourself.')}</p>
              )}
            </div>
          )}

          <label className="text-sm font-medium">
            {t('Test type')}
            <select
              className={field}
              value={row.test}
              required
              onChange={(event) => {
                const test = event.target.value as Draft['test'];
                onChange(row.id, {
                  test,
                  unit: units(test)[0] || '',
                  context: test === 'a1c' ? 'unknown' : '',
                  value: '',
                });
              }}
            >
              <option value="">{t('Select a test')}</option>
              {Object.entries(testNames).map(([key, value]) => (
                <option key={key} value={key}>{t(value)}</option>
              ))}
            </select>
          </label>

          <label className="text-sm font-medium">
            {t('Result')}
            <input
              className={field}
              type="number"
              step="any"
              min="0.00001"
              required
              value={row.value}
              onChange={(event) => onChange(row.id, { value: event.target.value })}
              placeholder={t('Enter the test result')}
            />
          </label>

          <label className="text-sm font-medium">
            {t('Unit')}
            <select
              className={field}
              required
              value={row.unit}
              onChange={(event) => onChange(row.id, { unit: event.target.value as Draft['unit'] })}
            >
              <option value="">{t('Select a unit')}</option>
              {units(row.test).map((unit) => <option key={unit}>{unit}</option>)}
            </select>
          </label>

          <label className="text-sm font-medium">
            {t('Test date (optional)')}
            <input
              type="date"
              className={field}
              value={row.date}
              onChange={(event) => onChange(row.id, { date: event.target.value })}
            />
          </label>

          {row.test === 'plasma_glucose' && (
            <label className="text-sm font-medium sm:col-span-2">
              {t('Glucose test type')}
              <select
                className={field}
                required
                value={row.context}
                onChange={(event) => onChange(row.id, { context: event.target.value as Draft['context'] })}
              >
                <option value="">{t('Select a test type')}</option>
                {Object.entries(contexts).map(([key, value]) => (
                  <option key={key} value={key}>{t(value)}</option>
                ))}
              </select>
            </label>
          )}

          {rows.length > 1 && (
            <button
              type="button"
              onClick={() => onRemove(row.id)}
              className="flex items-center gap-2 text-sm text-red-700"
            >
              <Trash2 size={16} />
              {t('Delete measurement #{number}', { number: index + 1 })}
            </button>
          )}
        </fieldset>
      ))}

      <button
        type="button"
        disabled={rows.length >= 12}
        onClick={onAdd}
        className={`${secondary} inline-flex items-center gap-2`}
      >
        <Plus size={16} />
        {t('Add test')}
      </button>
    </div>
  );
}
