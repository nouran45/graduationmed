"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Bookmark } from "lucide-react"
import { apiJson } from "@/lib/auth-client"
import { ProductImage } from "@/components/pharmacy/product-card"
import { useLanguage } from "@/lib/i18n"

type Saved = {
    product_id: string
    name: string
    category: string | null
    image_url: string | null
    is_medicine: boolean
    is_fridge: boolean
    href: string
}

const URL_BASE = "/api/saved-products"
const list = () => apiJson<Saved[]>(URL_BASE, { cache: "no-store" })
const remove = (id: string) => apiJson(`${URL_BASE}/${id}`, { method: "DELETE" })
const message = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong")

export function SaveProductButton({ product }: {
    product: {
        id: string; name: string; category?: string | null; imageUrl?: string | null
        isMedicine?: boolean; isFridge?: boolean
    }
}) {
    const [saved, setSaved] = useState(false)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState("")

    useEffect(() => {
        let active = true
        setSaved(false)
        list()
            .then((rows) => { if (active) setSaved(rows.some((r) => r.product_id === product.id)) })
            .catch(() => { })
        return () => { active = false }
    }, [product.id])

    async function toggle() {
        setBusy(true)
        setError("")
        try {
            if (saved) {
                await remove(product.id)
            } else {
                await apiJson(`${URL_BASE}/${product.id}`, {
                    method: "PUT",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        name: product.name,
                        category: product.category ?? null,
                        image_url: product.imageUrl ?? null,
                        is_medicine: !!product.isMedicine,
                        is_fridge: !!product.isFridge,
                        href: window.location.pathname + window.location.search,
                    }),
                })
            }
            setSaved(!saved)
        } catch (e) {
            setError(message(e))
        } finally {
            setBusy(false)
        }
    }

    return (
        <>
            <button type="button" onClick={() => void toggle()} disabled={busy} aria-pressed={saved}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-primary px-5 py-3 text-sm font-bold text-primary disabled:opacity-50">
                <Bookmark className="h-4 w-4" fill={saved ? "currentColor" : "none"} />
                {saved ? "Saved · Remove" : "Save product"}
            </button>
            {error && <p role="alert" className="mt-2 text-xs text-red-600">{error}</p>}
        </>
    )
}

export function SavedProducts() {
    const { t } = useLanguage()
    const [rows, setRows] = useState<Saved[] | null>(null)
    const [error, setError] = useState("")
    const [retry, setRetry] = useState(0)

    useEffect(() => {
        let active = true
        setError("")
        list()
            .then((value) => { if (active) setRows(value) })
            .catch((e) => { if (active) setError(message(e)) })
        return () => { active = false }
    }, [retry])

    async function drop(id: string) {
        setError("")
        try {
            await remove(id)
            setRows((current) => current?.filter((r) => r.product_id !== id) ?? null)
        } catch (e) {
            setError(message(e))
        }
    }

    return (
        <section className="my-5 rounded-3xl border border-gray-100 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-extrabold text-secondary">{t("Saved products")}</h2>
                <Link href="/pharmacy/cart" className="text-sm font-bold text-primary">{t("View cart →")}</Link>
            </div>
            {error && (
                <p role="alert" className="mt-3 text-sm text-red-600">
                    {t(message(error))} <button onClick={() => setRetry((n) => n + 1)}>{t("Try again")}</button>
                </p>
            )}
            {!rows ? (!error && <p role="status">{t("Loading saved products…")}</p>) : !rows.length ? (
                <p className="mt-3 text-sm text-gray-500">{t("Nothing saved yet.")} <Link href="/pharmacy">{t("Explore pharmacy →")}</Link></p>
            ) : (
                <ul className="mt-4 space-y-3">
                    {rows.map((r) => (
                        <li key={r.product_id} className="flex items-center gap-3 rounded-2xl border border-gray-100 p-3">
                            <ProductImage src={r.image_url} name={r.name} category={r.category}
                                isMedicine={r.is_medicine} isFridge={r.is_fridge} className="h-16 w-16 shrink-0" />
                            <Link href={r.href} dir="auto" className="min-w-0 flex-1 text-sm font-bold text-secondary">{r.name}</Link>
                            <button onClick={() => void drop(r.product_id)} aria-label={t("Remove {name}", { name: r.name })} className="text-xs font-bold text-red-600">{t("Remove")}</button>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    )
}