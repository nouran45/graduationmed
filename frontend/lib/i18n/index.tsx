"use client"

import { createContext, useCallback, useContext, useEffect, useSyncExternalStore, type ReactNode } from "react"

import { ar, englishByArabic } from "./translations"
import "./rtl.css"

export type Language = "en" | "ar"

const KEY = "language"
const EVENT = "language-change"
const InitialLanguageContext = createContext<Language>("en")

// A cookie, so the choice survives a logout that clears localStorage.
function readLanguage(): Language {
    return document.cookie.split("; ").includes(`${KEY}=ar`) ? "ar" : "en"
}

export function setLanguage(language: Language) {
    document.cookie = `${KEY}=${language}; path=/; max-age=31536000; SameSite=Lax`
    window.dispatchEvent(new Event(EVENT))
}

export function LanguageProvider({
    initialLanguage,
    children,
}: {
    initialLanguage: Language
    children: ReactNode
}) {
    return (
        <InitialLanguageContext.Provider value={initialLanguage}>
            {children}
        </InitialLanguageContext.Provider>
    )
}

function subscribe(onChange: () => void) {
    window.addEventListener(EVENT, onChange)
    window.addEventListener("focus", onChange) // picks up a change made in another tab
    return () => {
        window.removeEventListener(EVENT, onChange)
        window.removeEventListener("focus", onChange)
    }
}

export function useLanguage() {
    const initialLanguage = useContext(InitialLanguageContext)
    const language = useSyncExternalStore(
        subscribe,
        readLanguage,
        () => initialLanguage,
    )

    // Used by toLocaleString / Intl in the pharmacy pages.
    // Use "ar-EG-u-nu-latn" instead if you prefer 1 2 3 over ١ ٢ ٣.
    const locale = language === "ar" ? "ar-EG" : "en-US"

    useEffect(() => {
        document.documentElement.lang = language
        document.documentElement.dir = language === "ar" ? "rtl" : "ltr"
    }, [language])

    const t = useCallback(
        (text: string, values: Record<string, string | number> = {}) => {
            let result =
                language === "ar"
                    ? ar[text] ?? text
                    : englishByArabic[text] ?? text
            for (const [name, value] of Object.entries(values)) {
                const formatted =
                    typeof value === "number" ? value.toLocaleString(locale) : String(value)
                result = result.replaceAll(`{${name}}`, formatted)
            }
            return result
        },
        [language, locale],
    )

    return { language, locale, t }
}

export function LanguageSwitcher({ className = "" }: { className?: string }) {
    const { language } = useLanguage()
    const next: Language = language === "ar" ? "en" : "ar"

    return (
        <button
            type="button"
            lang={next}
            onClick={() => setLanguage(next)}
            className={`rounded-lg border border-gray-200 px-3 py-1.5 text-sm font-semibold text-secondary hover:border-primary hover:text-primary ${className}`}
        >
            {next === "ar" ? "العربية" : "English"}
        </button>
    )
}