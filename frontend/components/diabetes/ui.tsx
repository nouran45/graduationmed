import type { ReactNode } from 'react';
import { useLanguage } from '@/lib/i18n';
export const field='mt-2 block w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-slate-900 focus:border-[#00843D] focus:outline-none focus:ring-2 focus:ring-green-100';
export const primary='rounded-lg bg-[#00843D] px-5 py-3 font-semibold text-white hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-50';
export const secondary='rounded-lg border border-slate-300 bg-white px-4 py-3 font-medium text-[#002855] hover:bg-slate-50 disabled:opacity-50';
export function Panel({children}:{children:ReactNode}){return <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">{children}</section>}
export function Question({name,label,help,unknown=false}:{name:string;label:string;help?:string;unknown?:boolean}) {
  const { t } = useLanguage();

  return (
    <fieldset className="space-y-2">
      <legend className="font-medium text-[#002855]">{t(label)}</legend>
      {help && <p className="text-sm text-slate-600">{t(help)}</p>}
      <div className="flex flex-wrap gap-2">
        {(unknown ? ['yes', 'no', 'unknown'] : ['yes', 'no']).map(value => (
          <label key={value} className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 px-4 py-3 text-sm has-[:checked]:border-green-700 has-[:checked]:bg-green-50">
            <input type="radio" required name={name} value={value} className="accent-green-700" />
            {value === 'unknown' ? t('Not sure') : value === 'yes' ? t('Yes') : t('No')}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
