import { useEffect, useState } from "react"
import { pharmacyRequest } from "@/lib/api/pharmacy-applications"
import { getToken } from "@/lib/auth-client"

// Field names follow the PharmaSync expiry API guide. Confirm them against a live response.
export type ExpiryRecord = {
    expiry_record_id: number
    source_record_id: number
    expiry_date: string // YYYY-MM-DD
    synced_at: string | null
    product_id: number
    product_name: string | null
    product_name_ar: string | null
    barcode: string | null
    price: number | string | null
    category_name: string | null
    category_name_ar: string | null
    quantity_packs: number | string | null
}

export type ExpiryPage = { total: number; items: ExpiryRecord[] }

export type ExpiryFilter = "expired" | "week" | "month" | "quarter" | "all"

export const EXPIRY_FILTERS: { key: ExpiryFilter; label: string }[] = [
    { key: "expired", label: "منتهية الصلاحية" },
    { key: "week", label: "خلال 7 أيام" },
    { key: "month", label: "خلال 30 يومًا" },
    { key: "all", label: "كل السجلات" },
]

// The MediCheck backend route. It adds the PharmaSync token; the browser never holds it.
const EXPIRY_PATH = "/api/pharmacy-portal/expiry"

const DAY_MS = 86_400_000

/** Today's calendar date in Cairo as YYYY-MM-DD. */
export function cairoToday(now = new Date()) {
    return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Africa/Cairo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).format(now)
}

export function addDays(date: string, days: number) {
    return new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10)
}

export function daysLeft(expiry: string, today = cairoToday()) {
    return Math.round((Date.parse(expiry) - Date.parse(today)) / DAY_MS)
}

export function expiryParams(filter: ExpiryFilter, today = cairoToday()): Record<string, string> {
    if (filter === "expired") return { period: "expired" }
    if (filter === "week") return { from_date: today, to_date: addDays(today, 7) }
    if (filter === "month") return { from_date: today, to_date: addDays(today, 30) }
    if (filter === "quarter") return { from_date: today, to_date: addDays(today, 90) }
    return {}
}

export const PAGE_SIZE = 25

const FRESH_MS = 60_000
const TIMEOUT_MS = 45_000
const MAX_PARALLEL = 2
const MAX_ENTRIES = 100

// Lives outside the components, so data survives tab switches.
const cache = new Map<string, { page: ExpiryPage; at: number; version: number }>()
const inflight = new Map<string, Promise<void>>()

function expiryPath(filter: ExpiryFilter, q: string, offset: number) {
    const params = new URLSearchParams({
        ...expiryParams(filter),
        limit: String(PAGE_SIZE),
        offset: String(offset),
    })
    if (q) params.set("q", q)
    return `${EXPIRY_PATH}?${params}`
}

let active = 0
const waiting: Array<() => void> = []

/** At most two expiry requests at a time. The time limit starts when a request is actually sent. */
async function limited(path: string) {
    if (active >= MAX_PARALLEL) await new Promise<void>(resolve => waiting.push(resolve))
    else active++

    let timer: ReturnType<typeof setTimeout> | undefined
    const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("استغرق تحميل بيانات الصلاحية وقتًا طويلًا.")), TIMEOUT_MS)
    })

    try {
        return await Promise.race([pharmacyRequest<ExpiryPage>(path), timeout])
    } finally {
        clearTimeout(timer)
        const next = waiting.shift()
        if (next) next() // hand the slot straight to the next request
        else active--
    }
}

function load(key: string, path: string, version: number) {
    const id = `${version}|${key}`
    const running = inflight.get(id)
    if (running) return running

    const request = limited(path)
        .then(page => {
            if (!page || !Array.isArray(page.items) || typeof page.total !== "number") {
                throw new Error("استجابة غير صالحة من خدمة الصلاحية.")
            }
            if (cache.size >= MAX_ENTRIES) cache.clear()
            cache.set(key, { page, at: Date.now(), version })
        })
        .finally(() => {
            inflight.delete(id)
        })

    inflight.set(id, request)
    return request
}

/** Returns cached data at once and refreshes it in the background. A failure never removes it. */
export function useExpiry(
    filter: ExpiryFilter,
    { q = "", offset = 0, refreshKey = 0, enabled = true } = {},
) {
    const path = expiryPath(filter, q, offset)
    // The token in the key stops one account from seeing another account's cached rows.
    const key = `${enabled ? getToken() : ""}|${path}`
    const [, setDone] = useState(0)
    const [failure, setFailure] = useState<{ key: string; message: string } | null>(null)
    const [retries, setRetries] = useState(0)

    useEffect(() => {
        if (!enabled) return
        const hit = cache.get(key)
        if (hit && hit.version === refreshKey && Date.now() - hit.at < FRESH_MS) return
        let active = true
        setFailure(null)

        load(key, path, refreshKey)
            .then(() => { if (active) setDone(n => n + 1) })
            .catch(error => {
                if (active) setFailure({ key, message: error instanceof Error ? error.message : "تعذر تحميل بيانات الصلاحية." })
            })

        return () => { active = false }
    }, [enabled, key, path, refreshKey, retries])

    const page = enabled ? cache.get(key)?.page : undefined
    const error = failure?.key === key ? failure.message : ""

    return {
        page,
        error,
        loading: enabled && !page && !error,
        retry: () => setRetries(n => n + 1),
    }
}