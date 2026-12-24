
"use client"

import React, { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Building2,
  ClipboardCheck,
  Cpu,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  ScrollText,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Users,
  UserCog,
  X,
} from "lucide-react"

import "./globals.css"
import { Logo } from "@/components/logo"
import { ADMIN_ROLES, adminFetch, clearSession } from "@/lib/lib/admin-api"
import { useLanguage } from "@/lib/i18n"

type NavItem = {
  href: string
  label: string
  icon: React.ElementType
  badge?: "approvals" | "alerts"
}

const NAV: { title?: string; items: NavItem[] }[] = [
  {
    items: [
      { href: "/admin", label: "Overview", icon: LayoutDashboard },
    ],
  },
  {
    title: "Management",
    items: [
      {
        href: "/admin/approvals",
        label: "Pharmacy Approvals",
        icon: ClipboardCheck,
        badge: "approvals",
      },
      {
        href: "/admin/pharmacy-applications",
        label: "Pharmacy Applications",
        icon: ShieldCheck,
      },
      {
        href: "/admin/pharmacies",
        label: "Pharmacy Management",
        icon: Building2,
      },
      {
        href: "/admin/users",
        label: "User Management",
        icon: Users,
      },
      {
        href: "/admin/physicians",
        label: "Physician Management",
        icon: Stethoscope,
      },
    ],
  },
  {
    title: "System Monitoring",
    items: [
      {
        href: "/admin/integrations",
        label: "PharmaSync Monitor",
        icon: Activity,
      },
      {
        href: "/admin/ai-services",
        label: "AI Services",
        icon: Cpu,
      },
      {
        href: "/admin/analytics",
        label: "Platform Analytics",
        icon: BarChart3,
      },
    ],
  },
  {
    title: "Security & Configuration",
    items: [
      {
        href: "/admin/security",
        label: "Security Dashboard",
        icon: ShieldAlert,
        badge: "alerts",
      },
      {
        href: "/admin/audit-logs",
        label: "Audit Logs",
        icon: ScrollText,
      },
      {
        href: "/admin/administrators",
        label: "Admin Management",
        icon: UserCog,
      },
      {
        href: "/admin/settings",
        label: "Settings",
        icon: Settings,
      },
    ],
  },
  {
    title: "Website",
    items: [
      {
        href: "/",
        label: "Back to Website",
        icon: Home,
      },
      {
        href: "/dashboard",
        label: "User Dashboard",
        icon: LayoutDashboard,
      },
    ],
  },
]

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const { language, t } = useLanguage()
  const router = useRouter()
  const pathname = usePathname()

  const [me, setMe] = useState<any>(null)
  const [pending, setPending] = useState<number | null>(null)
  const [openAlerts, setOpenAlerts] = useState<number | null>(null)
  const [open, setOpen] = useState(false)

  // Administrator authentication and role verification.
  // The backend remains responsible for enforcing authorization.
  useEffect(() => {
    let cancelled = false

    const check = async () => {
      if (!localStorage.getItem("access_token")) {
        router.replace("/login")
        return
      }

      try {
        const user = await adminFetch<any>("/users/me")

        if (cancelled) return

        if (!ADMIN_ROLES.includes(user.role)) {
          router.replace("/dashboard")
          return
        }

        setMe(user)
      } catch {
        if (!cancelled) {
          router.replace("/login")
        }
      }
    }

    check()

    return () => {
      cancelled = true
    }
  }, [router])

  // Load pending pharmacy approvals and refresh every minute.
  useEffect(() => {
    if (!me) return

    let cancelled = false

    const loadPendingApprovals = () => {
      adminFetch<{ pending_applications: number }>("/admin/badges")
        .then((data) => {
          if (!cancelled) {
            setPending(data.pending_applications)
          }
        })
        .catch(() => {
          // Keep the existing badge value if the request fails.
        })
    }

    // Open security alerts (Security Dashboard badge).
    const loadOpenAlerts = () => {
      adminFetch<{ total: number }>("/api/security/alerts?status=open&limit=1")
        .then((data) => {
          if (!cancelled) setOpenAlerts(data.total)
        })
        .catch(() => {
          // Keep the existing badge value if the request fails.
        })
    }

    loadPendingApprovals()
    loadOpenAlerts()

    const interval = setInterval(() => {
      loadPendingApprovals()
      loadOpenAlerts()
    }, 60000)

    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [me, pathname])

  // Close the mobile navigation after changing pages.
  useEffect(() => {
    setOpen(false)
  }, [pathname])

  const handleLogout = () => {
    clearSession()
    router.replace("/login")
  }

  if (!me) {
    return (
      <div className="admin-shell flex min-h-screen items-center justify-center text-sm text-slate-500">
        <div className="flex items-center gap-3">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-teal-600 border-t-transparent" />
          {t("Verifying administrator access…")}
        </div>
      </div>
    )
  }

  const isActive = (href: string) =>
    href === "/admin"
      ? pathname === "/admin"
      : href === "/"
        ? pathname === "/"
        : pathname.startsWith(href)

  const roleLabel =
    me.role === "super_admin" ? t("Super Admin") : t("Administrator")

  const displayName =
    `${me.firstName || ""} ${me.lastName || ""}`.trim() || me.email

  const sidebar = (
    <div className="flex h-full flex-col bg-slate-900 text-slate-300">
      {/* Sidebar branding */}
      <div className="flex items-center gap-3 border-b border-slate-800 px-5 py-5">
        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-500 text-white">
          <ShieldCheck className="h-5 w-5" />
        </div>

        <div>
          <p className="text-base font-bold leading-tight text-white">
            ShifAI
          </p>
          <p className="text-[10px] font-medium uppercase tracking-widest text-slate-400">
            {t("Administration Portal")}
          </p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="admin-nav-scroll flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {NAV.map((group, groupIndex) => (
          <div key={groupIndex}>
            {group.title && (
              <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                {t(group.title)}
              </p>
            )}

            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon
                const active = isActive(item.href)

                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={() => setOpen(false)}
                      className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${active
                          ? "bg-teal-600 text-white"
                          : "hover:bg-slate-800 hover:text-white"
                        }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />

                      <span className="flex-1 truncate">
                        {t(item.label)}
                      </span>

                      {item.badge === "approvals" && pending !== null && pending > 0 && (
                        <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-slate-900">
                          {pending}
                        </span>
                      )}

                      {item.badge === "alerts" && openAlerts !== null && openAlerts > 0 && (
                        <span
                          className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white"
                          title={t("Open security alerts")}
                        >
                          {openAlerts}
                        </span>
                      )}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Administrator profile and logout */}
      <div className="border-t border-slate-800 p-4">
        <div className="mb-3 flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-700 text-sm font-semibold text-white">
            {displayName.charAt(0).toUpperCase()}
          </div>

          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-white">
              {displayName}
            </p>
            <p className="text-xs text-teal-400">{roleLabel}</p>
            <p className="truncate text-xs text-slate-400">{me.email}</p>
          </div>
        </div>

        <button
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-sm hover:bg-slate-800 hover:text-white"
        >
          <LogOut className="h-4 w-4" />
          {t("Logout")}
        </button>
      </div>
    </div>
  )

  return (
    <div className="admin-shell min-h-screen">
      {/* Desktop sidebar */}
      <aside className={`fixed inset-y-0 z-30 hidden w-[var(--admin-sidebar-width)] lg:block ${language === "ar" ? "right-0" : "left-0"}`}>
        {sidebar}
      </aside>

      {/* Mobile sidebar */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="absolute inset-0 bg-slate-900/50"
            onClick={() => setOpen(false)}
          />

          <aside className={`absolute inset-y-0 w-72 ${language === "ar" ? "right-0" : "left-0"}`}>
            {sidebar}
          </aside>
        </div>
      )}

      {/* Main application */}
      <div className={language === "ar" ? "lg:pr-[var(--admin-sidebar-width)]" : "lg:pl-[var(--admin-sidebar-width)]"}>
        {/* Header */}
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur lg:px-8">
          <div className="flex items-center gap-3">
            <button
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              onClick={() => setOpen(!open)}
              aria-label={t("Toggle navigation")}
              aria-expanded={open}
            >
              {open ? (
                <X className="h-5 w-5" />
              ) : (
                <Menu className="h-5 w-5" />
              )}
            </button>

            <div className="hidden sm:block">
              <Logo asLink={false} />
            </div>

            <span className="text-sm font-medium text-slate-500">
              {t("Administration Portal")}
            </span>
          </div>

          <div className="flex items-center gap-3 text-sm">
            {/* Notifications shortcut */}
            <button
              type="button"
              onClick={() => router.push("/admin/notifications")}
              aria-label={t("Notifications")}
              title={t("Notifications")}
              className="relative rounded-lg border border-slate-200 p-2 text-slate-600 transition-colors hover:bg-slate-100"
            >
              <AlertTriangle className="h-4 w-4" />
            </button>

            <span className="hidden text-slate-500 sm:inline">
              {me.email}
            </span>

            <span className="rounded-full bg-teal-50 px-2.5 py-1 text-xs font-medium text-teal-700">
              {roleLabel}
            </span>
          </div>
        </header>

        {/* Page content */}
        <main className="mx-auto max-w-[1400px] px-4 py-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  )
}
