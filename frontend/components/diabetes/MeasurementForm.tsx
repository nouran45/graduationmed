import { Plus, Trash2 } from 'lucide-react';
import { contexts, testNames, units, type Draft } from '@/lib/diabetes/types';
import { field, secondary } from './ui';

export function MeasurementForm({
  rows,
  onChange,
  onAdd,
  onRemove
}: {
  rows: Draft[];
  onChange: (id: number, patch: Partial<Draft>) => void;
  onAdd: () => void;
  onRemove: (id: number) => void
}) {
  return (
    <div className="space-y-4">
      {rows.map((r, i) => (
        <fieldset key={r.id} className="grid gap-4 rounded-xl border border-slate-200 p-4 sm:grid-cols-2">
          <legend className="px-2 text-sm font-semibold text-[#002855]">القياس رقم {i + 1}</legend>

          {r.evidence && (
            <div className="rounded-lg bg-slate-50 p-3 text-sm sm:col-span-2">
              <p className="font-medium">
                تم استخراج البيانات من التقرير {r.page ? `· صفحة ${ r.page } ` : ''}
              </p>
              <p className="break-words">{r.evidence}</p>
              {r.reference_range && <p>النطاق المرجعي المذكور في التقرير: {r.reference_range}</p>}
              {r.duplicate && <p>ممكن تكون النتيجة دي مكررة. راجعها قبل الحفظ.</p>}
              {r.ocr_quality != null && r.ocr_quality < 75 && (
                <p>دقة قراءة البيانات منخفضة. اتأكد من كل القيم بنفسك.</p>
              )}
            </div>
          )}

          <label className="text-sm font-medium">
            نوع التحليل
            <select
              className={field}
              value={r.test}
              required
              onChange={e => {
                const test = e.target.value as Draft['test'];
                onChange(r.id, {
                  test,
                  unit: units(test)[0] || '',
                  context: test === 'a1c' ? 'unknown' : '',
                  value: ''
                });
              }}
            >
              <option value="">اختار التحليل</option>
              {Object.entries(testNames).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </label>

          <label className="text-sm font-medium">
            النتيجة
            <input
              className={field}
              type="number"
              step="any"
              min="0.00001"
              required
              value={r.value}
              onChange={e => onChange(r.id, { value: e.target.value })}
              placeholder="ادخل نتيجة التحليل"
            />
          </label>

          <label className="text-sm font-medium">
            وحدة القياس
            <select
              className={field}
              required
              value={r.unit}
              onChange={e => onChange(r.id, { unit: e.target.value as Draft['unit'] })}
            >
              <option value="">اختار وحدة القياس</option>
              {units(r.test).map(u => <option key={u}>{u}</option>)}
            </select>
          </label>

          <label className="text-sm font-medium">
            تاريخ التحليل (اختياري)
            <input
              type="date"
              className={field}
              value={r.date}
              onChange={e => onChange(r.id, { date: e.target.value })}
            />
          </label>

          {r.test === 'plasma_glucose' && (
            <label className="text-sm font-medium sm:col-span-2">
              نوع تحليل السكر
              <select
                className={field}
                required
                value={r.context}
                onChange={e => onChange(r.id, { context: e.target.value as Draft['context'] })}
              >
                <option value="">اختار نوع التحليل</option>
                {Object.entries(contexts).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </label>
          )}

          {rows.length > 1 && (
            <button
              type="button"
              onClick={() => onRemove(r.id)}
              className="flex items-center gap-2 text-sm text-red-700"
            >
              <Trash2 size={16} />
              حذف القياس رقم {i + 1}
            </button>
          )}
        </fieldset>
      ))}

      <button
        type="button"
        disabled={rows.length >= 12}
        onClick={onAdd}
        className={secondary + ' inline-flex items-center gap-2'}
      >
        <Plus size={16} />
        إضافة تحليل
      </button>
    </div>
  );
}
