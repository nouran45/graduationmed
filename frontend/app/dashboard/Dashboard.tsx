"use client";

import { useEffect, useMemo, useRef, useState } from 'react';
import ActivityHistory from './ActivityHistory';
import MedicalRecords from './MedicalRecords';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Activity, ArrowUpRight, FileText, Map, CalendarDays, FolderOpen, LayoutDashboard, LogOut, Menu, Package, Search, X } from 'lucide-react';
import { Logo } from '@/components/logo';
import { apiJson, logout } from '@/lib/auth-client';
import { dashboardApi, type DashboardData, type Assessment } from '@/lib/patient-dashboard/api';
import { riskLabel } from '@/lib/patient-dashboard/health';
import { SavedProducts } from '@/components/pharmacy/saved-products';
import { getPrescription, type PrescriptionResponse } from '@/lib/api/prescriptions';
import s from './dashboard.module.css';
import Overview from './Overview';
import FigmaOverview from './FigmaOverview';
import OrderHistory from './OrderHistory';

const navigation = [
  { href: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { href: '/dashboard/screenings', label: 'Screening map', icon: Map },
  { href: '/dashboard/assessments', label: 'Assessment history', icon: Activity },
  { href: '/dashboard/activity', label: 'Record activity', icon: CalendarDays },
  { href: '/dashboard/medical-history', label: 'Medical records', icon: FolderOpen },
  { href: '/dashboard/orders', label: 'Orders & saved', icon: Package },
  { href: '/dashboard/prescriptions', label: 'Prescriptions', icon: FileText },
];
const format = (value: unknown) => value == null ? 'Not recorded' : typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value);

function RecordCard({ record }: { record: Assessment }) {
  const risk = riskLabel(record);
  return <details id={record.id} className={s.record}>
    <summary><span className={s.recordIcon}><Activity size={19} /></span><span className={s.recordTitle}><strong>{record.condition}</strong><small>{record.type === 'unknown' ? 'Saved assessment' : record.type.replaceAll('_', ' ')} · {record.date || 'Date not recorded'}</small></span>{risk && <span className={s.badge} data-risk={risk}>{risk} risk</span>}<span className={s.expand}>+</span></summary>
    <div className={s.recordBody}><h3>Information you submitted</h3>{record.inputs && Object.keys(record.inputs).length ? <dl className={s.inputs}>{Object.entries(record.inputs).map(([key, value]) => <div key={key}><dt>{key.replaceAll('_', ' ')}</dt><dd>{format(value)}</dd></div>)}</dl> : <p>Original inputs were not saved with this assessment.</p>}
      {record.recommendations.length > 0 && <><h3>Recorded recommendations</h3><ul>{record.recommendations.map((text, i) => <li key={i}>{text}</li>)}</ul></>}
      {record.prediction && <details className={s.raw}><summary>View full saved result</summary><pre>{format(record.prediction)}</pre></details>}
      <small>AI screening results are not confirmed diagnoses.</small>
    </div>
  </details>;
}

function Prescriptions() {
  type Summary = Pick<PrescriptionResponse, 'prescription_id' | 'status' | 'created_at'> & { file: { original_name: string } };
  const [recent, setRecent] = useState<Summary[] | null>(null);
  const [listError, setListError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    apiJson<Summary[]>('/api/prescriptions', { signal: controller.signal, cache: 'no-store' })
      .then(rows => { if (!controller.signal.aborted) setRecent(rows); })
      .catch(() => { if (!controller.signal.aborted) setListError(true); });
    return () => controller.abort();
  }, []);
  const [id, setId] = useState('');
  const [record, setRecord] = useState<PrescriptionResponse | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return <section className={s.panel}><div className={s.panelHeading}><div><span className={s.eyebrow}>YOUR DOCUMENTS</span><h2>Prescriptions, in one place</h2></div><Link className={s.primary} href="/patient/prescriptions/upload">Upload prescription <ArrowUpRight size={16} /></Link></div><h3>Latest 20 uploads</h3>
    {listError ? <p role="alert">Recent uploads could not be loaded. You can still look up a prescription by ID.</p> :
      !recent ? <p role="status">Loading prescriptions…</p> : !recent.length ? <p>You have no uploaded prescriptions.</p> :
        <ul>{recent.map(rx => <li key={rx.prescription_id}><Link href={`/patient/prescriptions/${encodeURIComponent(rx.prescription_id)}`}>{rx.file.original_name}</Link> · {rx.status.replaceAll('_', ' ')} · {new Date(rx.created_at).toLocaleDateString()}</li>)}</ul>}
    <p>Use the confirmation ID to open an older prescription.</p>
    <form className={s.lookup} onSubmit={async event => { event.preventDefault(); if (busy || !id.trim()) return; setBusy(true); setError(''); setRecord(null); try { setRecord(await getPrescription(id.trim())); } catch (error) { setError(error instanceof Error ? error.message : 'Unable to retrieve prescription'); } finally { setBusy(false); } }}><label htmlFor="prescription-id">Prescription ID</label><div><input id="prescription-id" required maxLength={128} value={id} onChange={e => setId(e.target.value)} placeholder="Paste your prescription ID" /><button className={s.primary} disabled={busy}>{busy ? 'Opening…' : 'Find prescription'}</button></div></form>
    {error && <p role="alert" className={s.error}>{error}</p>}
    {record && <div className={s.prescription}><FileText size={28} /><h3>{record.file.original_name}</h3><span className={s.badge}>{record.status.replaceAll('_', ' ')}</span><p>Uploaded {new Date(record.created_at).toLocaleDateString()}</p>{record.reviewed_items.map(item => <p key={item.line_id}><strong>{item.confirmed_name}</strong> {item.strength} · {item.directions || 'Directions not recorded'}</p>)}<Link href={`/patient/prescriptions/${encodeURIComponent(record.prescription_id)}`}>Open full prescription →</Link></div>}
    <p className={s.note}>Keep the confirmation ID after each upload to open it here.</p></section>;
}

export default function Dashboard() {
  const path = usePathname();
  const active = navigation.find(item => item.href === path) ?? navigation[0];
  const overview = path === '/dashboard';
  const needsHistory = !['/dashboard/orders', '/dashboard/prescriptions'].includes(path);
  const assessmentsPage = path === '/dashboard/assessments';
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(true);
  const [menu, setMenu] = useState(false);
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const sidebar = useRef<HTMLElement>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  useEffect(() => { if (!needsHistory) return; const controller = new AbortController(); setLoading(true); setData(null); setError(''); dashboardApi.load(controller.signal).then(setData).catch(error => { if (!controller.signal.aborted) setError(error instanceof Error ? error.message : 'Unable to retrieve records'); }).finally(() => { if (!controller.signal.aborted) setLoading(false); }); return () => controller.abort(); }, [reload, needsHistory]);
  useEffect(() => {
    if (!menu) return;
    const focusable = sidebar.current?.querySelectorAll<HTMLElement>('a[href],button');
    if (!focusable?.length) return;
    const first = focusable[0], last = focusable[focusable.length - 1];
    first.focus();
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenu(false);
      if (event.key === 'Tab' && event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      if (event.key === 'Tab' && !event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    const desktop = matchMedia('(min-width:801px)');
    const close = () => { if (desktop.matches) setMenu(false); };
    desktop.addEventListener('change', close); document.addEventListener('keydown', keydown);
    return () => { desktop.removeEventListener('change', close); document.removeEventListener('keydown', keydown); menuTrigger.current?.focus(); };
  }, [menu]);
  const records = useMemo(() => [...(data?.assessments ?? [])].sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0)), [data]);
  const visible = records.filter(record => (filter === 'all' || record.type === filter) && `${record.condition} ${record.type}`.toLowerCase().includes(query.toLowerCase()));
  const types = [...new Set(records.map(record => record.type))];
  return <div className={s.app}>
    <aside ref={sidebar} id="patient-nav" className={`${s.sidebar} ${menu ? s.open : ''}`}><Link href="/" aria-label="ShifAI home"><Logo asLink={false} variant="dark" /></Link><button className={s.closeMenu} aria-label="Close navigation" onClick={() => setMenu(false)}><X /></button><span className={s.navLabel}>Patient workspace</span><nav>{navigation.map(item => <Link key={item.href} href={item.href} onClick={() => setMenu(false)} aria-current={path === item.href ? 'page' : undefined}><item.icon size={20} />{item.label}</Link>)}</nav><div className={s.sidebarBottom}><Link href="/pharmacy"><Package size={18} /> Visit pharmacy</Link><button onClick={() => void logout('/login')}><LogOut size={18} /> Sign out</button></div></aside>
    {menu && <button className={s.scrim} aria-label="Close navigation" onClick={() => setMenu(false)} />}
    <div className={s.main} inert={menu}><header className={s.top}><button ref={menuTrigger} aria-expanded={menu} aria-controls="patient-nav" className={s.menuButton} onClick={() => setMenu(true)} aria-label="Open navigation"><Menu /></button><span>My space <span className={s.slash}>/</span> <strong>{active.label}</strong></span><div><span className={s.private}><span /> Personal records</span><span className={s.avatar}>{data?.name.charAt(0).toUpperCase() || 'U'}</span></div></header>
      <main className={s.content}>
        <div className={s.heading}>
          <div>
            <h1>{overview ? 'Patient overview' : active.label}</h1>
            <p>{overview ? 'Review your assessments, visit Medi, or open your health records.' : 'Your personal records and next steps.'}</p>
          </div>
          {overview && <div className={s.headingActions}><Link href="/services" className={s.primary}>New assessment <ArrowUpRight size={16} /></Link></div>}
        </div>
        {needsHistory && error && <div role="alert" className={s.error}>{error} <button onClick={() => setReload(n => n + 1)}>Try again</button></div>}
        {overview && (data || loading) && <FigmaOverview records={records} name={data?.name ?? ''} loading={loading} />}
        {needsHistory && loading && !data && !overview ? <div className={s.skeleton} role="status">Loading your personal dashboard…</div> : data ? <>
          {path === '/dashboard/screenings' && <Overview records={records} mapOnly />}
          {path === '/dashboard/activity' && <ActivityHistory records={records} />}
          {path === '/dashboard/medical-history' && <MedicalRecords records={records} />}
          {assessmentsPage && <section className={s.panel}><div className={s.panelHeading}><div><h2>Saved assessments</h2></div></div><div className={s.filters}><label><Search size={18} /><input aria-label="Search assessments" placeholder="Search your assessments…" value={query} onChange={event => setQuery(event.target.value)} /></label><select aria-label="Assessment type" value={filter} onChange={event => setFilter(event.target.value)}><option value="all">All assessment types</option>{types.map(type => <option key={type} value={type}>{type.replaceAll('_', ' ')}</option>)}</select></div>{visible.length ? visible.map(record => <RecordCard key={record.id} record={record} />) : <div className={s.empty}><Activity size={32} /><h3>{records.length ? 'No matching assessments' : 'Your story starts here'}</h3><p>{records.length ? 'Try another search or assessment type.' : 'Your saved screenings will appear after your first assessment.'}</p><Link href="/services">Explore assessments →</Link></div>}</section>}
        </> : null}
        {path === '/dashboard/orders' && <><OrderHistory /><SavedProducts key={reload} /></>}{path === '/dashboard/prescriptions' && <Prescriptions />}
        <footer className={s.footer}>Screening results are saved assessments. Discuss medical decisions with your care team.</footer></main>

    </div></div>;
}