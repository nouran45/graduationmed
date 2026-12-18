"use client"

// lib/pharmacy/use-categories.ts

import { useEffect, useState } from "react"
import { fetchCategories, isAbortError } from "./api"
import type { ApiCategory } from "./types"

/** Survives page navigation, so category bars render instantly on every revisit. */
const memo = new Map<string, ApiCategory[]>()

export function useCategories(pharmacyId?: string) {
    const scope = pharmacyId ?? "all"

    const [data, setData] = useState<ApiCategory[] | undefined>(() => memo.get(scope))
    const [loading, setLoading] = useState(() => !memo.has(scope))
    const [error, setError] = useState("")

    useEffect(() => {
        const controller = new AbortController()

        const apply = (list: ApiCategory[]) => {
            memo.set(scope, list)
            setData(list)
        }

        const cached = memo.get(scope)
        setData(cached)
        setLoading(!cached)
        setError("")

        fetchCategories(pharmacyId, controller.signal, apply)
            .then((list) => {
                if (controller.signal.aborted) return
                apply(list)
                setLoading(false)
            })
            .catch((e) => {
                if (controller.signal.aborted || isAbortError(e)) return
                setError(e instanceof Error ? e.message : "Categories could not be loaded.")
                setLoading(false)
            })

        return () => controller.abort()
    }, [pharmacyId, scope])

    return { data, loading, error }
}