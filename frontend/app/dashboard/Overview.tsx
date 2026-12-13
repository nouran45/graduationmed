"use client";

import { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ArrowRight, ChevronRight, HeartPulse, Footprints, Leaf } from 'lucide-react';
import type { Assessment } from '@/lib/patient-dashboard/api';
import { companionContext, riskLabel } from '@/lib/patient-dashboard/health';
import RecordDialog from './RecordDialog';
import s from './studio.module.css';

const Companion = dynamic(() => import('@/components/patient-dashboard/Companion'), { ssr: false, loading: () => <img className={s.poster} src="/images/medi/idle.png" alt="Medi, your companion" /> });
const domains = [
  { key: 'heart', name: 'Heart', href: '/heart-assessment' },
  { key: 'kidney', name: 'Kidney', href: '/kidney-prediction' },
  { key: 'diabetes', name: 'Diabetes', href: '/diabetes-prediction' },
  { key: 'anemia', name: 'Anemia', href: '/anemia-prediction' }
];
const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
export function displayDate(value: string) { const d = new Date(value); return Number.isFinite(d.getTime()) ? dateFormat.format(d) : 'Date unavailable'; }

export default function Overview({ records, mapOnly = false, ready = true, loading = false }: { records: Assessment[]; mapOnly?: boolean; ready?: boolean; loading?: boolean }) {
  const [domain, setDomain] = useState(() => domains.find(d => d.key === records.find(r => domains.some(d => d.key === r.type))?.type)?.key ?? 'heart');
  const [opened, setOpened] = useState<Assessment | null>(null);
  const [checkin, setCheckin] = useState('');
  const selected = domains.find(d => d.key === domain)!;
  const matches = records.filter(r => r.type === domain);
  const latest = matches[0];
  const context = useMemo(() => companionContext(records), [records]);
  const sources = context.records.filter(r => context.state === 'gentle' ? ['moderate', 'high'].includes(riskLabel(r) ?? '') : context.state === 'encouraging');
  const displayInputs = Object.entries(latest?.inputs ?? {}).filter(([, v]) => v != null && typeof v !== 'object').slice(0, 3);
  return <>
    <div className={mapOnly ? s.mapOnly : s.overviewGrid}>
      {ready && <section className={s.atlas} aria-label="Screening map">
        <header className={s.sectionHead}><h2 className="text-lg font-semibold tracking-tight"><HeartPulse className="w-5 h-5" /> Screening map</h2>{!mapOnly && <Link href="/dashboard/screenings" aria-label="Explore screening map"><ArrowRight className="w-4 h-4" /></Link>}</header>
        <div className={s.mapBody}>
          <div className={s.anatomy}>{domain === 'anemia' || domain === 'diabetes' ? <img className={s.specialty} src={domain === 'anemia' ? '/models/blood-atlas.webp' : '/models/pancreas-atlas.webp'} alt={domain === 'anemia' ? 'Illustration of red blood cells' : 'Illustration of the pancreas'} /> : <><img src="/models/screening-atlas.webp" alt="Illustration locating the heart and kidneys" />
            {domains.slice(0, 2).map((d, i) => <button key={d.key} className={i ? s.kidneyPin : s.heartPin} aria-label={'Show ' + d.name + ' screenings'} aria-pressed={domain === d.key} onClick={() => setDomain(d.key)}>{d.name}</button>)}
          </>}</div>
          <div className={s.detail} aria-live="polite"><span>{latest ? displayDate(latest.date) : 'Screening record'}</span><h3>{selected.name} screening</h3>
            {latest ? <><p>{domain === 'diabetes' ? latest.condition : riskLabel(latest) ? 'Recorded risk: ' + riskLabel(latest) : latest.condition.toLowerCase() === selected.name.toLowerCase() + ' screening' ? 'Saved assessment' : latest.condition}</p><button className={s.cta} onClick={() => setOpened(latest)}>Open saved result <ArrowRight /></button>
              {displayInputs.length > 0 && <dl className={s.inputs}>{displayInputs.map(([k, v]) => <div key={k}><dt>{k.replaceAll('_', ' ')}</dt><dd>{String(v)}</dd></div>)}</dl>}</> : <><p>You have no saved {selected.name.toLowerCase()} screening.</p><Link className={s.cta} href={selected.href}>Start assessment <ArrowRight /></Link></>}
          </div>
        </div>
        <div className={s.detail}><h3>Screening coverage</h3><p>{context.coverage} of {domains.length} categories have a current result from the past 30 days.</p></div>
        <div className={s.domains} aria-label="Screening categories">{domains.map(d => <button key={d.key} onClick={() => setDomain(d.key)} aria-pressed={domain === d.key}>{d.name}</button>)}</div>
      </section>}

      {!mapOnly && <section className={s.habitat}><header className={s.sectionHead}><h2><Leaf /> Your companion</h2></header>
        <Companion loading={loading} checkedIn={Boolean(checkin)} state={context.state} />
        <div className={s.caption}><h3>{context.state === 'gentle' ? 'Medi is here with you' : context.state === 'encouraging' ? 'A little wave from Medi' : 'Meet Medi'}</h3>
          <p>{context.state === 'neutral' ? 'Medi is here while you explore your records.' : 'Based on your recent screening records.'}</p>
          <details><summary>Why this pose?</summary><p>{context.explanation}</p>{sources.map(r => <button key={r.id} className={s.textLink} onClick={() => setOpened(r)}>{r.type} · {displayDate(r.date)} <ChevronRight /></button>)}</details></div>
      </section>}
    </div>
    {ready && (mapOnly ? <section className={s.history}><header><h2>{selected.name} records</h2><Link href={selected.href}>New assessment <ArrowRight /></Link></header>
      {matches.length ? matches.map(r => <button key={r.id} className={s.row} onClick={() => setOpened(r)}><span>{displayDate(r.date)}</span><strong>{r.condition}</strong><ChevronRight /></button>) : <p>No saved records for this screening.</p>}
    </section> : <>
      <section className={s.history}><header><h2>Recent assessments</h2><Link href="/dashboard/assessments">View history <ArrowRight /></Link></header>
        {records.length ? records.slice(0, 3).map(r => <button key={r.id} className={s.row} onClick={() => setOpened(r)}><span>{displayDate(r.date)}</span><strong>{r.condition}</strong><ChevronRight /></button>) : <p>Your completed assessments will appear here.</p>}</section>
      <details className={s.checkin}><summary><Footprints /> Daily check-in <ChevronRight /></summary><p>How are you feeling today? This check-in lasts for this visit.</p>
        <div>{['Tired', 'Okay', 'Energetic'].map(choice => <button key={choice} aria-pressed={choice === checkin} onClick={() => setCheckin(choice)}>{choice}</button>)}</div>
        {checkin && <p role="status">You checked in as {checkin.toLowerCase()}.</p>}</details>
    </>)}
    {ready && !mapOnly && <nav aria-label="Health records and activity" className={s.history}><header><h2>Records and activity</h2></header>{[["/dashboard/medical-history", "Medical records"], ["/dashboard/activity", "Record activity"], ["/lab-assessments", "Laboratory assessments"]].map(([href, label]) => <Link key={href} href={href} className="flex items-center justify-between border-t py-4 font-medium">{label}<ArrowRight size={16} /></Link>)}</nav>}
    {opened && <RecordDialog record={opened} onClose={() => setOpened(null)} />}
  </>;
}