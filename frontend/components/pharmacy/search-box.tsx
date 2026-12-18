"use client"

import {
    useCallback,
    useEffect,
    useId,
    useRef,
    useState,
    type KeyboardEvent,
} from "react"
import { createPortal } from "react-dom"
import { useRouter } from "next/navigation"
import {
    Search,
    X,
    ArrowRight,
    Package,
    Loader2,
    Sparkles,
} from "lucide-react"

import { useLanguage } from "@/lib/i18n"
import { normalizeText, smartSearch, type Fetcher } from "@/lib/pharmacy/smart-search"

type Props = {
    pharmacyId?: string
    initialValue?: string
    placeholder?: string
    className?: string
    large?: boolean
}

type Product = {
    id: string
    name: string
    brand?: string
    image?: string
    price?: number
}

type DropdownPosition = {
    top: number
    left: number
    width: number
}

type Raw = Record<string, unknown>

type Suggestions = {
    forQuery: string
    products: Product[]
    similar: boolean
}

const MIN_CHARS = 2
const DEBOUNCE_MS = 250

function getString(...values: unknown[]): string {
    for (const value of values) {
        if (typeof value === "string" && value.trim()) {
            return value.trim()
        }
    }
    return ""
}

/** Finds the product array in any of the response shapes the API may return. */
function extractItems(payload: unknown): Raw[] {
    if (Array.isArray(payload)) return payload as Raw[]

    if (payload && typeof payload === "object") {
        const response = payload as Raw

        for (const candidate of [response.items, response.products, response.results, response.data]) {
            if (Array.isArray(candidate)) return candidate as Raw[]

            if (candidate && typeof candidate === "object") {
                const nested = candidate as Raw
                const nestedItems = nested.items ?? nested.products ?? nested.results
                if (Array.isArray(nestedItems)) return nestedItems as Raw[]
            }
        }
    }

    return []
}

function toProduct(item: Raw, index: number, isArabic: boolean): Product | null {
    const english = getString(item.name, item.product_name, item.title, item.name_en)
    const arabic = getString(item.name_ar)
    const name = isArabic ? arabic || english : english || arabic

    if (!name) return null

    const rawPrice = item.discounted_price ?? item.sale_price ?? item.price
    const price = typeof rawPrice === "number" ? rawPrice : Number(rawPrice)

    return {
        id: getString(item.id, item.product_id, item._id) || `${name}-${index}`,
        name,
        brand: getString(item.brand, item.brand_name),
        image: getString(item.image_url, item.image, item.thumbnail, item.imageUrl),
        price: Number.isFinite(price) && price > 0 ? price : undefined,
    }
}

export function SearchBox({
    pharmacyId,
    initialValue = "",
    placeholder,
    className = "",
    large = false,
}: Props) {
    const { t, language, locale } = useLanguage()
    const router = useRouter()
    const isArabic = language === "ar"
    const listId = useId()

    const wrapperRef = useRef<HTMLDivElement>(null)
    const dropdownRef = useRef<HTMLDivElement>(null)
    const inputRef = useRef<HTMLInputElement>(null)
    const cacheRef = useRef(new Map<string, Suggestions>())

    const [value, setValue] = useState(initialValue)
    const [suggestions, setSuggestions] = useState<Suggestions | null>(null)
    const [loading, setLoading] = useState(false)
    const [focused, setFocused] = useState(false)
    const [activeIndex, setActiveIndex] = useState(-1)
    const [mounted, setMounted] = useState(false)
    const [dropdownPosition, setDropdownPosition] = useState<DropdownPosition>({
        top: 0,
        left: 0,
        width: 0,
    })

    const trimmed = value.trim()
    const showDropdown = focused && trimmed.length >= MIN_CHARS

    // Results that belong to what is currently typed (avoids a flash of "no results" while typing)
    const current = suggestions && suggestions.forQuery === trimmed ? suggestions : null
    const products = current?.products ?? []
    const settled = current !== null

    useEffect(() => setMounted(true), [])
    useEffect(() => setValue(initialValue), [initialValue])

    const updateDropdownPosition = useCallback(() => {
        const element = wrapperRef.current
        if (!element) return

        const rect = element.getBoundingClientRect()
        setDropdownPosition({ top: rect.bottom + 8, left: rect.left, width: rect.width })
    }, [])

    useEffect(() => {
        if (!showDropdown) return

        updateDropdownPosition()
        window.addEventListener("resize", updateDropdownPosition)
        window.addEventListener("scroll", updateDropdownPosition, true)

        return () => {
            window.removeEventListener("resize", updateDropdownPosition)
            window.removeEventListener("scroll", updateDropdownPosition, true)
        }
    }, [showDropdown, updateDropdownPosition])

    useEffect(() => {
        const handleOutsideClick = (event: MouseEvent) => {
            const target = event.target as Node

            if (!wrapperRef.current?.contains(target) && !dropdownRef.current?.contains(target)) {
                setFocused(false)
                setActiveIndex(-1)
            }
        }

        document.addEventListener("mousedown", handleOutsideClick)
        return () => document.removeEventListener("mousedown", handleOutsideClick)
    }, [])

    /* Typo-tolerant suggestions */

    useEffect(() => {
        const query = value.trim()

        if (normalizeText(query).length < MIN_CHARS) {
            setLoading(false)
            return
        }

        const cacheKey = `${pharmacyId ?? ""}|${language}|${query}`
        const cached = cacheRef.current.get(cacheKey)

        if (cached) {
            setSuggestions(cached)
            setLoading(false)
            return
        }

        const controller = new AbortController()

        const timer = window.setTimeout(async () => {
            try {
                setLoading(true)

                const fetcher: Fetcher<Raw> = async (q, options, signal) => {
                    const params = new URLSearchParams({
                        q,
                        limit: String(options.limit),
                        offset: String(options.offset),
                    })

                    if (pharmacyId?.trim()) params.set("pharmacy_id", pharmacyId.trim())

                    const response = await fetch(`/api/pharmacy/products?${params.toString()}`, {
                        signal,
                        cache: "no-store",
                    })

                    if (!response.ok) throw new Error("Unable to load product suggestions.")

                    const data = await response.json()
                    return { items: extractItems(data) }
                }

                const result = await smartSearch(fetcher, query, {
                    limit: 8,
                    signal: controller.signal,
                })

                if (controller.signal.aborted) return

                const next: Suggestions = {
                    forQuery: query,
                    similar: result.mode === "fuzzy",
                    products: result.items
                        .map((item, index) => toProduct(item, index, isArabic))
                        .filter((item): item is Product => item !== null)
                        .slice(0, 5),
                }

                cacheRef.current.set(cacheKey, next)
                if (cacheRef.current.size > 60) {
                    cacheRef.current.delete(cacheRef.current.keys().next().value as string)
                }

                setSuggestions(next)
                setActiveIndex(-1)
            } catch (error) {
                if (error instanceof Error && error.name !== "AbortError") {
                    console.error("Search suggestions error:", error)
                    setSuggestions({ forQuery: query, products: [], similar: false })
                }
            } finally {
                if (!controller.signal.aborted) setLoading(false)
            }
        }, DEBOUNCE_MS)

        return () => {
            window.clearTimeout(timer)
            controller.abort()
        }
    }, [value, pharmacyId, language, isArabic])

    const navigateToSearch = useCallback(
        (query: string) => {
            const search = query.trim()

            if (!search) {
                inputRef.current?.focus()
                return
            }

            const params = new URLSearchParams()
            params.set("q", search)
            if (pharmacyId?.trim()) params.set("pharmacy_id", pharmacyId.trim())

            setFocused(false)
            setActiveIndex(-1)
            inputRef.current?.blur()

            router.push(`/pharmacy/search?${params.toString()}`)
        },
        [pharmacyId, router]
    )

    const selectProduct = (product: Product) => {
        setValue(product.name)
        navigateToSearch(product.name)
    }

    const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === "Escape") {
            setFocused(false)
            setActiveIndex(-1)
            return
        }

        if (event.key === "ArrowDown" && products.length > 0) {
            event.preventDefault()
            setFocused(true)
            setActiveIndex((i) => (i < products.length - 1 ? i + 1 : 0))
            return
        }

        if (event.key === "ArrowUp" && products.length > 0) {
            event.preventDefault()
            setActiveIndex((i) => (i > 0 ? i - 1 : products.length - 1))
            return
        }

        // Don't submit while an IME (Arabic/Chinese keyboards) is composing text
        if (event.key === "Enter" && !event.nativeEvent.isComposing) {
            event.preventDefault()

            if (activeIndex >= 0 && products[activeIndex]) selectProduct(products[activeIndex])
            else navigateToSearch(value)
        }
    }

    const clearSearch = () => {
        setValue("")
        setSuggestions(null)
        setActiveIndex(-1)
        inputRef.current?.focus()
    }

    const formatPrice = (price: number) =>
        `${price.toLocaleString(locale, { maximumFractionDigits: 2 })} ${t("EGP")}`

    const arrow = `h-4 w-4 ${isArabic ? "rotate-180" : ""}`

    const dropdown = showDropdown ? (
        <div
            ref={dropdownRef}
            id={listId}
            role="listbox"
            dir={isArabic ? "rtl" : "ltr"}
            style={{
                position: "fixed",
                top: dropdownPosition.top,
                left: dropdownPosition.left,
                width: dropdownPosition.width,
                zIndex: 2147483000,
                visibility: dropdownPosition.width > 0 ? "visible" : "hidden",
            }}
            className="max-h-[min(460px,65vh)] overflow-y-auto rounded-2xl border border-gray-200 bg-white shadow-2xl animate-in fade-in slide-in-from-top-2 duration-150"
        >
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-gray-100 bg-white px-4 py-3">
                <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-emerald-600" />
                    <span className="text-xs font-bold uppercase tracking-wider text-gray-500">
                        {current?.similar ? t("Similar results") : t("Product suggestions")}
                    </span>
                </div>

                {products.length > 0 && (
                    <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                        {t("{n} suggestions", { n: products.length })}
                    </span>
                )}
            </div>

            {!settled && (
                <div className="flex items-center gap-3 px-5 py-6" role="status">
                    <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />
                    <div>
                        <p className="text-sm font-semibold text-gray-700">{t("Finding products")}</p>
                        <p className="mt-0.5 text-xs text-gray-400">{t("Searching connected pharmacies...")}</p>
                    </div>
                </div>
            )}

            {settled && products.length === 0 && (
                <div className="px-5 py-6">
                    <p className="text-sm font-semibold text-gray-700">{t("No matching suggestions")}</p>
                    <p className="mt-1 text-xs text-gray-400">{t("You can still search for this product.")}</p>
                    <button
                        type="button"
                        onClick={() => navigateToSearch(value)}
                        className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-emerald-700 transition hover:text-emerald-800"
                    >
                        {t('Search for "{name}"', { name: trimmed })}
                        <ArrowRight className={arrow} />
                    </button>
                </div>
            )}

            {products.map((product, index) => (
                <button
                    key={product.id}
                    id={`${listId}-${index}`}
                    type="button"
                    role="option"
                    aria-selected={activeIndex === index}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => selectProduct(product)}
                    className={`flex w-full items-center gap-3 border-b border-gray-50 px-4 py-3 text-start transition last:border-0 ${activeIndex === index ? "bg-emerald-50" : "hover:bg-gray-50"}`}
                >
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-gray-100 bg-gray-50">
                        {product.image ? (
                            <img src={product.image} alt="" loading="lazy" className="h-full w-full object-contain" />
                        ) : (
                            <Package className="h-5 w-5 text-gray-400" />
                        )}
                    </div>

                    <div className="min-w-0 flex-1">
                        <p dir="auto" className="truncate text-sm font-semibold text-gray-800">
                            {product.name}
                        </p>
                        {product.brand && (
                            <p dir="auto" className="mt-1 truncate text-xs text-gray-500">
                                {product.brand}
                            </p>
                        )}
                    </div>

                    {product.price !== undefined && (
                        <span className="shrink-0 text-sm font-bold text-emerald-700">
                            {formatPrice(product.price)}
                        </span>
                    )}

                    <ArrowRight className={`${arrow} shrink-0 text-gray-300`} />
                </button>
            ))}

            {products.length > 0 && (
                <button
                    type="button"
                    onClick={() => navigateToSearch(value)}
                    className="flex w-full items-center justify-center gap-2 border-t border-gray-100 bg-gray-50 px-4 py-4 text-sm font-bold text-emerald-700 transition hover:bg-emerald-50"
                >
                    {t("View all search results")}
                    <ArrowRight className={arrow} />
                </button>
            )}
        </div>
    ) : null

    return (
        <div ref={wrapperRef} className={`relative w-full ${className}`}>
            <div
                className={`relative flex w-full items-center gap-2 rounded-2xl border bg-white transition-all duration-200 ${focused ? "border-emerald-500 shadow-[0_0_0_4px_rgba(16,185,129,0.09)]" : "border-gray-200 shadow-sm hover:border-gray-300"} ${large ? "min-h-[76px] p-2.5" : "min-h-[62px] p-2"}`}
            >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                    <Search className="h-5 w-5" />
                </div>

                <div className="min-w-0 flex-1">
                    <input
                        ref={inputRef}
                        type="search"
                        // "auto" lets someone type an English medicine name inside the Arabic UI and vice versa
                        dir="auto"
                        value={value}
                        onChange={(event) => {
                            setValue(event.target.value)
                            setActiveIndex(-1)
                            setFocused(true)
                        }}
                        onFocus={() => setFocused(true)}
                        onKeyDown={handleKeyDown}
                        placeholder={placeholder ?? t("Search medicines, brands and products...")}
                        autoComplete="off"
                        autoCorrect="off"
                        spellCheck={false}
                        enterKeyHint="search"
                        role="combobox"
                        aria-label={t("Search pharmacy products")}
                        aria-expanded={showDropdown}
                        aria-controls={listId}
                        aria-autocomplete="list"
                        aria-activedescendant={activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
                        className={`w-full bg-transparent font-semibold text-gray-800 outline-none placeholder:font-normal placeholder:text-gray-400 ${large ? "text-base" : "text-sm sm:text-base"}`}
                    />

                    {large && (
                        <p className="mt-1 text-[11px] font-medium text-gray-400">
                            {t("Medicines · Personal care · Healthcare essentials")}
                        </p>
                    )}
                </div>

                {loading && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-emerald-600" />}

                {value.length > 0 && (
                    <button
                        type="button"
                        onClick={clearSearch}
                        aria-label={t("Clear search")}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-gray-400 transition hover:bg-gray-100 hover:text-gray-700"
                    >
                        <X className="h-4 w-4" />
                    </button>
                )}

                <button
                    type="button"
                    onClick={() => navigateToSearch(value)}
                    disabled={!trimmed}
                    className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
                >
                    <span className="hidden sm:inline">{t("Search")}</span>
                    <ArrowRight className={arrow} />
                </button>
            </div>

            {mounted && dropdown && createPortal(dropdown, document.body)}
        </div>
    )
}