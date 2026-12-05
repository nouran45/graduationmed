"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { motion } from "framer-motion"
import { ArrowUpRight, Search } from "lucide-react"
import { fetchProducts, getKnownPharmacies, registerPharmacies } from "@/lib/pharmacy/api"
import { useAsync } from "@/lib/pharmacy/hooks"
import { isFresh, timeAgo } from "@/lib/pharmacy/marketplace"
import type { ApiProduct } from "@/lib/pharmacy/types"

const newest = (times: string[]) => times.length ? times.reduce((a, b) => (new Date(b) > new Date(a) ? b : a)) : null

function PharmacyCard({ id, name, seedSync }: { id: string; name: string; seedSync: string | null }) {
    const { data, loading } = useAsync((s) => fetchProducts({ pharmacy_id: id, limit: 20 }, s), `ph-${id}`)
    const latest = newest([seedSync, ...(data?.items ?? []).map((i) => i.last_synced_at ?? null)].filter(Boolean) as string[])
    const status = !latest
        ? { label: "Inventory sync unknown", cls: "bg-slate-100 text-slate-600", dot: "bg-slate-400" }
        : isFresh(latest)
            ? { label: "Inventory up to date", cls: "bg-emerald-50 text-emerald-700", dot: "bg-emerald-500" }
            : { label: "Inventory may be outdated", cls: "bg-amber-50 text-amber-700", dot: "bg-amber-500" }

    return (
        <motion.div initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} whileHover={{ y: -4 }}>
            <Link href={`/pharmacy/store/${encodeURIComponent(id)}`} className="group block overflow-hidden rounded-2xl border border-slate-100 bg-white hover:shadow-xl">
                <div className="h-16 bg-gradient-to-r from-teal-800 to-emerald-500" />
                <div className="p-5 pt-0">
                    <div className="-mt-6 flex items-end justify-between">
                        <span aria-hidden className="flex h-14 w-14 items-center justify-center rounded-2xl border-4 border-white bg-emerald-50 text-xl font-bold text-teal-800">{name.trim().charAt(0).toUpperCase()}</span>
                        <ArrowUpRight className="h-4 w-4 text-slate-400 group-hover:text-teal-700" />
                    </div>
                    <h3 className="mt-3 truncate text-base font-bold text-slate-900">{name}</h3>
                    <p className="mt-1 text-xs text-slate-500">
                        {loading ? "Loading products…" : data ? `${data.total.toLocaleString("en-EG")} products` : "Product count unavailable"}
                    </p>
                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${status.cls}`}>
                            <span className={`h-1.5 w-1.5 rounded-full ${status.dot}`} />{status.label}
                        </span>
                        {latest && <span className="text-[11px] text-slate-400">Synced {timeAgo(latest)}</span>}
                    </div>
                </div>
            </Link>
        </motion.div>
    )
}

export function PharmacyDirectory({ seed }: { seed: ApiProduct[] }) {
    const pharmacies = useMemo(() => { registerPharmacies(seed); return getKnownPharmacies() }, [seed])
    const [query, setQuery] = useState("")
    const [showAll, setShowAll] = useState(false)
    const matches = pharmacies.filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase()))
    const visible = showAll || query ? matches : matches.slice(0, 6)
    const seedSync = (id: string) => newest(seed.filter((p) => String(p.pharmacy_id) === id && p.last_synced_at).map((p) => p.last_synced_at as string))

    if (!pharmacies.length) {
        return <p className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center text-sm text-slate-500">No pharmacies were found in the catalogue response.</p>
    }
    return (
        <div>
            <label className="mb-4 flex h-11 max-w-sm items-center gap-2 rounded-xl border border-slate-200 bg-white px-3">
                <Search className="h-4 w-4 text-slate-400" />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a pharmacy by name" aria-label="Find a pharmacy by name" className="w-full bg-transparent text-sm outline-none" />
            </label>
            {matches.length ? (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {visible.map((p) => <PharmacyCard key={p.id} id={p.id} name={p.name} seedSync={seedSync(p.id)} />)}
                </div>
            ) : <p className="text-sm text-slate-500">No pharmacy matches “{query}”.</p>}
            {!query && matches.length > 6 && (
                <button type="button" onClick={() => setShowAll((v) => !v)} className="mt-5 rounded-xl border border-slate-200 bg-white px-6 py-2.5 text-sm font-semibold">
                    {showAll ? "Show fewer" : `Show all ${matches.length} pharmacies`}
                </button>
            )}
        </div>
    )
}
