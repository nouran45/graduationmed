export type Mode = 'manual' | 'uploaded';
export type Answer = 'yes' | 'no' | 'unknown';
export type Test = 'a1c' | 'plasma_glucose';
export type Unit = '%' | 'mmol/mol' | 'mg/dL' | 'mmol/L';
export type Context = 'unknown' | 'fasting_8h' | 'random' | 'ogtt_75g_2h';
export interface Measurement { test: Test; value: number; unit: Unit; date: string | null; context: Context }
export interface Draft { id: number; test: Test | ''; value: string; unit: Unit | ''; date: string; context: Context | ''; evidence?: string; page?: number; duplicate?: boolean; ocr_quality?: number | null; reference_range?: string | null }
export interface Extracted { test: Test; value: number | null; unit: Unit | null; date: string | null; context: Context | null; evidence?: string; page?: number; duplicate?: boolean; ocr_quality?: number | null; reference_range?: string | null }
export interface LaboratoryRequest { adult: boolean; pregnant: boolean; diagnosed: boolean; confirmed: true; method: Mode; a1c_reliable: Answer; classic_symptoms: Answer; measurements: Measurement[] }
export interface Finding extends Measurement { interpretation: string; attention?: string; screening_range?: string }
export interface Report { id: string; date: string | null; result: { status: string; method?: Mode | 'questionnaire'; guideline?: string; explanation?: string; measurements?: Finding[]; score?: number; threshold?: number; confirmed?: boolean } }
export const testNames: Record<Test,string> = { a1c:'HbA1c', plasma_glucose:'Plasma glucose' };
export const contexts: Record<Context,string> = { unknown:'Not sure', fasting_8h:'Fasting (at least 8 hours)', random:'Random / non-fasting', ogtt_75g_2h:'2-hour glucose tolerance test (75 g)' };
export function units(test: Draft['test']): Unit[] { return test==='a1c'?['%','mmol/mol']:test==='plasma_glucose'?['mg/dL','mmol/L']:[]; }
export function validateRows(rows: Draft[]): Measurement[] {
 if (!rows.length || rows.length>12) throw Error('Enter between 1 and 12 measurements.');
 const today = new Date(); const localDate = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
 return rows.map((r,i)=>{ const value=Number(r.value); if(!r.test || !r.unit || !units(r.test).includes(r.unit) || !r.value.trim() || !Number.isFinite(value) || value<=0 || (r.test==='a1c' && r.unit==='%' && value>100) || (r.test==='plasma_glucose' && !r.context) || (r.date && r.date>localDate)) throw Error(`Check measurement ${i+1}: test, value, unit, date and test type.`); return {test:r.test,value,unit:r.unit,date:r.date||null,context:r.test==='a1c'?'unknown':r.context||'unknown'}; });
}
