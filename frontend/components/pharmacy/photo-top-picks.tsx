
"use client"

// components/pharmacy/photo-top-picks.tsx
// The "Top picks" row, filled with products whose picture actually loads.

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { ProductRow } from "@/components/pharmacy/product-carousel"
import { categoryKeyOf, isRealProduct } from "@/lib/pharmacy/categories"
import { useProductFeed } from "@/lib/pharmacy/hooks"
import { getImageUrl, imagesFirst } from "@/lib/pharmacy/images"
import { useLanguage } from "@/lib/i18n"
import type { ApiCategory } from "@/lib/pharmacy/types"

type Group = ReturnType<typeof useProductFeed>["groups"][number]

const TARGET = 12 // products to display
const STEP = 4 // categories searched at a time
const MAX = 20 // most categories to search

/** Loads one category and reports the products that carry an image address. */
function Source({ categoryKey, onDone }: { categoryKey: string; onDone: (key: string, found: Group[]) => void }) {
    const feed = useProductFeed({ category_key: categoryKey }, 176, true)
    const found = feed.groups.filter((g) => isRealProduct(g) && getImageUrl(g))
    const signature = found.map((g) => getImageUrl(g)).join("|")
    const latest = useRef(found)
    latest.current = found

    useEffect(() => {
        if (!feed.loading) onDone(categoryKey, latest.current)
    }, [categoryKey, feed.loading, signature, onDone])

    return null
}

export function PhotoTopPicks({ categories, fallback, loading }: {
    categories: ApiCategory[]
    fallback: Group[] // shown if no product photo can be found
    loading: boolean
}) {
    const { t } = useLanguage()

    const [limit, setLimit] = useState(STEP)
    const [results, setResults] = useState<Record<string, Group[]>>({})
    const [status, setStatus] = useState<Record<string, boolean>>({})
    const requested = useRef(new Set<string>())

    const keys = useMemo(() => categories.slice(0, MAX).map(categoryKeyOf), [categories])
    const active = keys.slice(0, limit)

    const onDone = useCallback((key: string, found: Group[]) => {
        setResults((r) => ({ ...r, [key]: found }))
    }, [])

    // Take one product from each category in turn, so the suggestions are varied.
    const candidates = useMemo(() => {
        const lists = keys.map((k) => results[k] ?? [])
        const longest = Math.max(0, ...lists.map((l) => l.length))
        const seen = new Set<string>()
        const out: { url: string; group: Group }[] = []

        for (let i = 0; i < longest; i++) {
            for (const list of lists) {
                const group = list[i]
                const url = group && getImageUrl(group)

                if (group && url && !seen.has(url)) {
                    seen.add(url)
                    out.push({ url, group })
                }
            }
        }

        return out
    }, [keys, results])

    // Check that each picture really loads. Broken links are left out.
    useEffect(() => {
        for (const { url } of candidates.slice(0, 60)) {
            if (requested.current.has(url)) continue

            requested.current.add(url)

            const img = new window.Image()
            img.onload = () => setStatus((s) => ({ ...s, [url]: true }))
            img.onerror = () => setStatus((s) => ({ ...s, [url]: false }))
            img.src = url
        }
    }, [candidates])

    const products = candidates
        .filter((c) => status[c.url])
        .slice(0, TARGET)
        .map((c) => c.group)

    const settled =
        active.every((k) => results[k]) &&
        candidates.slice(0, 60).every((c) => c.url in status)

    const searching =
        keys.length > 0 &&
        (products.length < TARGET && (!settled || limit < keys.length))

    // Not enough yet: search the next few categories.
    useEffect(() => {
        if (settled && products.length < TARGET && limit < keys.length) {
            setLimit((n) => n + STEP)
        }
    }, [settled, products.length, limit, keys.length])

    // Keep the loading state until there are photos to show, or the search has finished.
    const waiting = products.length === 0 && (loading || searching)

    return (
        <>
            {products.length < TARGET &&
                active.map((k) => (
                    <Source key={k} categoryKey={k} onDone={onDone} />
                ))}

            <ProductRow
                title={t("Top picks")}
                subtitle={t("Popular health essentials, available at many of our partner pharmacies.")}
                products={products.length > 0 ? products : imagesFirst(fallback)}
                loading={waiting}
            />
        </>
    )
}
