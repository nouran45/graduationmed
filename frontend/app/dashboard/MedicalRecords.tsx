"use client";
import { useState,useEffect } from 'react';
import Link from 'next/link';
import { authFetch } from '@/lib/auth-client';
import s from './dashboard.module.css';

type RecordEntry={id:string;condition?:string;date?:string;doctor?:string;symptoms?:string[];diagnosis?:string;treatment?:string;notes?:string};
export default function MedicalRecords(){
  const [query,setQuery]=useState('');
  const [rows,setRows]=useState<RecordEntry[]|null>(null);
  const [error,setError]=useState('');
  const [unavailable,setUnavailable]=useState(false);
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    setRows(null);setError('');
    const timer=setTimeout(async()=>{
      try{
        const response=await authFetch('/medical-records'+(query?'?search='+encodeURIComponent(query):''),{signal:controller.signal,cache:'no-store'});
        if(response.status===404){if(!controller.signal.aborted)setUnavailable(true);return;}
        if(!response.ok)throw new Error(response.status===404?'Medical documents are unavailable on this service.':'Unable to retrieve medical documents.');
        const items:unknown=await response.json();
        if(!Array.isArray(items))throw new Error('The service returned an unreadable record list.');
        if(!controller.signal.aborted)setRows(items.filter(r=>r&&typeof r.id==='string'));
      }catch(err){if(!controller.signal.aborted)setError(err instanceof Error?err.message:'Unable to retrieve records.');}
    },200);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[query,retry]);
  if(unavailable)return <section className={s.panel}><h2>Medical documents</h2><p>Document storage is unavailable on this service. Your saved screenings are available in assessment history.</p><Link href="/dashboard/assessments">Open assessment history</Link></section>;
  return <section className={s.panel}><div className={s.panelHeading}><h2>Medical documents</h2><Link href="/dashboard/assessments">Assessment records</Link></div>
  <div className={s.filters}><label><input aria-label="Search medical documents" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search medical documents"/></label></div>
  {error?<div role="alert" className={s.empty}><p>{error}</p><button onClick={()=>setRetry(n=>n+1)}>Try again</button></div>:!rows?<p role="status">Loading medical documents…</p>:!rows.length?<p>No matching documents.</p>:rows.map(r=><details key={r.id} className={s.record}><summary>{r.condition||'Medical document'} · {r.date||'Date unavailable'}</summary><dl className={s.inputs}>
  {Object.entries({Doctor:r.doctor,Symptoms:r.symptoms?.join(', '),Diagnosis:r.diagnosis,Treatment:r.treatment,Notes:r.notes}).filter(([,v])=>v).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></details>)}</section>;
}
