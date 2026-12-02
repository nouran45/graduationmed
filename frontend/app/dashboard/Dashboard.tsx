"use client";

import { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Activity, ArrowUpRight, FileText, Heart, LayoutDashboard, LogOut, Menu, Package, RefreshCw, Search, Sparkles, X } from 'lucide-react';
import { Logo } from '@/components/logo';
import { logout } from '@/lib/auth-client';
import { dashboardApi, type DashboardData, type Assessment } from '@/lib/patient-dashboard/api';
import { companionContext, riskLabel } from '@/lib/patient-dashboard/health';
import { getCart, type Cart } from '@/lib/pharmacy/cart';
import { getPrescription, type PrescriptionResponse } from '@/lib/api/prescriptions';
import s from './dashboard.module.css';
import Overview from './Overview';

const Companion = dynamic(() => import('@/components/patient-dashboard/Companion'), { ssr: false });
const navigation = [
  { href: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { href: '/dashboard/assessments', label: 'My assessments', icon: Activity },
  { href: '/dashboard/orders', label: 'Orders & cart', icon: Package },
  { href: '/dashboard/prescriptions', label: 'Prescriptions', icon: FileText },
];
const format = (value: unknown) => value == null ? 'Not recorded' : typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value);

function RecordCard({ record }: { record: Assessment }) {
  const risk = riskLabel(record);
  return <details className={s.record}>
    <summary><span className={s.recordIcon}><Activity size={19} /></span><span className={s.recordTitle}><strong>{record.condition}</strong><small>{record.type === 'unknown' ? 'Saved assessment' : record.type.replaceAll('_', ' ')} · {record.date || 'Date not recorded'}</small></span>{risk && <span className={s.badge} data-risk={risk}>{risk} risk</span>}<span className={s.expand}>+</span></summary>
    <div className={s.recordBody}><h3>Information you submitted</h3>{record.inputs && Object.keys(record.inputs).length ? <dl className={s.inputs}>{Object.entries(record.inputs).map(([key, value]) => <div key={key}><dt>{key.replaceAll('_', ' ')}</dt><dd>{format(value)}</dd></div>)}</dl> : <p>Original inputs were not saved with this assessment.</p>}
      {record.recommendations.length > 0 && <><h3>Recorded recommendations</h3><ul>{record.recommendations.map((text, i) => <li key={i}>{text}</li>)}</ul></>}
      {record.prediction && <details className={s.raw}><summary>View full saved result</summary><pre>{format(record.prediction)}</pre></details>}
      <small>AI screening results are not confirmed diagnoses.</small>
    </div>
  </details>;
}

function Orders() {
  const [cart, setCart] = useState<Cart | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => { let active = true; setError(''); setCart(null); getCart().then(value => { if (active) setCart(value); }).catch(error => { if (active) setError(error instanceof Error ? error.message : 'Unable to load cart'); }); return () => { active = false; }; }, [retry]);
  return <><section className={s.panel}><div className={s.panelHeading}><div><span className={s.eyebrow}>PHARMACY</span><h2>Your saved cart</h2></div><Link className={s.primary} href="/pharmacy/cart">Manage cart <ArrowUpRight size={16} /></Link></div>
    {error ? <div role="alert" className={s.empty}><p>{error}</p><button onClick={() => setRetry(n => n + 1)}>Try again</button></div> : !cart ? <p role="status">Loading your cart…</p> : cart.lines.length ? <div className={s.cartList}>{cart.lines.map(line => <div key={`${line.pharmacy_id}-${line.product_id}`}><Package size={20} /><span><strong>{line.product_name}</strong><small>{line.pharmacy_name} · Quantity {line.quantity}</small></span><b>{(line.unit_price_piastres * line.quantity / 100).toLocaleString('en-EG', { style: 'currency', currency: 'EGP' })}</b></div>)}</div> : <div className={s.empty}><Package size={32} /><h3>Your cart is ready when you are</h3><p>Compare pharmacy offers and add the products you need.</p><Link href="/pharmacy">Explore pharmacy →</Link></div>}
    <p className={s.note}>Cart prices are saved estimates. Availability and final pricing must be checked at checkout.</p></section><section className={s.panel}><h2>Order tracking</h2><p>Placed-order history is not available through the current backend. Items in your cart have not been ordered.</p></section></>;
}

function Prescriptions() {
  const [id, setId] = useState('');
  const [record, setRecord] = useState<PrescriptionResponse | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  return <section className={s.panel}><div className={s.panelHeading}><div><span className={s.eyebrow}>YOUR DOCUMENTS</span><h2>Prescriptions, in one place</h2></div><Link className={s.primary} href="/patient/prescriptions/upload">Upload prescription <ArrowUpRight size={16} /></Link></div><p>Open a prescription using the ID from your upload confirmation. The server verifies that it belongs to your account.</p>
    <form className={s.lookup} onSubmit={async event => { event.preventDefault(); if (busy || !id.trim()) return; setBusy(true); setError(''); setRecord(null); try { setRecord(await getPrescription(id.trim())); } catch (error) { setError(error instanceof Error ? error.message : 'Unable to retrieve prescription'); } finally { setBusy(false); } }}><label htmlFor="prescription-id">Prescription ID</label><div><input id="prescription-id" required maxLength={128} value={id} onChange={e => setId(e.target.value)} placeholder="Paste your prescription ID" /><button className={s.primary} disabled={busy}>{busy ? 'Opening…' : 'Find prescription'}</button></div></form>
    {error && <p role="alert" className={s.error}>{error}</p>}
    {record && <div className={s.prescription}><FileText size={28} /><h3>{record.file.original_name}</h3><span className={s.badge}>{record.status.replaceAll('_', ' ')}</span><p>Uploaded {new Date(record.created_at).toLocaleDateString()}</p>{record.reviewed_items.map(item => <p key={item.line_id}><strong>{item.confirmed_name}</strong> {item.strength} · {item.directions || 'Directions not recorded'}</p>)}<Link href={`/patient/prescriptions/${encodeURIComponent(record.prescription_id)}`}>Open full prescription →</Link></div>}
    <p className={s.note}>Automatic prescription history needs a patient-list endpoint. The current API supports upload and secure lookup by ID.</p></section>;
}

export default function Dashboard() {
  const path = usePathname();
  const active = navigation.find(item => item.href === path) ?? navigation[0];
  const overview = path === '/dashboard';
  const assessmentsPage = path === '/dashboard/assessments';
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(true);
  const [menu, setMenu] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [showCompanion, setShowCompanion] = useState(true);
  useEffect(() => { const controller = new AbortController(); setLoading(true); setError(''); dashboardApi.load(controller.signal).then(setData).catch(error => { if (!controller.signal.aborted) setError(error instanceof Error ? error.message : 'Unable to retrieve records'); }).finally(() => { if (!controller.signal.aborted) setLoading(false); }); return () => controller.abort(); }, [reload]);
  const records = useMemo(() => [...(data?.assessments ?? [])].sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0)), [data]);
  const context = useMemo(() => companionContext(records), [records]);
  const visible = records.filter(record => (filter === 'all' || record.type === filter) && `${record.condition} ${record.type}`.toLowerCase().includes(query.toLowerCase()));
  const types = [...new Set(records.map(record => record.type))];
  const withInputs = records.filter(record => record.inputs && Object.keys(record.inputs).length).length;
  return <div className={s.app}>
    <aside className={`${s.sidebar} ${menu ? s.open : ''}`}><Link href="/" aria-label="ShifAI home"><Logo asLink={false} /></Link><button className={s.closeMenu} aria-label="Close navigation" onClick={() => setMenu(false)}><X /></button><span className={s.navLabel}>MY HEALTH SPACE</span><nav>{navigation.map(item => <Link key={item.href} href={item.href} onClick={() => setMenu(false)} aria-current={path === item.href ? 'page' : undefined}><item.icon size={20} />{item.label}</Link>)}</nav><div className={s.sidebarBottom}><div className={s.support}><Heart size={22} /><strong>Small steps. Better care.</strong><p>Keep your records together and make room for yourself.</p><Link href="/services">Start an assessment →</Link></div><Link href="/pharmacy"><Package size={18} /> Visit pharmacy</Link><button onClick={() => void logout('/login')}><LogOut size={18} /> Sign out</button></div></aside>
    {menu && <button className={s.scrim} aria-label="Close navigation" onClick={() => setMenu(false)} />}
    <div className={s.main}><header className={s.top}><button className={s.menuButton} onClick={() => setMenu(true)} aria-label="Open navigation"><Menu /></button><span>My space <span className={s.slash}>/</span> <strong>{active.label}</strong></span><div><span className={s.private}><span /> Personal records</span><span className={s.avatar}>{data?.name.charAt(0).toUpperCase() || 'U'}</span></div></header>
    <main className={s.content}><div className={s.heading}><div><span className={s.eyebrow}>A LITTLE MORE CLARITY, EVERY DAY</span><h1>{overview ? `Hello, ${data?.name.split(' ')[0] || 'there'}` : active.label}</h1><p>{overview ? 'Your screenings, records, and care activity at a glance.' : 'Your personal records and next steps.'}</p></div><button className={s.refresh} disabled={loading} onClick={() => setReload(n => n + 1)}><RefreshCw size={17} className={loading ? s.spin : ''} /> Refresh records</button></div>
    {error && <div role="alert" className={s.error}>{error} <button onClick={() => setReload(n => n + 1)}>Try again</button></div>}
    {loading && !data ? <div className={s.skeleton} role="status">Loading your personal dashboard…</div> : (overview || assessmentsPage) && data ? <>
      {overview && <Overview name={data.name} records={records} companion={<Companion state={context.state} />} />}
      <section className={s.panel}><div className={s.panelHeading}><div><span className={s.eyebrow}>YOUR RECORDS</span><h2>{overview ? 'Recent assessments' : 'Assessment history'}</h2></div>{overview && <Link href="/dashboard/assessments">View all <ArrowUpRight size={16} /></Link>}</div><div className={s.filters}><label><Search size={18} /><input aria-label="Search assessments" placeholder="Search your assessments…" value={query} onChange={event => setQuery(event.target.value)} /></label><select aria-label="Assessment type" value={filter} onChange={event => setFilter(event.target.value)}><option value="all">All assessment types</option>{types.map(type => <option key={type} value={type}>{type.replaceAll('_', ' ')}</option>)}</select></div>{visible.length ? (overview ? visible.slice(0, 4) : visible).map(record => <RecordCard key={record.id} record={record} />) : <div className={s.empty}><Activity size={32} /><h3>{records.length ? 'No matching assessments' : 'Your story starts here'}</h3><p>{records.length ? 'Try another search or assessment type.' : 'Your saved screenings will appear after your first assessment.'}</p><Link href="/services">Explore assessments →</Link></div>}</section>
    </> : null}
    {path === '/dashboard/orders' && <Orders key={reload} />}{path === '/dashboard/prescriptions' && <Prescriptions />}
    <footer className={s.footer}>Your records belong to you. AI screenings support conversations with your care team.</footer></main>

    </div></div>;
}
