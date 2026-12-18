"use client"

import { useCallback, useEffect, useSyncExternalStore } from "react"

import { ar } from "./translations"
import "./rtl.css"

export type Language = "en" | "ar"

const KEY = "language"
const EVENT = "language-change"

// A cookie, so the choice survives a logout that clears localStorage.
function readLanguage(): Language {
    return document.cookie.split("; ").includes(`${KEY}=ar`) ? "ar" : "en"
}

export function setLanguage(language: Language) {
    document.cookie = `${KEY}=${language}; path=/; max-age=31536000; SameSite=Lax`
    window.dispatchEvent(new Event(EVENT))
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
    const language = useSyncExternalStore(subscribe, readLanguage, (): Language => "en")

    // Used by toLocaleString / Intl in the pharmacy pages.
    // Use "ar-EG-u-nu-latn" instead if you prefer 1 2 3 over ١ ٢ ٣.
    const locale = language === "ar" ? "ar-EG" : "en-US"

    useEffect(() => {
        document.documentElement.lang = language
        document.documentElement.dir = language === "ar" ? "rtl" : "ltr"
    }, [language])

    const t = useCallback(
        (text: string, values: Record<string, string | number> = {}) => {
            let result = language === "ar" ? ar[text] ?? text : text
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