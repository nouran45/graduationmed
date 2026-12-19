"use client";

import Link from 'next/link';
import { ShoppingCart } from 'lucide-react';
import OrderHistory from '@/components/pharmacy/order-history';
import { SavedProducts } from '@/components/pharmacy/saved-products';
import { useLanguage } from '@/lib/i18n';

export default function OrdersPage() {
  const { t } = useLanguage();

  return <div className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="text-2xl font-bold text-[#082C52]">{t("Orders & saved products")}</h1><p className="mt-1 text-sm text-slate-500">{t("Track orders and revisit your saved pharmacy products.")}</p></div>
      <Link href="/pharmacy/cart" className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-[#082C52]"><ShoppingCart className="h-4 w-4" /> {t("View cart")}</Link>
    </div>
    <OrderHistory />
    <SavedProducts />
  </div>;
}
