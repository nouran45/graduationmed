
'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import MediPet from '@/components/patient-dashboard/MediPet';
import { useMediPose } from '@/components/patient-dashboard/useMediPose';
import { ClipboardList, FileUp } from 'lucide-react';
import { getToken, ApiError } from '@/lib/auth-client';
import { diabetesApi } from '@/lib/diabetes/api';
import { validateRows, testNames, type Draft, type Mode, type Measurement, type Report, type Answer } from '@/lib/diabetes/types';
import { Panel, primary, secondary } from './ui';
import { MeasurementForm } from './MeasurementForm';
import { ReportUpload } from './ReportUpload';
import { MedicalInformation } from './MedicalInformation';
import { AssessmentResult } from './AssessmentResult';

function message(e: unknown) {
  if (e instanceof ApiError) {
    if (e.status === 401) return 'انتهت صلاحية جلسة تسجيل الدخول. سجل دخولك مرة تانية.';
    if (e.status === 429) return 'عدد الطلبات كبير جدًا. حاول تاني بعد شوية.';
    return e.message;
  }
  return e instanceof TypeError
    ? 'مش قادرين نوصل لسيرفر التقييم. اتأكد من اتصال الإنترنت وتشغيل الـ backend.'
    : e instanceof Error
      ? e.message
      : 'فشل التقييم. حاول مرة تانية.';
}

export function DiabetesAssessment() {
  const nextId = useRef(2);
  const fresh = (): Draft => ({ id: nextId.current++, test: '', value: '', unit: '', date: '', context: '' });

  const [mode, setMode] = useState<Mode>('manual');
  const [step, setStep] = useState(1);
  const [rows, setRows] = useState<Draft[]>([{ id: 1, test: 'a1c', value: '', unit: '%', date: '', context: 'unknown' }]);
  const [measurements, setMeasurements] = useState<Measurement[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [extracted, setExtracted] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [historyError, setHistoryError] = useState('');
  const [history, setHistory] = useState<Report[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [result, setResult] = useState<Report | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const sync = () => setAuthenticated(Boolean(getToken()));

    sync();
    setReady(true);
    window.addEventListener('focus', sync);
    window.addEventListener('storage', sync);

    if (getToken())
      diabetesApi.history(controller.signal)
        .then(items => {
          if (!controller.signal.aborted)
            setHistory(old => [...old, ...items.filter(item => !old.some(x => x.id === item.id))]);
        })
        .catch(e => {
          if (!controller.signal.aborted) setHistoryError(message(e));
        })
        .finally(() => {
          if (!controller.signal.aborted) setHistoryLoading(false);
        });
    else setHistoryLoading(false);

    return () => {
      controller.abort();
      window.removeEventListener('focus', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const { pose } = useMediPose({
    loading: busy,
    completionId: result?.id,
    needsReview: Boolean(result && !result.result.status.startsWith('Below')),
  });

  function choose(m: Mode) {
    if (m === mode || lock.current) return;
    if ((rows.some(r => r.value.trim()) || file) && !window.confirm('تغيير طريقة الإدخال وحذف البيانات اللي دخلتها؟')) return;
    setMode(m);
    setRows([fresh()]);
    setFile(null);
    setExtracted(false);
    setError('');
  }

  function pick(f: File) {
    setError('');
    if (f.size > 6 * 1024 * 1024 || !['application/pdf', 'image/png', 'image/jpeg'].includes(f.type)) {
      setError('اختار ملف PDF أو صورة PNG أو JPEG، ويكون حجمه لحد 6 ميجابايت.');
      return;
    }
    setFile(f);
    setExtracted(false);
    setRows([fresh()]);
  }

  async function extract() {
    if (!file || lock.current || !getToken()) return;
    lock.current = true;
    setBusy(true);
    setError('');

    try {
      const data = await diabetesApi.extract(file);
      if (!data.measurements.length) throw Error('ملقيناش أي نتائج تحاليل مدعومة في الملف. ادخل نتائجك يدويًا.');
      setRows(data.measurements.map(m => ({
        ...m,
        id: nextId.current++,
        value: String(m.value ?? ''),
        unit: m.unit ?? '',
        date: m.date ?? '',
        context: m.context ?? ''
      })));
      setExtracted(true);
    } catch (e) {
      setError(message(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  function advance(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    try {
      setMeasurements(validateRows(rows));
      setStep(2);
    } catch (e) {
      setError(message(e));
    }
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (lock.current) return;

    if (!getToken()) {
      setAuthenticated(false);
      setError('سجل دخولك الأول علشان تقدر تحفظ التقييم.');
      return;
    }

    const f = new FormData(e.currentTarget);
    const answer = (key: string): Answer => {
      const v = f.get(key);
      return v === 'yes' || v === 'no' ? v : 'unknown';
    };

    if (f.get('confirmed') !== 'on' || ['adult', 'pregnant', 'diagnosed'].some(k => answer(k) === 'unknown')) {
      setError('جاوب على كل الأسئلة المطلوبة وأكد صحة البيانات قبل المتابعة.');
      return;
    }

    lock.current = true;
    setBusy(true);
    setError('');

    try {
      const saved = await diabetesApi.save({
        adult: answer('adult') === 'yes',
        pregnant: answer('pregnant') === 'yes',
        diagnosed: answer('diagnosed') === 'yes',
        confirmed: true,
        method: mode,
        a1c_reliable: answer('reliable'),
        classic_symptoms: answer('symptoms'),
        measurements
      });

      setResult(saved);
      setHistory(old => [saved, ...old.filter(r => r.id !== saved.id)]);
      setFile(null);
      setStep(3);
    } catch (e) {
      setError(message(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  function restart() {
    setRows([fresh()]);
    setFile(null);
    setExtracted(false);
    setMode('manual');
    setResult(null);
    setError('');
    setStep(1);
  }

  return (
    <div className="space-y-6 text-[#002855]">
      <ol aria-label="مراحل التقييم" className="grid grid-cols-3 gap-3">
        {['التحاليل والقياسات', 'المعلومات الطبية', 'النتائج'].map((label, i) => (
          <li key={label} aria-current={step === i + 1 ? 'step' : undefined} className="text-sm font-medium">
            <div className={`mb - 2 h - 1.5 rounded - full ${ step >= i + 1 ? 'bg-[#00843D]' : 'bg-slate-200' } `} />
            {i + 1}. {label}
          </li>
        ))}
      </ol>

      {!ready ? (
        <p role="status">جاري التحقق من تسجيل الدخول...</p>
      ) : !authenticated && (
        <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
          تقدر تدخل نتائج التحاليل، لكن لازم{' '}
          <Link href="/login" className="font-semibold underline">تسجل دخولك</Link>
          {' '}علشان تقدر تستخرج البيانات أو تحفظ التقييم.
        </p>
      )}

      {step === 1 && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            {(['manual', 'uploaded'] as const).map(m => {
              const Icon = m === 'manual' ? ClipboardList : FileUp;
              return (
                <button
                  type="button"
                  key={m}
                  disabled={busy}
                  aria-pressed={mode === m}
                  onClick={() => choose(m)}
                  className={`rounded - xl border p - 5 text - left ${ mode === m ? 'border-[#00843D] bg-green-50' : 'border-slate-200 bg-white hover:bg-slate-50' } `}
                >
                  <Icon size={24} className="mb-3 text-[#00843D]" />
                  <strong className="block">{m === 'manual' ? 'إدخال النتائج يدويًا' : 'رفع تقرير التحاليل'}</strong>
                  <span className="mt-1 block text-sm text-slate-600">
                    {m === 'manual' ? 'ادخل نتائج التحاليل بنفسك.' : 'استخرج النتائج من ملف PDF أو صورة.'}
                  </span>
                </button>
              );
            })}
          </div>

          {mode === 'uploaded' && (
            <ReportUpload file={file} busy={busy} authenticated={authenticated} onFile={pick} onExtract={extract} />
          )}

          {(mode === 'manual' || extracted) && (
            <Panel>
              <h2 className="text-xl font-semibold">
                {mode === 'manual' ? 'نتائج تحاليل الدم' : 'مراجعة النتائج المستخرجة'}
              </h2>
              <p className="text-sm text-slate-600">
                ادخل نتيجة تحليل واحدة على الأقل، واستخدم نفس وحدات القياس المكتوبة في تقرير التحاليل.
              </p>
              <form onSubmit={advance} className="space-y-5">
                <fieldset disabled={busy} className="space-y-5">
                  <MeasurementForm
                    rows={rows}
                    onChange={(id, patch) => setRows(old => old.map(r => r.id === id ? { ...r, ...patch } : r))}
                    onAdd={() => {
                      const row = fresh();
                      setRows(old => old.length < 12 ? [...old, row] : old);
                    }}
                    onRemove={id => setRows(old => old.filter(r => r.id !== id))}
                  />
                  <button type="submit" className={primary}>متابعة للمعلومات الطبية</button>
                </fieldset>
              </form>
            </Panel>
          )}
        </>
      )}

      {step === 2 && (
        <Panel>
          <h2 className="text-xl font-semibold">المعلومات الطبية</h2>
          <div className="rounded-lg bg-slate-50 p-4 text-sm">
            {measurements.map((m, i) => (
              <p key={i}>{testNames[m.test]}: <strong>{m.value} {m.unit}</strong></p>
            ))}
          </div>
          <form onSubmit={submit} className="space-y-6">
            <fieldset disabled={busy}>
              <MedicalInformation measurements={measurements} />
            </fieldset>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={busy}
                className={secondary}
                onClick={() => {
                  setStep(1);
                  setError('');
                }}
              >
                رجوع
              </button>
              <button type="submit" disabled={busy || !authenticated} className={primary}>
                {busy ? 'جاري تحليل النتائج وحفظها...' : 'تحليل وحفظ النتائج'}
              </button>
            </div>
          </form>
        </Panel>
      )}

      {error && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </p>
      )}

      {step === 3 && result && (
        <div className="space-y-4" aria-live="polite">
          <p>تم حفظ التقييم بنجاح.</p>
          <MediPet pose={pose} size={120} />
          <AssessmentResult report={result} />
          <div className="flex flex-wrap gap-3">
            <button type="button" className={primary} onClick={restart}>بدء تقييم جديد</button>
            <Link className={secondary} href="/dashboard">العودة للوحة التحكم</Link>
          </div>
        </div>
      )}

      <section className="space-y-3 border-t border-slate-200 pt-6">
        <h2 className="text-lg font-semibold">التقييمات السابقة</h2>
        {historyLoading ? (
          <p role="status" className="text-sm">جاري تحميل سجل التقييمات...</p>
        ) : historyError ? (
          <p role="alert" className="text-sm text-red-700">{historyError}</p>
        ) : !authenticated ? (
          <p className="text-sm text-slate-600">سجل دخولك علشان تقدر تشوف التقييمات السابقة.</p>
        ) : !history.length ? (
          <p className="text-sm text-slate-600">مفيش تقييمات سابقة.</p>
        ) : (
          history.map(r => (
            <details key={r.id} className="rounded-xl border border-slate-200 bg-white p-4">
              <summary className="cursor-pointer font-medium">
                {r.date ? new Date(r.date).toLocaleDateString() : 'التاريخ غير متاح'} · {r.result.status}
              </summary>
              <div className="mt-3">
                <AssessmentResult report={r} />
              </div>
            </details>
          ))
        )}
      </section>
    </div>
  );
}
