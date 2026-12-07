"use client";
import { useEffect, useRef } from 'react';
import { X, FileText, Check } from 'lucide-react';
import type { Assessment } from '@/lib/patient-dashboard/api';
import s from './dashboard.module.css';

export default function RecordDialog({ record, onClose }: { record: Assessment; onClose: () => void }) {
 const ref = useRef<HTMLDialogElement>(null);
 useEffect(() => { const dialog=ref.current; const previous=document.activeElement; dialog?.showModal(); return ()=>{dialog?.close(); if(previous instanceof HTMLElement) previous.focus();}; }, []);
 return <dialog ref={ref} className={s.recordDialog} onCancel={event=>{event.preventDefault();onClose();}} onClick={event=>{if(event.target===event.currentTarget){const box=event.currentTarget.getBoundingClientRect();if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)onClose();}}} aria-labelledby="record-title">
  <header><span><FileText size={18}/> Assessment details</span><button onClick={onClose} aria-label="Close assessment"><X size={20}/></button></header>
  <div className={s.dialogContent}><span className={s.eyebrow}>{record.type.replaceAll('_',' ')} · {record.date || 'Date not recorded'}</span><h2 id="record-title">{record.condition}</h2><p className={s.dialogNote}>{record.type==="diabetes" ? "Saved diabetes assessment" : "Saved AI screening result · not a confirmed diagnosis."}</p>
  {record.type==="diabetes" && <div><p>{String(record.prediction?.guideline ?? "Legacy method unverified")}</p>{record.prediction?.confirmed===true && <p>Patient-confirmed · {String(record.prediction.method)}</p>}{typeof record.prediction?.score==="number" && <p>Screening score {record.prediction.score} · threshold {String(record.prediction.threshold)}</p>}{Array.isArray(record.prediction?.measurements) && record.prediction.measurements.map((row,i)=><p key={i}>{row.test==="a1c"?"HbA1c":"Plasma glucose"} · {row.value} {row.unit} · {row.interpretation} {row.attention}</p>)}</div>}
  <h3>Your submitted inputs</h3>{record.inputs&&Object.keys(record.inputs).length?<dl className={s.inputs}>{Object.entries(record.inputs).map(([key,value])=><div key={key}><dt>{key.replaceAll('_',' ')}</dt><dd>{typeof value==='object'?JSON.stringify(value):String(value??'Not recorded')}</dd></div>)}</dl>:<p>Original inputs were not saved with this record.</p>}
  {!!record.recommendations.length&&<><h3>Recorded recommendations</h3><ul>{record.recommendations.map((item,i)=><li key={i}>{item}</li>)}</ul></>}
  {record.prediction&&<details className={s.raw}><summary>Full saved output</summary><pre>{JSON.stringify(record.prediction,null,2)}</pre></details>}
  </div><footer><button className={s.primary} onClick={onClose}><Check size={16} aria-hidden="true"/> Done</button></footer>
 </dialog>;
}
