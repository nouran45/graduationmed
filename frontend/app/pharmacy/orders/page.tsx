import Link from 'next/link';
import { ArrowLeft, ShoppingCart } from 'lucide-react';
import { PharmacyShell } from '@/components/pharmacy/shell';
import OrderHistory from '@/components/pharmacy/order-history';

export default function OrderHistoryPage() {
  return <PharmacyShell>
    <main className="container mx-auto max-w-5xl px-4 py-8 sm:py-12">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <Link href="/pharmacy" className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-700"><ArrowLeft className="h-4 w-4" /> Continue browsing</Link>
        <Link href="/pharmacy/cart" className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold"><ShoppingCart className="h-4 w-4" /> View cart</Link>
      </div>
      <OrderHistory />
    </main>
  </PharmacyShell>;
}
