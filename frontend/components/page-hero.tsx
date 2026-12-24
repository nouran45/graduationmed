"use client"

import Link from "next/link"
import { ArrowLeft, CheckCircle2, ChevronRight, ShieldCheck } from "lucide-react"
import { useLanguage } from "@/lib/i18n"

type Crumb = { label: string; href?: string }

type PageHeroProps = {
    crumbs: Crumb[]
    badge: string
    title: string
    description: string
    highlights?: string[]
    breadcrumbLabel?: string
}

/** Shared hero used at the top of every assessment page. */
export function PageHero({
    crumbs,
    badge,
    title,
    description,
    highlights,
    breadcrumbLabel = "Breadcrumb",
}: PageHeroProps) {
    const { t } = useLanguage()

    return (
        <section className="border-b bg-white">
            <div className="container mx-auto max-w-6xl px-4 py-10 md:py-14">
                <nav aria-label={t(breadcrumbLabel)} className="mb-6 flex flex-wrap items-center gap-1.5 text-sm text-gray-500">
                    {crumbs.map((crumb, index) => (
                        <span key={crumb.label} className="inline-flex items-center gap-1.5">
                            {index > 0 && <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" />}
                            {crumb.href ? (
                                <Link
                                    href={crumb.href}
                                    className="inline-flex items-center gap-1.5 transition-colors hover:text-primary"
                                >
                                    {index === 0 && <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />}
                                    {t(crumb.label)}
                                </Link>
                            ) : (
                                <span className="font-medium text-secondary">{t(crumb.label)}</span>
                            )}
                        </span>
                    ))}
                </nav>

                <div className={highlights?.length ? "grid items-end gap-8 lg:grid-cols-[1.3fr_1fr]" : ""}>
                    <div>
                        <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-primary">
                            <ShieldCheck className="h-4 w-4" />
                            {t(badge)}
                        </div>

                        <h1 className="text-3xl font-bold tracking-tight text-secondary md:text-4xl lg:text-5xl">
                            {t(title)}
                        </h1>

                        <p className="mt-4 max-w-2xl text-base leading-7 text-gray-600">{t(description)}</p>
                    </div>

                    {highlights?.length ? (
                        <ul className="space-y-3">
                            {highlights.map((item) => (
                                <li
                                    key={item}
                                    className="flex items-center gap-3 rounded-xl border bg-white p-3.5 shadow-sm"
                                >
                                    <CheckCircle2 className="h-5 w-5 shrink-0 text-primary" />
                                    <span className="text-sm font-medium text-secondary">{t(item)}</span>
                                </li>
                            ))}
                        </ul>
                    ) : null}
                </div>
            </div>
        </section>
    )
}