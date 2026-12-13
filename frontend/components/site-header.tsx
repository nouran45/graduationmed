import Link from "next/link"
import { Phone } from "lucide-react"

import { Logo } from "@/components/logo"
// Adjust this path to wherever AuthStateHandler lives in your project.
import { AuthStateHandler } from "@/components/auth-state-handler"

const NAV_LINKS = [
    { href: "/", label: "Home" },
    { href: "/lab-assessments", label: "Lab Assessments" },
    { href: "/x-ray", label: "X-ray Analysis" },
    { href: "/skin-checker", label: "Skin Assessment" },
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
    return (
        <header className="sticky top-0 z-50 border-b bg-white shadow-sm">
            <div className="bg-primary">
                <div className="container mx-auto flex items-center justify-between px-4 py-2 text-sm text-white">
                    <div className="flex items-center gap-2">
                        <Phone className="h-3.5 w-3.5" />
                        <span>Patient Support: (800) 555-1234</span>
                    </div>
                    <div className="hidden items-center gap-5 sm:flex">
                        <Link href="/login" className="hover:underline">
                            Patient Portal
                        </Link>
                        <Link href="/about" className="hover:underline">
                            About Us
                        </Link>
                        <Link href="/contact" className="hover:underline">
                            Contact
                        </Link>
                    </div>
                </div>
            </div>

            <div className="container mx-auto flex items-center justify-between gap-6 px-4 py-3.5">
                <div className="flex items-center gap-10">
                    <Logo />
                    <nav aria-label="Main navigation" className="hidden items-center gap-1 xl:flex">
                        {NAV_LINKS.map((link) => (
                            <Link
                                key={link.href}
                                href={link.href}
                                aria-current={link.href === activeHref ? "page" : undefined}
                                className={navLinkClass(link.href === activeHref)}
                            >
                                {link.label}
                            </Link>
                        ))}
                    </nav>
                </div>

                <AuthStateHandler />
            </div>

            {/* Scrollable nav for screens below xl */}
            <nav
                aria-label="Main navigation"
                className="container mx-auto flex gap-1 overflow-x-auto border-t px-4 py-2 xl:hidden"
            >
                {NAV_LINKS.map((link) => (
                    <Link
                        key={link.href}
                        href={link.href}
                        aria-current={link.href === activeHref ? "page" : undefined}
                        className={navLinkClass(link.href === activeHref)}
                    >
                        {link.label}
                    </Link>
                ))}
            </nav>
        </header>
    )
}