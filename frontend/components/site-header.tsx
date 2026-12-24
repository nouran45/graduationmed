"use client"

import Link from "next/link"
import { Phone } from "lucide-react"

import { Logo } from "@/components/logo"
import { AuthStateHandler } from "@/components/auth-state-handler"
import { LanguageSwitcher, useLanguage } from "@/lib/i18n"

const NAV_LINKS = [
    { href: "/", label: "Home" },
    { href: "/lab-assessments", label: "Lab Assessments" },
    { href: "/x-ray", label: "X-ray Analysis" },
    { href: "/skin-checker", label: "Skin Analysis Checker" },
]

function navLinkClass(active: boolean) {
    return active
        ? "shrink-0 rounded-lg bg-primary/10 px-3 py-2 text-sm font-semibold text-primary"
        : "shrink-0 rounded-lg px-3 py-2 text-sm font-medium text-gray-600 transition-colors hover:bg-muted hover:text-secondary"
}

/**
 * Shared header for every assessment page.
 * Pass `activeHref` (one of the NAV_LINKS hrefs) to highlight the current section.
 */
export function SiteHeader({ activeHref }: { activeHref?: string }) {
    const { t } = useLanguage()

    return (
        <header className="sticky top-0 z-50 border-b bg-white shadow-sm">
            <div className="container mx-auto flex items-center justify-between gap-2 px-4 py-3.5 sm:gap-6">
                <div className="flex items-center gap-10">
                    <Logo />
                    <nav aria-label={t("Main navigation")} className="hidden items-center gap-1 xl:flex">
                        {NAV_LINKS.map((link) => (
                            <Link
                                key={link.href}
                                href={link.href}
                                aria-current={link.href === activeHref ? "page" : undefined}
                                className={navLinkClass(link.href === activeHref)}
                            >
                                {t(link.label)}
                            </Link>
                        ))}
                    </nav>
                </div>

                <div className="flex shrink-0 items-center gap-2 sm:gap-3">
                    <LanguageSwitcher />
                    <AuthStateHandler compact />
                </div>
            </div>

            {/* Scrollable nav for screens below xl */}
            <nav
                aria-label={t("Main navigation")}
                className="container mx-auto flex gap-1 overflow-x-auto border-t px-4 py-2 xl:hidden"
            >
                {NAV_LINKS.map((link) => (
                    <Link
                        key={link.href}
                        href={link.href}
                        aria-current={link.href === activeHref ? "page" : undefined}
                        className={navLinkClass(link.href === activeHref)}
                    >
                        {t(link.label)}
                    </Link>
                ))}
            </nav>
        </header>
    )
}