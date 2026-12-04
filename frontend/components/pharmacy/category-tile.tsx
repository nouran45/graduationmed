"use client"

// components/pharmacy/category-tile.tsx

import { useMemo, useState } from "react"
import Link from "next/link"
import { ArrowRight } from "lucide-react"
import {
    categoryIcon, categoryKeyOf, categoryNameOf, friendlyCategory, hue, isRealProduct,
} from "@/lib/pharmacy/categories"
import { useInView, useProductFeed } from "@/lib/pharmacy/hooks"
import { getImageUrl } from "@/lib/pharmacy/images"
import type { ApiCategory } from "@/lib/pharmacy/types"

export function CategoryTile({ category }: { category: ApiCategory }) {
    const [ref, seen] = useInView<HTMLDivElement>()
    const key = categoryKeyOf(category)
    const raw = categoryNameOf(category)
    const Icon = categoryIcon(raw)
    const h = hue(raw)

    // Loads only when the tile is near the screen.
    const feed = useProductFeed({ category_key: key }, 40, seen)
    const [broken, setBroken] = useState<string[]>([])

    const cover = useMemo(() => {
        for (const group of feed.groups.filter(isRealProduct)) {
            const url = getImageUrl(group)
            if (url && !broken.includes(url)) return url
        }
        return null
    }, [feed.groups, broken])

    return (
        <div ref={ref} className="h-full">
            <Link
                href={`/pharmacy/category/${encodeURIComponent(key)}`}
                className="group flex h-full flex-col overflow-hidden rounded-2xl border border-gray-100 bg-white transition-all hover:-translate-y-1 hover:border-primary/30 hover:shadow-xl"
            >
                <div className="flex aspect-[4/3] items-center justify-center overflow-hidden" style={{ background: `hsl(${h} 70% 96%)` }}>
                    {cover ? (
                        <img
                            src={cover}
                            alt=""
                            loading="lazy"
                            onError={() => setBroken((b) => [...b, cover])}
                            className="h-full w-full bg-white object-contain p-4 transition-transform duration-300 group-hover:scale-105"
                        />
                    ) : (
                        <span style={{ color: `hsl(${h} 45% 34%)` }}>
                            <Icon className="h-12 w-12" />
                        </span>
                    )}
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-gray-100 p-4">
                    <span className="min-w-0">
                        <span className="block truncate text-sm font-bold group-hover:text-primary">{friendlyCategory(raw)}</span>
                        <span className="block text-xs text-gray-400">
                            {typeof category.pharmacy_count === "number" && category.pharmacy_count > 0
                                ? `At ${category.pharmacy_count} pharmacies`
                                : "Browse products"}
                        </span>
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-gray-300 transition group-hover:translate-x-1 group-hover:text-primary" />
                </div>
            </Link>
        </div>
    )
}