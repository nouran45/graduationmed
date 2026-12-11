"use client";
import { useState } from 'react';
import { ChevronLeft, ChevronRight, FileText } from 'lucide-react';
import type { Assessment } from '@/lib/patient-dashboard/api';
import s from './dashboard.module.css';
import RecordDialog from './RecordDialog';

export default function ActivityHistory({records}:{records:Assessment[]}) {
 const [opened,setOpened]=useState<Assessment|null>(null);
 const [month,setMonth]=useState(()=>{const date=records.find(r=>Number.isFinite(Date.parse(r.date)))?.date; const d=date?new Date(date):new Date(); return new Date(d.getFullYear(),d.getMonth(),1);});
 const [day,setDay]=useState<number|null>(null);
 const [period,setPeriod]=useState(6);
 const monthRecords=records.filter(r=>{const d=new Date(r.date);return d.getMonth()===month.getMonth()&&d.getFullYear()===month.getFullYear();});
 const dayRecords=day?monthRecords.filter(r=>new Date(r.date).getDate()===day):monthRecords;
 const days=new Date(month.getFullYear(),month.getMonth()+1,0).getDate();
 const chart=Array.from({length:period},(_,i)=>{const d=new Date(month.getFullYear(),month.getMonth()-period+1+i,1);return {label:d.toLocaleDateString('en',{month:'short'}),count:records.filter(r=>{const date=new Date(r.date);return date.getFullYear()===d.getFullYear()&&date.getMonth()===d.getMonth();}).length};});
 const max=Math.max(1,...chart.map(item=>item.count));
return <><div className={s.analyticsGrid}>
 <section className={s.panel}><div className={s.panelHeading}><h2>Record calendar</h2><div className={s.monthControls}><button aria-label="Previous month" onClick={()=>{setMonth(new Date(month.getFullYear(),month.getMonth()-1,1));setDay(null);}}><ChevronLeft size={15}/></button><span>{month.toLocaleDateString('en',{month:'short',year:'numeric'})}</span><button aria-label="Next month" onClick={()=>{setMonth(new Date(month.getFullYear(),month.getMonth()+1,1));setDay(null);}}><ChevronRight size={15}/></button></div></div><div className={s.calendar}>{['S','M','T','W','T','F','S'].map((name,i)=><small key={i}>{name}</small>)}{Array.from({length:month.getDay()},(_,i)=><span key={`blank-${i}`}/>)}{Array.from({length:days},(_,i)=>{const n=i+1;const hasRecord=monthRecords.some(r=>new Date(r.date).getDate()===n);return <button key={n} aria-label={`${month.toLocaleDateString('en',{month:'long',year:'numeric'})} ${n}${hasRecord?', has assessments':''}`} aria-pressed={day===n} data-record={hasRecord} onClick={()=>setDay(day===n?null:n)}>{n}<i/></button>;})}</div><div className={s.calendarEvents}><h3>{day?`Records on day ${day}`:'This month'} <span>{dayRecords.length}</span></h3>{dayRecords.length?dayRecords.slice(0,3).map((r,i)=><button onClick={()=>setOpened(r)} key={r.id} data-tone={i%3}><span><FileText size={16}/></span><div><strong>{r.condition}</strong><small>{r.date}</small></div><span>↗</span></button>):<p>No assessments recorded {day?'on this date':'this month'}.</p>}</div></section>
 <section className={s.panel}><div className={s.panelHeading}><h2>Assessment activity</h2><select aria-label="Chart period" value={period} onChange={e=>setPeriod(Number(e.target.value))}><option value={6}>6 months</option><option value={3}>3 months</option></select></div><div className={s.bars}>{chart.map((item,i)=><button key={i} aria-label={`${item.label}: ${item.count} assessments. Show this month`} onClick={()=>{setMonth(new Date(month.getFullYear(),month.getMonth()-period+1+i,1));setDay(null);}}><span>{item.count}</span><div><i style={{height:`${item.count/max*100}%`}}/></div><small>{item.label}</small></button>)}</div><p className={s.note}>Saved assessments per month · not a health trend</p></section><section className={`${s.panel} ${s.recordMix}`}><h2>Record coverage</h2><div className={s.coverageRing} style={{background:`conic-gradient(#15968a ${records.length?records.filter(r=>r.inputs&&Object.keys(r.inputs).length).length/records.length*360:0}deg,#e5eeef 0)`}}><div><strong>{records.filter(r=>r.inputs&&Object.keys(r.inputs).length).length}<small> / {records.length}</small></strong><span>with inputs</span></div></div><p className={s.note}>Assessments with original submitted information.</p></section>
</div>{opened&&<RecordDialog record={opened} onClose={()=>setOpened(null)}/>}</>;
}
