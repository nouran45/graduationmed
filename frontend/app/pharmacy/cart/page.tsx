"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Minus, Plus, ShoppingBag, ShoppingCart, Store, Trash2 } from "lucide-react";
import { PharmacyShell } from "@/components/pharmacy/shell";
import { ProductImage } from "@/components/pharmacy/product-card";
import { getCart, setCartQuantity, type Cart, type CartLine } from "@/lib/pharmacy/cart";

const money = (piastres: number) => (piastres / 100).toLocaleString("en-EG", { style: "currency", currency: "EGP" });
const total = (lines: CartLine[]) => lines.reduce((sum, line) => sum + line.unit_price_piastres * line.quantity, 0);

export default function CartPage() {
  const [cart, setCart] = useState<Cart | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const changing = useRef(false);

  useEffect(() => {
    let active = true;
    setError(""); setCart(null);
    getCart().then(value => { if (active) setCart(value); }).catch((err: unknown) => { if (active) setError(err instanceof Error ? err.message : "Could not load your cart."); });
    return () => { active = false; };
  }, [retry]);

  async function update(line: CartLine, quantity: number) {
    if (!cart || changing.current) return;
    changing.current = true; setBusy(true); setError("");
    try {
      const updated = await setCartQuantity(cart, line.pharmacy_id, line.product_id, quantity);
      setCart(updated);
      window.dispatchEvent(new CustomEvent("pharmacy-cart-updated", { detail: updated }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update your cart.");
      try {
        const latest = await getCart(); setCart(latest);
        window.dispatchEvent(new CustomEvent("pharmacy-cart-updated", { detail: latest }));
      } catch { setCart(null); setError("Could not recover your latest cart. Please try again."); }
    } finally { changing.current = false; setBusy(false); }
  }

  const lines = cart?.lines ?? [];
  const groups = new Map<string, CartLine[]>();
  for (const line of lines) groups.set(line.pharmacy_id, [...(groups.get(line.pharmacy_id) ?? []), line]);
  const count = lines.reduce((sum, line) => sum + line.quantity, 0);

  return <PharmacyShell>
    <main className="container mx-auto max-w-6xl px-4 py-8 sm:py-12">
      <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
        <div><Link href="/pharmacy" className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-700"><ArrowLeft className="h-4 w-4" /> Continue browsing</Link><h1 className="mt-3 text-3xl font-bold tracking-tight text-[#082C52]">Your cart</h1><p className="mt-1 text-sm text-slate-500">Review your products before checkout.</p></div>
        <Link href="/pharmacy/orders" className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-[#082C52]">My orders <ArrowRight className="h-4 w-4" /></Link>
      </div>
      {error && <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error}<button type="button" disabled={busy} className="font-semibold underline" onClick={() => setRetry(n => n + 1)}>Try again</button></div>}
      {!cart && !error && <div role="status" className="space-y-3"><p className="text-sm text-slate-500">Loading your cart…</p><div className="h-36 animate-pulse rounded-2xl bg-slate-200" /></div>}
      {cart && !lines.length && <section className="rounded-3xl border border-slate-200 bg-white px-6 py-16 text-center shadow-sm">
        <div className="mx-auto grid h-20 w-20 place-items-center rounded-3xl bg-emerald-50 text-emerald-700"><ShoppingBag className="h-10 w-10" /></div>
        <h2 className="mt-5 text-2xl font-bold text-[#082C52]">Your cart is empty</h2><p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-500">Explore participating pharmacies and add the products you need.</p>
        <Link href="/pharmacy" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-5 py-3 text-sm font-bold text-white hover:bg-emerald-800">Explore pharmacy <ArrowRight className="h-4 w-4" /></Link>
      </section>}
      {cart && lines.length > 0 && <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          {Array.from(groups, ([id, items]) => <section key={id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <header className="flex items-center gap-3 border-b border-slate-100 bg-slate-50/70 p-4"><span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-50 text-emerald-700"><Store className="h-5 w-5" /></span><div><h2 className="font-semibold text-[#082C52]">{items[0].pharmacy_name}</h2><p className="text-xs text-slate-500">{items.length} product{items.length === 1 ? "" : "s"}</p></div></header>
            <ul className="divide-y divide-slate-100 px-4">{items.map(line => <li key={line.product_id} className="flex flex-wrap items-center gap-4 py-5">
              <ProductImage name={line.product_name} className="h-16 w-16 shrink-0 rounded-xl" />
              <div className="min-w-0 flex-1"><Link href={`/pharmacy/product/${encodeURIComponent(line.product_id)}?pharmacy_id=${encodeURIComponent(line.pharmacy_id)}`} className="font-semibold text-[#082C52] hover:text-emerald-700">{line.product_name}</Link><p className="mt-1 text-xs text-slate-500">{money(line.unit_price_piastres)} per pack</p></div>
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center rounded-lg border border-slate-200"><button type="button" disabled={busy || line.quantity <= 1} aria-label={`Decrease quantity for ${line.product_name}`} onClick={() => void update(line, line.quantity - 1)} className="p-2 disabled:opacity-40"><Minus className="h-4 w-4" /></button><span aria-live="polite" className="min-w-7 text-center text-sm font-semibold tabular-nums">{line.quantity}</span><button type="button" disabled={busy || line.quantity >= 99} aria-label={`Increase quantity for ${line.product_name}`} onClick={() => void update(line, line.quantity + 1)} className="p-2 disabled:opacity-40"><Plus className="h-4 w-4" /></button></div>
                <span className="text-sm font-bold tabular-nums text-[#082C52]">{money(line.unit_price_piastres * line.quantity)}</span>
                <button type="button" disabled={busy} aria-label={`Remove ${line.product_name}`} onClick={() => void update(line, 0)} className="rounded-lg p-2 text-red-600 hover:bg-red-50 disabled:opacity-40"><Trash2 className="h-4 w-4" /></button>
              </div>
            </li>)}</ul>
            <footer className="flex justify-between border-t border-slate-100 p-4 text-sm"><span className="text-slate-500">Estimated pharmacy subtotal</span><strong className="text-[#082C52]">{money(total(items))}</strong></footer>
          </section>)}
        </div>
        <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:sticky lg:top-32">
          <h2 className="flex items-center gap-2 text-lg font-bold text-[#082C52]"><ShoppingCart className="h-5 w-5 text-emerald-700" /> Order summary</h2>
          <dl className="mt-5 space-y-3 text-sm"><div className="flex justify-between"><dt className="text-slate-500">Packs</dt><dd>{count}</dd></div><div className="flex justify-between"><dt className="text-slate-500">Pharmacies</dt><dd>{groups.size}</dd></div><div className="flex justify-between border-t border-slate-200 pt-4"><dt className="font-semibold">Estimated subtotal</dt><dd className="text-lg font-bold tabular-nums">{money(total(lines))}</dd></div></dl>
          <p className="mt-3 text-xs leading-5 text-slate-500">Final prices, stock and any additional charges are confirmed at checkout.</p>
          {busy ? <button disabled className="mt-5 w-full rounded-xl bg-slate-200 px-4 py-3 text-sm font-semibold text-slate-600">Updating cart…</button> : <Link href="/pharmacy/checkout" className="mt-5 flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white hover:bg-emerald-800">Review checkout <ArrowRight className="h-4 w-4" /></Link>}
        </aside>
      </div>}
    </main>
  </PharmacyShell>;
}
