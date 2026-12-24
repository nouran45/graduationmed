import { FileUp } from 'lucide-react';
import { useLanguage } from '@/lib/i18n';
import { Panel, primary } from './ui';

export function ReportUpload({
  file,
  busy,
  authenticated,
  onFile,
  onExtract,
}: {
  file: File | null;
  busy: boolean;
  authenticated: boolean;
  onFile: (file: File) => void;
  onExtract: () => void;
}) {
  const { t } = useLanguage();

  return (
    <Panel>
      <h2 className="text-xl font-semibold">{t('Upload a blood test')}</h2>
      <label className="block rounded-xl border-2 border-dashed border-slate-300 p-5 text-center">
        <FileUp className="mx-auto mb-3 text-[#00843D]" size={30} />
        <span className="font-medium">{t('Choose your report')}</span>
        <input
          type="file"
          accept=".pdf,.png,.jpg,.jpeg"
          disabled={busy}
          className="mt-4 block w-full text-sm"
          onChange={(event) => {
            const selectedFile = event.target.files?.[0];
            if (selectedFile) onFile(selectedFile);
            event.target.value = '';
          }}
        />
        <span className="mt-2 block text-sm text-slate-500">
          {t('PDF, PNG or JPEG · Up to 6 MB and 6 pages')}
        </span>
      </label>
      {file && <p className="break-all text-sm">{t('Selected: {name}', { name: file.name })}</p>}
      <button
        type="button"
        className={primary}
        disabled={!file || busy || !authenticated}
        onClick={onExtract}
      >
        {busy ? t('Reading report...') : t('Extract measurements')}
      </button>
      <p className="text-sm text-slate-600">
        {t('Check extracted values against your original report before continuing.')}
      </p>
    </Panel>
  );
}
