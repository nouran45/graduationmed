import type {
    ApiCategory,
    ApiProduct,
    DiscountParams,
    ListResponse,
    PharmacyRef,
    ProductParams,
} from "./types"
import { toNumber } from "./marketplace"

/* ---------- configuration ---------- */

const TTL_MS = 60_000
const STALE_MS = 10 * 60_000
const MAX_CACHE = 300
const MAX_CONCURRENT = 6
const MAX_LOW_CONCURRENT = 3 // background work can never starve visible work
const MAX_UPSTREAM_LIMIT = 100
const REQUEST_TIMEOUT_MS = 8_000
const FANOUT_SOFT_DEADLINE_MS = 2_000 // show what we have if one pharmacy is slow
const VERIFY_MAX_PAGES = 3 // per pharmacy, per category (was up to 500, sequential)
const VERIFY_PARALLEL = 3

const PHARMACY_STORE_KEY = "mc_pharmacies_v1"
const PHARMACY_STORE_TTL = 24 * 3600 * 1000
const VERDICT_STORE_KEY = "mc_cat_stock_v1"
const VERDICT_TTL = 30 * 60_000

export type Priority = "high" | "low"

/* ---------- errors ---------- */

export class ApiError extends Error {
    status: number

    constructor(status: number, message: string) {
        super(message)
        this.name = "ApiError"
        this.status = status
    }
}

export function isAbortError(e: unknown) {
    return e instanceof Error && e.name === "AbortError"
}

/* ---------- cache ---------- */

type CacheEntry = { exp: number; stale: number; data: unknown }

const cache = new Map<string, CacheEntry>()
const inflight = new Map<string, Promise<unknown>>()
const pharmacyRegistry = new Map<string, string>()

let cacheVersion = 0

export function invalidateApiCache() {
    cacheVersion++
    cache.clear()
    inflight.clear()
    verdicts.clear()
    try {
        if (typeof window !== "undefined") localStorage.removeItem(VERDICT_STORE_KEY)
    } catch {
        /* storage unavailable */
    }
}

/* ---------- query strings ---------- */

function qs(values: Record<string, string | number | boolean | undefined | null>) {
    const p = new URLSearchParams()
    for (const [k, v] of Object.entries(values)) {
        if (v !== undefined && v !== null && v !== "" && v !== false) p.set(k, String(v))
    }
    const s = p.toString()
    return s ? `?${s}` : ""
}

/* ---------- abort handling ---------- */

function withSignal<T>(p: Promise<T>, signal?: AbortSignal): Promise<T> {
    if (!signal) return p

    return new Promise<T>((resolve, reject) => {
        const onAbort = () => reject(new DOMException("Aborted", "AbortError"))

        if (signal.aborted) {
            onAbort()
            return
        }

        signal.addEventListener("abort", onAbort, { once: true })

        p.then(
            (value) => {
                signal.removeEventListener("abort", onAbort)
                resolve(value)
            },
            (error) => {
                signal.removeEventListener("abort", onAbort)
                reject(error)
            }
        )
    })
}

/* ---------- priority concurrency limiter ---------- */
/* Visible requests ("high") always jump ahead of background work ("low"). */

let activeHigh = 0
let activeLow = 0
const queueHigh: Array<() => void> = []
const queueLow: Array<() => void> = []

function pump() {
    while (activeHigh + activeLow < MAX_CONCURRENT) {
        if (queueHigh.length) {
            activeHigh++
            queueHigh.shift()!()
        } else if (queueLow.length && activeLow < MAX_LOW_CONCURRENT) {
            activeLow++
            queueLow.shift()!()
        } else {
            return
        }
    }
}

function acquire(priority: Priority) {
    return new Promise<void>((resolve) => {
        ; (priority === "high" ? queueHigh : queueLow).push(resolve)
        pump()
    })
}

function release(priority: Priority) {
    if (priority === "high") activeHigh--
    else activeLow--
    pump()
}

/* ---------- network requests ---------- */

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function request(url: string, priority: Priority): Promise<unknown> {
    await acquire(priority)

    try {
        for (let attempt = 0; ; attempt++) {
            // Hard timeout: a hanging request must never freeze the UI.
            const ctrl = new AbortController()
            const timer = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS)

            try {
                const response = await fetch(url, { cache: "no-store", signal: ctrl.signal })

                if (response.ok) return await response.json()

                // One fast retry for transient gateway errors.
                if ([502, 503, 504].includes(response.status) && attempt < 1) {
                    await sleep(300)
                    continue
                }

                throw new ApiError(
                    response.status,
                    response.status === 404
                        ? "This item could not be found."
                        : response.status >= 500
                            ? "The pharmacy catalogue is taking too long to respond. Please try again in a moment."
                            : `The catalogue request failed (HTTP ${response.status}).`
                )
            } catch (e) {
                if (e instanceof ApiError) throw e

                // Network error or our own timeout: retry once, quickly.
                if (attempt < 1) {
                    await sleep(300)
                    continue
                }

                throw new ApiError(
                    503,
                    "Could not reach the pharmacy catalogue. Check your connection and try again."
                )
            } finally {
                clearTimeout(timer)
            }
        }
    } finally {
        release(priority)
    }
}

/* ---------- cached request ---------- */

function startRequest(url: string, priority: Priority): Promise<unknown> {
    const existing = inflight.get(url)
    if (existing) return existing

    const version = cacheVersion

    const p: Promise<unknown> = request(url, priority)
        .then((data) => {
            if (version === cacheVersion) {
                if (cache.size >= MAX_CACHE) {
                    const oldest = cache.keys().next().value
                    if (oldest !== undefined) cache.delete(oldest)
                }

                const now = Date.now()
                cache.delete(url) // re-insert so eviction order is LRU-ish
                cache.set(url, { exp: now + TTL_MS, stale: now + STALE_MS, data })
            }
            return data
        })
        .catch((error) => {
            const hit = cache.get(url)
            if (hit && hit.stale > Date.now()) return hit.data
            throw error
        })
        .finally(() => {
            if (inflight.get(url) === p) inflight.delete(url)
        })

    inflight.set(url, p)
    return p
}

/**
 * GET with TTL cache, stale-while-revalidate, in-flight dedupe, stale-on-error.
 */
async function getJson<T>(
    url: string,
    signal?: AbortSignal,
    priority: Priority = "high"
): Promise<T> {
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError")

    const now = Date.now()
    const hit = cache.get(url)

    if (hit && hit.exp > now) return hit.data as T

    if (hit && hit.stale > now) {
        void startRequest(url, "low").catch(() => {
            /* keep stale data if background refresh fails */
        })
        return hit.data as T
    }

    return withSignal(startRequest(url, priority) as Promise<T>, signal)
}

/** Warm the cache without ever blocking visible requests. */
function prefetch(url: string) {
    const hit = cache.get(url)
    if (hit && hit.exp > Date.now()) return
    void startRequest(url, "low").catch(() => { })
}

/* ---------- response parsing ---------- */

function unwrapList<T>(raw: unknown): { items: T[]; total: number } {
    if (Array.isArray(raw)) return { items: raw as T[], total: raw.length }

    const r = (raw ?? {}) as Record<string, unknown>
    const found = [r.items, r.data, r.results].find(Array.isArray) as T[] | undefined
    const items = found ?? []

    return { items, total: typeof r.total === "number" ? r.total : items.length }
}

function unwrapPage<T>(raw: unknown): { items: T[]; total: number; hasTotal: boolean } {
    if (Array.isArray(raw)) {
        return { items: raw as T[], total: raw.length, hasTotal: false }
    }

    const r = (raw ?? {}) as Record<string, unknown>
    const found = [r.items, r.data, r.results].find(Array.isArray) as T[] | undefined
    const items = found ?? []
    const hasTotal = typeof r.total === "number"

    return { items, total: hasTotal ? (r.total as number) : items.length, hasTotal }
}

/* ---------- pharmacy registry ---------- */
/* Hydrated synchronously from localStorage/env: discovery never costs a network round trip. */

let hydrated = false

function hydrateRegistry() {
    if (hydrated) return
    hydrated = true

    try {
        if (typeof window !== "undefined") {
            const stored = JSON.parse(
                localStorage.getItem(PHARMACY_STORE_KEY) ?? "null"
            ) as { ts: number; list: PharmacyRef[] } | null

            if (stored && Date.now() - stored.ts < PHARMACY_STORE_TTL) {
                stored.list.forEach((p) => pharmacyRegistry.set(String(p.id), p.name))
            }
        }
    } catch {
        /* ignore invalid storage */
    }

    for (const id of (process.env.NEXT_PUBLIC_PHARMACY_IDS ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)) {
        if (!pharmacyRegistry.has(id)) pharmacyRegistry.set(id, id)
    }
}

function persistPharmacies() {
    try {
        if (typeof window === "undefined" || pharmacyRegistry.size === 0) return
        localStorage.setItem(
            PHARMACY_STORE_KEY,
            JSON.stringify({
                ts: Date.now(),
                list: Array.from(pharmacyRegistry, ([id, name]) => ({ id, name })),
            })
        )
    } catch {
        /* storage unavailable */
    }
}

export function registerPharmacies(items: ApiProduct[]) {
    hydrateRegistry()
    let changed = false

    for (const product of items) {
        if (product.pharmacy_id != null && product.pharmacy_name) {
            const id = String(product.pharmacy_id)
            if (pharmacyRegistry.get(id) !== product.pharmacy_name) {
                pharmacyRegistry.set(id, product.pharmacy_name)
                changed = true
            }
        }
    }

    if (changed) persistPharmacies()
}

export function getKnownPharmacies(): PharmacyRef[] {
    hydrateRegistry()
    return Array.from(pharmacyRegistry, ([id, name]) => ({ id, name })).sort((a, b) =>
        a.name.localeCompare(b.name)
    )
}

/**
 * No longer blocks on a sample request. If nothing is known yet, callers fall back
 * to a single unfiltered request, which registers the pharmacies as a side effect.
 */
export async function discoverPharmacies(_signal?: AbortSignal): Promise<PharmacyRef[]> {
    return getKnownPharmacies()
}

/* ---------- raw paginated fetcher ---------- */

/**
 * Backend enforces limit <= 100. Larger requests are split into chunks
 * that are fetched IN PARALLEL (previously sequential).
 */
async function rawPaginatedList<T>(
    endpoint: string,
    params: ProductParams | DiscountParams,
    signal?: AbortSignal,
    priority: Priority = "high"
): Promise<ListResponse<T>> {
    const requestedLimit = Math.max(1, Math.floor(params.limit ?? 24))
    const initialOffset = Math.max(0, Math.floor(params.offset ?? 0))

    const chunks: Array<{ limit: number; offset: number }> = []
    for (let c = 0; c < requestedLimit; c += MAX_UPSTREAM_LIMIT) {
        chunks.push({
            limit: Math.min(MAX_UPSTREAM_LIMIT, requestedLimit - c),
            offset: initialOffset + c,
        })
    }

    const pages = await Promise.all(
        chunks.map((chunk) =>
            getJson<unknown>(
                `${endpoint}${qs({ ...params, ...chunk })}`,
                signal,
                priority
            ).then((raw) => unwrapPage<T>(raw))
        )
    )

    const items: T[] = []
    let total = 0
    let hasTotal = false

    for (let i = 0; i < pages.length; i++) {
        const page = pages[i]

        if (i === 0 || page.hasTotal) {
            if (i === 0 || page.hasTotal) total = page.total
            hasTotal = hasTotal || page.hasTotal
        }

        items.push(...page.items)

        // A short chunk means the list ended here; ignore anything after it.
        if (page.items.length < chunks[i].limit) break
    }

    const done = hasTotal
        ? initialOffset + items.length >= total
        : items.length < requestedLimit

    return { items, total: hasTotal ? total : items.length, done }
}

/* ---------- stock filter ---------- */

function withStockCount(result: ListResponse<ApiProduct>): ListResponse<ApiProduct> {
    return {
        ...result,
        items: result.items.filter((item) => {
            const packs = toNumber(item.available_packs) ?? toNumber(item.quantity_packs)
            return packs !== null && packs > 0
        }),
    }
}

/* ---------- raw products and discounts ---------- */

async function rawProducts(
    params: ProductParams,
    signal?: AbortSignal,
    priority: Priority = "high"
): Promise<ListResponse<ApiProduct>> {
    const result = await rawPaginatedList<ApiProduct>(
        "/api/pharmacy/products",
        params,
        signal,
        priority
    )
    registerPharmacies(result.items)
    return withStockCount(result)
}

async function rawDiscounts(
    params: DiscountParams,
    signal?: AbortSignal
): Promise<ListResponse<ApiProduct>> {
    const result = await rawPaginatedList<ApiProduct>("/api/pharmacy/discounts", params, signal)
    registerPharmacies(result.items)
    return withStockCount(result)
}

async function rawCategories(
    pharmacyId?: string,
    signal?: AbortSignal
): Promise<ApiCategory[]> {
    const raw = await getJson<unknown>(
        `/api/pharmacy/categories${qs({ pharmacy_id: pharmacyId })}`,
        signal
    )
    return unwrapList<ApiCategory>(raw).items
}

/* ---------- gather: progressive results with a soft deadline ---------- */

type Gathered<T> = { results: Array<T | undefined>; complete: boolean }

/**
 * Resolves when every task settled, OR when `softMs` passed and at least one
 * succeeded (slow stragglers keep running and still fill the cache).
 * `onEach` fires every time another task succeeds, enabling progressive paint.
 */
function gather<T>(
    tasks: Promise<T>[],
    softMs: number,
    signal?: AbortSignal,
    onEach?: (results: Array<T | undefined>) => void
): Promise<Gathered<T>> {
    return new Promise((resolve, reject) => {
        const results: Array<T | undefined> = new Array(tasks.length).fill(undefined)
        let settled = 0
        let okCount = 0
        let finished = false
        let error: unknown
        let timer: ReturnType<typeof setTimeout> | undefined

        const cleanup = () => {
            if (timer) clearTimeout(timer)
            signal?.removeEventListener("abort", onAbort)
        }

        const onAbort = () => {
            if (finished) return
            finished = true
            cleanup()
            reject(new DOMException("Aborted", "AbortError"))
        }

        const finish = (complete: boolean) => {
            if (finished) return
            finished = true
            cleanup()
            if (okCount === 0) {
                reject(error ?? new ApiError(503, "No pharmacy catalogue is currently available."))
                return
            }
            resolve({ results, complete })
        }

        if (signal?.aborted) {
            onAbort()
            return
        }
        signal?.addEventListener("abort", onAbort, { once: true })

        timer = setTimeout(() => {
            if (okCount > 0) finish(false)
        }, softMs)

        tasks.forEach((task, i) =>
            task.then(
                (value) => {
                    results[i] = value
                    okCount++
                    settled++
                    if (finished) return
                    if (settled === tasks.length) finish(true)
                    else onEach?.(results)
                },
                (e) => {
                    if (!isAbortError(e)) error = e
                    settled++
                    if (!finished && settled === tasks.length) finish(true)
                }
            )
        )
    })
}

/* ---------- category stock verdicts (quiet background cleanup) ---------- */

type Verdict = { has: boolean; ts: number }
const verdicts = new Map<string, Verdict>()
let verdictsLoaded = false

function loadVerdicts() {
    if (verdictsLoaded) return
    verdictsLoaded = true
    try {
        if (typeof window === "undefined") return
        const stored = JSON.parse(localStorage.getItem(VERDICT_STORE_KEY) ?? "null") as
            | Record<string, Verdict>
            | null
        if (stored) {
            const now = Date.now()
            for (const [k, v] of Object.entries(stored)) {
                if (now - v.ts < VERDICT_TTL) verdicts.set(k, v)
            }
        }
    } catch {
        /* ignore */
    }
}

function saveVerdicts() {
    try {
        if (typeof window === "undefined") return
        localStorage.setItem(VERDICT_STORE_KEY, JSON.stringify(Object.fromEntries(verdicts)))
    } catch {
        /* ignore */
    }
}

const categoryKeyOf = (c: ApiCategory) =>
    String(c.category_key ?? c.name ?? c.name_ar ?? "")

const verdictKey = (scope: string, key: string) => `${scope}::${key}`

function readVerdict(scope: string, key: string): boolean | undefined {
    const v = verdicts.get(verdictKey(scope, key))
    return v && Date.now() - v.ts < VERDICT_TTL ? v.has : undefined
}

/** Cheap checks first: a category is only dropped when we KNOW it is empty. */
function applyVerdicts(categories: ApiCategory[], scope: string): ApiCategory[] {
    return categories.filter((c) => {
        const key = categoryKeyOf(c)
        if (!key) return false
        if (c.product_count === 0) return false
        return readVerdict(scope, key) !== false
    })
}

/** True as soon as ONE pharmacy has a stocked product. Checks pharmacies in parallel. */
function categoryHasStock(
    categoryKey: string,
    pharmacyIds: Array<string | undefined>
): Promise<boolean> {
    return new Promise<boolean>((resolve, reject) => {
        let left = pharmacyIds.length
        if (left === 0) return resolve(true)

        pharmacyIds.forEach(async (pharmacyId) => {
            try {
                for (let page = 0; page < VERIFY_MAX_PAGES; page++) {
                    const r = await rawProducts(
                        {
                            category_key: categoryKey,
                            pharmacy_id: pharmacyId,
                            limit: MAX_UPSTREAM_LIMIT,
                            offset: page * MAX_UPSTREAM_LIMIT,
                        },
                        undefined,
                        "low"
                    )
                    if (r.items.length > 0) return resolve(true)
                    if (r.done) break
                    // Ran out of pages while unsure: keep the category visible.
                    if (page === VERIFY_MAX_PAGES - 1) return resolve(true)
                }
                if (--left === 0) resolve(false)
            } catch (e) {
                reject(e)
            }
        })
    })
}

/** Verifies unknown categories in the background. Resolves true if anything was removed. */
async function verifyInBackground(
    categories: ApiCategory[],
    scope: string,
    pharmacyIds: Array<string | undefined>
): Promise<boolean> {
    const todo = categories.filter((c) => {
        const key = categoryKeyOf(c)
        return key && readVerdict(scope, key) === undefined
    })

    let removed = false
    let cursor = 0

    const worker = async () => {
        while (cursor < todo.length) {
            const category = todo[cursor++]
            const key = categoryKeyOf(category)
            try {
                const has = await categoryHasStock(key, pharmacyIds)
                verdicts.set(verdictKey(scope, key), { has, ts: Date.now() })
                if (!has) removed = true
            } catch {
                /* failed check: leave the category visible, try again next time */
            }
        }
    }

    await Promise.all(Array.from({ length: VERIFY_PARALLEL }, worker))
    saveVerdicts()
    return removed
}

/* ---------- cross-pharmacy fan-out ---------- */

export type PartialHandler = (partial: ListResponse<ApiProduct>) => void

/**
 * Queries pharmacies in parallel. Results are delivered PROGRESSIVELY via onPartial,
 * and the returned promise resolves early (soft deadline) if one pharmacy is slow.
 */
async function fanOut(
    params: ProductParams,
    raw: (p: ProductParams, s?: AbortSignal) => Promise<ListResponse<ApiProduct>>,
    signal?: AbortSignal,
    onPartial?: PartialHandler
): Promise<ListResponse<ApiProduct>> {
    const pharmacies = getKnownPharmacies()

    // Nothing known yet: one plain request now (it also teaches us the pharmacies).
    if (pharmacies.length === 0) return raw(params, signal)

    const limit = Math.max(1, Math.floor(params.limit ?? 24))
    const offset = Math.max(0, Math.floor(params.offset ?? 0))
    const page = Math.floor(offset / limit)
    const per = Math.max(1, Math.ceil(limit / pharmacies.length))

    const build = (
        results: Array<ListResponse<ApiProduct> | undefined>,
        complete: boolean
    ): ListResponse<ApiProduct> => {
        const ok = results.filter((r): r is ListResponse<ApiProduct> => !!r)
        const merged: ApiProduct[] = []
        const longest = Math.max(0, ...ok.map((r) => r.items.length))

        for (let i = 0; i < longest; i++) {
            for (const r of ok) {
                const product = r.items[i]
                if (product) merged.push(product)
            }
        }

        return {
            items: merged.slice(0, limit),
            total: ok.reduce((sum, r) => sum + r.total, 0),
            done: complete ? merged.length === 0 || ok.every((r) => r.done) : false,
        }
    }

    const tasks = pharmacies.map((pharmacy) =>
        raw(
            { ...params, pharmacy_id: pharmacy.id, limit: per, offset: page * per },
            signal
        )
    )

    const { results, complete } = await gather(
        tasks,
        FANOUT_SOFT_DEADLINE_MS,
        signal,
        onPartial ? (r) => onPartial(build(r, false)) : undefined
    )

    return build(results, complete)
}

/* ---------- public product API ---------- */

export function fetchProducts(
    params: ProductParams,
    signal?: AbortSignal,
    onPartial?: PartialHandler,
    priority: Priority = "high"
) {
    if (params.pharmacy_id) return rawProducts(params, signal, priority)
    return fanOut(params, rawProducts, signal, onPartial)
}

/** Call this for the NEXT page while the user is still reading the current one. */
export function prefetchProducts(params: ProductParams) {
    void fetchProducts(params).catch(() => { })
}

/* ---------- public discount API ---------- */

export function fetchDiscounts(
    params: DiscountParams,
    signal?: AbortSignal,
    onPartial?: PartialHandler
) {
    if (params.pharmacy_id) return rawDiscounts(params, signal)
    return fanOut(params, rawDiscounts, signal, onPartial)
}

/* ---------- public category API ---------- */

/**
 * Returns categories IMMEDIATELY (no stock crawling on the critical path).
 * Empty categories are removed quietly afterwards: `onRefined` fires once,
 * only if something actually needs to disappear. Verdicts are cached for 30 min,
 * so repeat visits are already filtered on first paint.
 */
export async function fetchCategories(
    pharmacyId?: string,
    signal?: AbortSignal,
    onRefined?: (categories: ApiCategory[]) => void
): Promise<ApiCategory[]> {
    loadVerdicts()

    let base: ApiCategory[]
    let scope: string
    let pharmacyIds: Array<string | undefined>

    if (pharmacyId) {
        base = await rawCategories(pharmacyId, signal)
        scope = pharmacyId
        pharmacyIds = [pharmacyId]
    } else {
        const pharmacies = getKnownPharmacies()

        if (pharmacies.length === 0) {
            base = await rawCategories(undefined, signal)
            scope = "all"
            pharmacyIds = [undefined]
        } else {
            const { results } = await gather(
                pharmacies.map((p) => rawCategories(p.id, signal)),
                FANOUT_SOFT_DEADLINE_MS,
                signal
            )

            const merged = new Map<string, ApiCategory>()

            for (const list of results) {
                if (!list) continue
                for (const category of list) {
                    const key = categoryKeyOf(category)
                    if (!key) continue

                    const previous = merged.get(key)
                    merged.set(key, {
                        ...(previous ?? category),
                        category_key: category.category_key ?? key,
                        product_count:
                            (previous?.product_count ?? 0) + (category.product_count ?? 0),
                        pharmacy_count: (previous?.pharmacy_count ?? 0) + 1,
                    })
                }
            }

            base = Array.from(merged.values()).sort((a, b) =>
                (a.name ?? "").localeCompare(b.name ?? "")
            )
            scope = "all"
            pharmacyIds = pharmacies.map((p) => p.id)
        }
    }

    const visible = applyVerdicts(base, scope)

    if (onRefined) {
        void verifyInBackground(visible, scope, pharmacyIds).then((removed) => {
            if (removed && !signal?.aborted) onRefined(applyVerdicts(visible, scope))
        })
    }

    return visible
}

/* ---------- single product API ---------- */

const productUrl = (id: string, pharmacyId?: string) =>
    `/api/pharmacy/products/${encodeURIComponent(id)}${qs({ pharmacy_id: pharmacyId })}`

/** Call on hover / touchstart / when a card enters the viewport. */
export function prefetchProduct(id: string, pharmacyId?: string) {
    prefetch(productUrl(id, pharmacyId))
}

export async function fetchProduct(
    id: string,
    pharmacyId?: string,
    signal?: AbortSignal
): Promise<ApiProduct> {
    const raw = await getJson<Record<string, unknown>>(productUrl(id, pharmacyId), signal)

    const record = (raw?.product ?? raw?.item ?? raw) as ApiProduct | null

    if (!record || typeof record !== "object" || record.id == null) {
        throw new ApiError(502, "The product API returned an invalid response.")
    }

    registerPharmacies([record])
    return record
}