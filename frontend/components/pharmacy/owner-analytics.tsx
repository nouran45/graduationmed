"use client"

import { useEffect, useMemo, useState } from "react"
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { Activity, BarChart3, CircleDollarSign, PackageCheck, TrendingUp } from "lucide-react"
import { ApiError, apiJson } from "@/lib/auth-client"

type Order = {
  status: string
  created_at: string
  total_piastres: number
  payment_status: string
}
type OrderPage = { orders: Order[]; total: number }

export function OwnerAnalytics({ preview, pharmacyId }: { preview: boolean; pharmacyId: string }) {
  const [orders, setOrders] = useState<Order[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(!preview)
  const [error, setError] = useState("")
  const [days, setDays] = useState<7 | 30>(30)

  useEffect(() => {
    if (preview) return
    let active = true
    apiJson<OrderPage>("/api/pharmacy/orders?limit=100", {
      cache: "no-store",
      headers: { "X-Pharmacy-ID": pharmacyId },
    })
      .then(data => {
        if (!active) return
        setOrders(data.orders)
        setTotal(data.total)
        setError("")
      })
      .catch(error => {
        if (!active) return
        setError(error instanceof ApiError && error.status === 403
          ? "Your account cannot access pharmacy order analytics."
          : "Order analytics are temporarily unavailable.")
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [pharmacyId, preview])

  const { points, statuses, paidTotal } = useMemo(() => {
    const counts = new Map<string, number>()
    const statuses = new Map<string, number>()
    let paidTotal = 0
    for (const order of orders) {
      const state = order.status.replaceAll("_", " ")
      statuses.set(state, (statuses.get(state) || 0) + 1)
      const date = new Date(order.created_at)
      if (!Number.isNaN(date.getTime())) {
        const key = new Intl.DateTimeFormat("en-CA", {
          timeZone: "Africa/Cairo",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
        }).format(date)
        counts.set(key, (counts.get(key) || 0) + 1)
      }
      if (order.payment_status === "paid") paidTotal += order.total_piastres
    }
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Cairo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date())
    const end = new Date(`${today}T12:00:00Z`)
    const points = Array.from({ length: days }, (_, index) => {
      const date = new Date(end)
      date.setUTCDate(end.getUTCDate() - (days - index - 1))
      const key = date.toISOString().slice(0, 10)
      return { day: key.slice(5), orders: counts.get(key) || 0 }
    })
    return {
      points,
      statuses: [...statuses.entries()].sort((a, b) => b[1] - a[1]),
      paidTotal,
    }
  }, [orders, days])

  const ready = !preview && !loading && !error
  const cards = [
    { label: "Pharmacy orders", value: ready ? String(total) : "—", note: "All orders assigned to this pharmacy", icon: PackageCheck },
    { label: "Latest order records", value: ready ? String(orders.length) : "—", note: "Up to 100 recent records", icon: BarChart3 },
    { label: "Recorded payments", value: ready ? `EGP ${(paidTotal / 100).toFixed(2)}` : "—", note: "Collected payments in the latest records", icon: CircleDollarSign },
    { label: "Profit", value: "—", note: "Requires verified product costs", icon: TrendingUp },
  ]

  return <section className="mt-7 space-y-6" aria-label="Pharmacy analytics">
    <div><p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">Your pharmacy at a glance</p><h2 className="mt-2 text-2xl font-bold tracking-tight">Performance & insights</h2><p className="mt-2 text-sm leading-6 text-slate-500">A clear view of MediCheck orders and recorded payments.</p></div>
    {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
    {loading && <p role="status" className="text-sm text-slate-500">Loading order analytics…</p>}
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{cards.map(({ label, value, note, icon: Icon }) => <article key={label} className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm"><div className="flex items-center justify-between"><p className="text-sm font-medium text-slate-500">{label}</p><span className="rounded-xl bg-emerald-50 p-2.5 text-primary"><Icon size={19} aria-hidden="true" /></span></div><p className="mt-4 text-3xl font-bold tracking-tight text-secondary">{value}</p><p className="mt-2 text-xs leading-5 text-slate-500">{note}</p></article>)}</div>
    <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
      <article className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4"><div><h3 className="text-lg font-bold">Order activity</h3><p className="mt-1 text-sm text-slate-500">Daily pharmacy order creation · Cairo time · latest 100 records</p></div><div className="flex rounded-xl bg-slate-100 p-1" aria-label="Chart period">{([7, 30] as const).map(n => <button key={n} type="button" aria-pressed={days === n} onClick={() => setDays(n)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${days === n ? "bg-white text-secondary shadow-sm" : "text-slate-500"}`}>{n} days</button>)}</div></div>
        {loading || preview || error || orders.length === 0
          ? <div className="mt-5 flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 text-center"><Activity className="mb-3 text-emerald-600" size={28}/><p className="font-semibold text-slate-700">{loading ? "Loading activity…" : error ? "Activity is temporarily unavailable" : preview ? "Sign in with an approved pharmacy account to view real data." : "No MediCheck orders yet"}</p></div>
          : <div className="mt-6 h-64 w-full" role="img" aria-label={`Daily order activity over ${days} days`}><ResponsiveContainer width="100%" height="100%"><AreaChart data={points} margin={{ top: 8, right: 10, left: -22, bottom: 0 }}><defs><linearGradient id="orderFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#008b4a" stopOpacity={0.25}/><stop offset="95%" stopColor="#008b4a" stopOpacity={0.01}/></linearGradient></defs><CartesianGrid strokeDasharray="3 5" vertical={false} stroke="#e8eef2"/><XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#64748b" }} minTickGap={25}/><YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#64748b" }}/><Tooltip/><Area type="monotone" dataKey="orders" name="Orders" stroke="#008b4a" strokeWidth={3} fill="url(#orderFill)"/></AreaChart></ResponsiveContainer></div>}
        <p className="mt-4 text-xs leading-5 text-slate-500">{Math.max(total - orders.length, 0)} older order(s) are not included in this chart.</p>
      </article>
      <article className="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm"><h3 className="text-lg font-bold">Order status</h3><p className="mt-1 text-sm text-slate-500">Breakdown of the latest available records.</p>{ready && statuses.length > 0 ? <ul className="mt-7 space-y-5">{statuses.map(([status, count]) => <li key={status}><div className="flex justify-between gap-3 text-sm"><span className="capitalize text-slate-600">{status}</span><span className="font-bold">{count}</span></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${count / orders.length * 100}%` }}/></div></li>)}</ul> : <p className="mt-8 text-sm leading-6 text-slate-500">{loading ? "Loading…" : "No status breakdown available yet."}</p>}</article>
    </div>
  </section>
}
