/**
 * smart-search.ts
 *
 * A typo-tolerant, Arabic-aware search layer that sits on top of any
 * backend search endpoint. It does not need backend changes.
 *
 * How it works
 * 1. Ask the backend with the user's exact text (fast path).
 * 2. If that returns nothing useful, build "rescue" queries
 *    (normalised text, keyboard-layout fix, Arabic->Latin prefixes,
 *    middle-of-word fragments that survive a typo), fetch them in parallel
 *    and merge the candidates.
 * 3. Re-rank every candidate locally with a fuzzy scorer:
 *    - Arabic normalisation (alef/yaa/taa-marbuta, diacritics, digits)
 *    - Damerau-Levenshtein edit distance (handles typos and swaps)
 *    - prefix / substring matching
 *    - a cross-script phonetic "skeleton" so Arabic finds English names
 *      (بانادول -> Panadol) and spelling variants match (panadool -> Panadol)
 */

/* ------------------------------------------------------------------ */
/* Types                                                              */
/* ------------------------------------------------------------------ */

export type Fetcher<T> = (
    query: string,
    options: { limit: number; offset: number },
    signal?: AbortSignal
) => Promise<{ items: T[]; total?: number; done?: boolean }>

export type SmartResult<T> = {
    items: T[]
    total: number
    done: boolean
    /** "exact" = backend answer used as is, "fuzzy" = rescued and re-ranked locally */
    mode: "exact" | "fuzzy"
    /** Best guess at what the user meant (fuzzy mode only) */
    suggestion?: string
}

type Options<T> = {
    limit: number
    offset?: number
    signal?: AbortSignal
    getTexts?: (item: T) => string[]
    getKey?: (item: T) => string
    minScore?: number
}

/* ------------------------------------------------------------------ */
/* Text normalisation                                                 */
/* ------------------------------------------------------------------ */

const AR_DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g
const hasArabic = (s: string) => /[\u0600-\u06FF]/.test(s)

export function normalizeText(input: string): string {
    const cleaned = input
        .normalize("NFKC")
        .toLowerCase()
        .replace(AR_DIACRITICS, "")
        .replace(/\u0640/g, "") // tatweel
        .replace(/[أإآٱ]/g, "ا")
        .replace(/ى/g, "ي")
        .replace(/ئ/g, "ي")
        .replace(/ؤ/g, "و")
        .replace(/ة/g, "ه")
        .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
        .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
        .replace(/٫/g, ".")
        .replace(/[^\p{L}\p{N}\s.]/gu, " ")
        // 500mg -> 500 mg, vitc3 -> vitc 3
        .replace(/(\p{L})(\d)/gu, "$1 $2")
        .replace(/(\d)(\p{L})/gu, "$1 $2")

    return cleaned
        .split(/\s+/)
        .map((token) => token.replace(/^\.+|\.+$/g, ""))
        .filter(Boolean)
        .join(" ")
}

const stripArabicArticle = (token: string) =>
    hasArabic(token) && token.length > 4 && token.startsWith("ال")
        ? token.slice(2)
        : token

/* ------------------------------------------------------------------ */
/* Phonetic skeleton (works for Latin and Arabic)                     */
/* ------------------------------------------------------------------ */

const AR_SKELETON: Record<string, string> = {
    ب: "b", پ: "b", ت: "t", ث: "t", ج: "g", ح: "h", خ: "k", د: "d", ذ: "s",
    ر: "r", ز: "s", س: "s", ش: "S", ص: "s", ض: "d", ط: "t", ظ: "s", غ: "g",
    ف: "f", ڤ: "f", ق: "k", ك: "k", گ: "g", ل: "l", م: "m", ن: "n", ه: "h",
    چ: "S",
}

export function skeleton(token: string): string {
    if (/\d/.test(token)) return token

    if (hasArabic(token)) {
        let out = ""
        for (const ch of token) out += AR_SKELETON[ch] ?? (/[\u0600-\u06FF]/.test(ch) ? "" : ch.toLowerCase())
        return out.replace(/h$/, "").replace(/(.)\1+/g, "$1")
    }

    return token
        .toLowerCase()
        .replace(/sch|sh|ch/g, "S")
        .replace(/ph/g, "f")
        .replace(/kh/g, "k")
        .replace(/gh/g, "g")
        .replace(/ck/g, "k")
        .replace(/th/g, "t")
        .replace(/qu/g, "k")
        .replace(/x/g, "ks")
        .replace(/q/g, "k")
        .replace(/c(?=[eiy])/g, "s")
        .replace(/c/g, "k")
        .replace(/v/g, "f")
        .replace(/p/g, "b")
        .replace(/z/g, "s")
        .replace(/j/g, "g")
        .replace(/[aeiouyw]/g, "")
        .replace(/(.)\1+/g, "$1")
}

/* ------------------------------------------------------------------ */
/* Edit distance (Damerau-Levenshtein, optimal string alignment)      */
/* ------------------------------------------------------------------ */

function distance(a: string, b: string, max: number): number {
    if (Math.abs(a.length - b.length) > max) return max + 1

    const al = a.length
    const bl = b.length
    let prev2: number[] = []
    let prev = Array.from({ length: bl + 1 }, (_, j) => j)

    for (let i = 1; i <= al; i++) {
        const cur = [i]
        let rowMin = i

        for (let j = 1; j <= bl; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1
            let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost)

            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
                v = Math.min(v, prev2[j - 2] + 1)
            }

            cur[j] = v
            if (v < rowMin) rowMin = v
        }

        if (rowMin > max) return max + 1
        prev2 = prev
        prev = cur
    }

    return prev[bl]
}

/* ------------------------------------------------------------------ */
/* Scoring                                                            */
/* ------------------------------------------------------------------ */

type Prepared = {
    texts: string[]
    tokens: string[]
    skels: string[]
    joined: string
}

function prepare(texts: string[], forQuery: boolean): Prepared {
    const normalized = texts.map(normalizeText).filter(Boolean)
    const tokens: string[] = []

    for (const text of normalized) {
        for (const raw of text.split(" ")) {
            const stripped = stripArabicArticle(raw)
            if (forQuery) {
                tokens.push(stripped)
            } else {
                tokens.push(raw)
                if (stripped !== raw) tokens.push(stripped)
            }
        }
    }

    return {
        texts: normalized,
        tokens,
        skels: tokens.map(skeleton),
        joined: normalized[0] ?? "",
    }
}

function tokenScore(qt: string, qs: string, ht: string, hs: string): number {
    if (qt === ht) return 1

    const qNum = /^\d/.test(qt)
    const hNum = /^\d/.test(ht)
    if (qNum || hNum) {
        return qNum && hNum && qt.length >= 2 && ht.startsWith(qt) ? 0.55 : 0
    }

    let best = 0

    if (qt.length >= 2 && ht.startsWith(qt)) {
        best = 0.85 + 0.12 * (qt.length / ht.length)
    } else if (qt.length >= 3 && ht.includes(qt)) {
        best = 0.7
    }

    if (best >= 0.85) return best

    // Typos, only between words in the same script
    if (hasArabic(qt) === hasArabic(ht)) {
        const max = qt.length <= 3 ? 0 : qt.length <= 6 ? 1 : 2

        if (max > 0) {
            const d = distance(qt, ht, max)
            if (d <= max) best = Math.max(best, 0.84 - 0.14 * d)

            // Half-typed word that also contains a typo (pnado -> panadol)
            for (const len of [qt.length - 1, qt.length, qt.length + 1]) {
                if (len >= 3 && len < ht.length) {
                    const dp = distance(qt, ht.slice(0, len), max)
                    if (dp <= max) best = Math.max(best, 0.76 - 0.14 * dp)
                }
            }
        }
    }

    // Phonetic match, also across scripts (Arabic <-> Latin)
    if (hs.length >= 2) {
        if (qs.length >= 4 && qs === hs) {
            best = Math.max(best, 0.62 + 0.04 * Math.min(qs.length, 6))
        } else if (qt.length >= 3 && qs.length >= 2 && hs.startsWith(qs)) {
            best = Math.max(best, qs.length >= 3 ? 0.64 : 0.5)
        } else if (qs.length >= 5 && distance(qs, hs, 1) <= 1) {
            best = Math.max(best, 0.6)
        }
    }

    return best
}

function scoreForm(q: Prepared, h: Prepared): number {
    if (q.tokens.length === 0 || h.tokens.length === 0) return 0

    let sum = 0
    let weightTotal = 0

    for (let i = 0; i < q.tokens.length; i++) {
        let best = 0

        for (let j = 0; j < h.tokens.length; j++) {
            const s = tokenScore(q.tokens[i], q.skels[i], h.tokens[j], h.skels[j])
            if (s > best) best = s
            if (best === 1) break
        }

        // Longer words matter more than "c", "سي" or "mg"
        const weight = Math.min(Math.max(q.tokens[i].length, 2), 6)
        sum += best * weight
        weightTotal += weight
    }

    let score = sum / weightTotal

    if (q.joined) {
        if (h.texts.some((text) => text.startsWith(q.joined))) score = Math.min(1, score + 0.08)
        else if (h.texts.some((text) => text.includes(q.joined))) score = Math.min(1, score + 0.04)
    }

    return score
}

/* ------------------------------------------------------------------ */
/* Keyboard layout fix (typed Arabic on an English layout and back)   */
/* ------------------------------------------------------------------ */

const AR_KEYS: Record<string, string> = {
    ض: "q", ص: "w", ث: "e", ق: "r", ف: "t", غ: "y", ع: "u", ه: "i", خ: "o", ح: "p",
    ش: "a", س: "s", ي: "d", ب: "f", ل: "g", ا: "h", ت: "j", ن: "k", م: "l",
    ئ: "z", ء: "x", ؤ: "c", ر: "v", ى: "n", ة: "m",
}

const LATIN_TO_AR: Record<string, string> = Object.fromEntries(
    Object.entries(AR_KEYS).map(([ar, key]) => [key, ar])
)
LATIN_TO_AR.b = "لا"

export function swapKeyboardLayout(raw: string): string | null {
    const text = raw.trim()
    if (text.length < 2) return null

    let out = ""

    if (hasArabic(text)) {
        const stripped = text.replace(AR_DIACRITICS, "")
        const withLam = stripped.replace(/لا/g, "b")
        for (const ch of withLam) out += AR_KEYS[ch] ?? ch
        return /^[a-z0-9\s]+$/.test(out) && out !== text ? out : null
    }

    if (/^[a-z\s]+$/i.test(text)) {
        for (const ch of text.toLowerCase()) out += LATIN_TO_AR[ch] ?? ch
        return out !== text ? out : null
    }

    return null
}

/* ------------------------------------------------------------------ */
/* Rescue queries sent to the backend                                 */
/* ------------------------------------------------------------------ */

const AR_TO_LATIN: Record<string, string[]> = {
    ا: ["a"], ب: ["b", "p"], ت: ["t"], ث: ["th", "t"], ج: ["g", "j"], ح: ["h"],
    خ: ["kh", "k"], د: ["d"], ذ: ["z"], ر: ["r"], ز: ["z"], س: ["s", "c"],
    ش: ["sh"], ص: ["s"], ض: ["d"], ط: ["t"], ظ: ["z"], ع: ["a"], غ: ["g"],
    ف: ["f", "v"], ق: ["k", "q"], ك: ["k", "c"], ل: ["l"], م: ["m"], ن: ["n"],
    ه: ["h"], و: ["o", "u", "w"], ي: ["i", "y", "e"], ى: ["a"], پ: ["p"], ڤ: ["v"],
}

function arabicPrefixes(token: string): string[] {
    const letters = [...stripArabicArticle(token)].filter((c) => AR_TO_LATIN[c]).slice(0, 3)
    let out = [""]

    for (const ch of letters) {
        const next: string[] = []
        for (const prefix of out) for (const option of AR_TO_LATIN[ch]) next.push(prefix + option)
        out = next.slice(0, 12)
    }

    // Users often drop the long vowel (بنادول for بانادول): also try a vowel between the first two letters
    if (letters.length >= 2) {
        const withVowel: string[] = []
        for (const a of AR_TO_LATIN[letters[0]]) {
            for (const b of AR_TO_LATIN[letters[1]]) withVowel.push(`${a}a${b}`)
        }
        out = [...out, ...withVowel]
    }

    return [...new Set(out)].filter((s) => s.length >= 2).slice(0, 8)
}

function latinFragments(token: string): string[] {
    const out: string[] = [token.slice(0, 3)]
    const len = token.length

    if (len >= 5) {
        const size = len >= 7 ? 4 : 3
        for (let i = 0; i + size <= len; i += 2) out.push(token.slice(i, i + size))
        out.push(token.slice(len - size))
    }

    return out
}

function buildVariants(raw: string, normalized: string): string[] {
    const out: string[] = []
    const lowerRaw = raw.toLowerCase()

    const push = (value: string) => {
        const v = value.trim()
        if (v.length >= 2 && v.toLowerCase() !== lowerRaw && !out.includes(v)) out.push(v)
    }

    push(normalized)

    const swapped = swapKeyboardLayout(raw)
    if (swapped) push(swapped)

    const anchor = normalized
        .split(" ")
        .filter((t) => /\p{L}/u.test(t))
        .sort((a, b) => b.length - a.length)[0]

    if (anchor) {
        if (hasArabic(anchor)) arabicPrefixes(anchor).forEach(push)
        else latinFragments(anchor).forEach(push)
    }

    return out.slice(0, 10)
}

/* ------------------------------------------------------------------ */
/* Item accessors                                                     */
/* ------------------------------------------------------------------ */

type Loose = Record<string, unknown>

function defaultTexts(item: unknown): string[] {
    const r = (item ?? {}) as Loose
    const out: string[] = []

    for (const key of ["name", "name_ar", "name_en", "product_name", "title", "brand", "brand_name", "barcode"]) {
        const v = r[key]
        if (typeof v === "string" && v.trim()) out.push(v)
    }

    return out
}

function defaultKey(item: unknown): string {
    const r = (item ?? {}) as Loose
    const id = r.id ?? r.product_id ?? r._id ?? r.name
    return `${r.pharmacy_id ?? r.pharmacyId ?? ""}-${String(id)}`
}

const isBarcodeLike = (normalized: string) => /^\d{6,}$/.test(normalized.replace(/\s/g, ""))

/* ------------------------------------------------------------------ */
/* Public API                                                         */
/* ------------------------------------------------------------------ */

export function scoreItems<T>(
    items: T[],
    query: string,
    getTexts: (item: T) => string[] = defaultTexts
): number[] {
    const forms = [prepare([query], true)]
    const swapped = swapKeyboardLayout(query)
    if (swapped) forms.push(prepare([swapped], true))

    return items.map((item) => {
        const hay = prepare(getTexts(item), false)
        return Math.max(...forms.map((form) => scoreForm(form, hay)))
    })
}

export async function smartSearch<T>(
    fetcher: Fetcher<T>,
    rawQuery: string,
    options: Options<T>
): Promise<SmartResult<T>> {
    const { limit, offset = 0, signal } = options
    const getTexts = options.getTexts ?? defaultTexts
    const getKey = options.getKey ?? defaultKey
    const minScore = options.minScore ?? 0.5

    const raw = rawQuery.trim()
    const normalized = normalizeText(raw)

    const primary = await fetcher(raw, { limit, offset }, signal)

    const exact = (): SmartResult<T> => ({
        items: primary.items,
        total: primary.total ?? primary.items.length,
        done: primary.done ?? primary.items.length < limit,
        mode: "exact",
    })

    if (offset > 0 || !normalized || isBarcodeLike(normalized)) return exact()

    const primaryScores = scoreItems(primary.items, raw, getTexts)
    const best = primaryScores.length ? Math.max(...primaryScores) : 0
    if (primary.items.length > 0 && best >= 0.7) return exact()

    /* Rescue path */

    const variants = buildVariants(raw, normalized)
    const settled = await Promise.allSettled(
        variants.map((variant) => fetcher(variant, { limit: 60, offset: 0 }, signal))
    )

    if (signal?.aborted) throw new DOMException("Aborted", "AbortError")

    const pool = new Map<string, T>()
    for (const item of primary.items) pool.set(getKey(item), item)
    for (const result of settled) {
        if (result.status !== "fulfilled") continue
        for (const item of result.value.items) {
            const key = getKey(item)
            if (!pool.has(key)) pool.set(key, item)
        }
    }

    const candidates = [...pool.values()]
    const scores = scoreItems(candidates, raw, getTexts)

    const ranked = candidates
        .map((item, index) => ({ item, index, score: scores[index] }))
        .filter((entry) => entry.score >= minScore)
        .sort((a, b) => b.score - a.score || a.index - b.index)

    const items = ranked.map((entry) => entry.item)
    let suggestion: string | undefined

    if (ranked.length > 0 && ranked[0].score >= 0.6 && ranked[0].score < 0.97) {
        const texts = getTexts(ranked[0].item)
        const wantArabic = hasArabic(raw)
        const text = texts.find((t) => hasArabic(t) === wantArabic) ?? texts[0] ?? ""
        const words = text.split(/\s+/).slice(0, Math.max(1, normalized.split(" ").length))
        const candidate = words.join(" ").trim()

        if (candidate && normalizeText(candidate) !== normalized) suggestion = candidate
    }

    return { items, total: items.length, done: true, mode: "fuzzy", suggestion }
}