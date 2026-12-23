"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import {
  Activity,
  CalendarDays,
  ClipboardList,
  FileHeart,
  FileText,
  Home,
  LayoutDashboard,
  LogOut,
  Package,
  ShoppingBag,
  X,
} from "lucide-react";
import { Sidebar } from "@/components/ui/sidebar";
import {
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { logout } from "@/lib/auth-client";
import { useDashboardData } from "@/components/patient-dashboard/dashboard-data-provider";
import { LanguageSwitcher, useLanguage } from "@/lib/i18n";
import { SheetDescription, SheetTitle } from "@/components/ui/sheet";

const navGroups = [
  {
    label: "Main",
    items: [
      { href: "/", label: "Home", icon: Home },
    ],
  },
  {
    label: "Workspace",
    items: [
      { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
      { href: "/dashboard/screenings", label: "Health assessments", icon: Activity },
      { href: "/dashboard/assessments", label: "Assessment history", icon: ClipboardList },
      { href: "/dashboard/activity", label: "Activity", icon: CalendarDays },
    ],
  },
  {
    label: "Your health",
    items: [
      { href: "/dashboard/medical-history", label: "Medical records", icon: FileHeart },
      { href: "/dashboard/prescriptions", label: "Prescriptions", icon: FileText },
    ],
  },
  {
    label: "Pharmacy",
    items: [
      { href: "/dashboard/orders", label: "Orders & cart", icon: Package },
    ],
  },
];

function routeLabel(pathname: string) {
  if (pathname === "/") return "Home";

  for (const group of navGroups) {
    const match = group.items.find((item) => item.href === pathname);
    if (match) return match.label;
  }

  return "Patient workspace";
}

function SidebarNavigation() {
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();
  const { language, t } = useLanguage();
  const previousPathname = useRef(pathname);

  useEffect(() => {
    if (previousPathname.current !== pathname) {
      previousPathname.current = pathname;
      setOpenMobile(false);
    }
  }, [pathname, setOpenMobile]);

  return (
    <>
      {navGroups.map((group) => (
        <SidebarGroup key={group.label}>
          <SidebarGroupLabel className="px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-white/55">
            {t(group.label)}
          </SidebarGroupLabel>

          <SidebarMenu>
            {group.items.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : item.href === "/dashboard"
                    ? pathname === item.href
                    : pathname === item.href ||
                    pathname.startsWith(`${item.href}/`);

              const Icon = item.icon;

              return (
                <SidebarMenuItem key={item.href}>
                  <SidebarMenuButton
                    asChild
                    isActive={active}
                    tooltip={{
                      children: t(item.label),
                      side: language === "ar" ? "left" : "right",
                    }}
                    className={`h-10 rounded-xl px-3 text-sm font-medium text-white/85 hover:bg-white/10 hover:text-white data-[active=true]:bg-emerald-600 data-[active=true]:text-white data-[active=true]:shadow-sm ${language === "ar" ? "text-right" : ""}`}
                  >
                    <Link href={item.href} onClick={() => setOpenMobile(false)}>
                      <Icon />
                      <span>{t(item.label)}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              );
            })}
          </SidebarMenu>
        </SidebarGroup>
      ))}
    </>
  );
}

function SidebarMobileClose() {
  const { isMobile, setOpenMobile } = useSidebar();
  const { t } = useLanguage();

  if (!isMobile) return null;

  return (
    <button
      type="button"
      aria-label={t("Close sidebar")}
      onClick={() => setOpenMobile(false)}
      className="grid size-11 shrink-0 place-items-center rounded-lg text-white/75 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
    >
      <X className="size-5" />
    </button>
  );
}

function SidebarMobileA11y() {
  const { isMobile } = useSidebar();
  const { t } = useLanguage();

  if (!isMobile) return null;

  return (
    <>
      <SheetTitle className="sr-only">{t("Patient navigation")}</SheetTitle>
      <SheetDescription className="sr-only">
        {t("Navigate your patient workspace.")}
      </SheetDescription>
    </>
  );
}

function DashboardShellContent({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { data } = useDashboardData();
  const { language, t } = useLanguage();

  const initials = (data?.name || "Patient")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  return (
    <SidebarProvider
      defaultOpen
      className="min-h-svh bg-slate-50"
      style={
        {
          "--sidebar-background": "215 88% 18%",
          "--sidebar-foreground": "210 40% 98%",
          "--sidebar-primary": "145 85% 36%",
          "--sidebar-primary-foreground": "0 0% 100%",
          "--sidebar-accent": "215 62% 25%",
          "--sidebar-accent-foreground": "0 0% 100%",
          "--sidebar-border": "215 55% 25%",
          "--sidebar-ring": "145 70% 45%",
        } as React.CSSProperties
      }
    >
      <Sidebar
        side={language === "ar" ? "right" : "left"}
        collapsible="icon"
        variant="sidebar"
        className="border-r-0 [&_[data-sidebar=sidebar]]:!bg-[#062756]"
      >
        <SidebarHeader className="h-[76px] flex-row items-center justify-between px-4">
          <SidebarMobileA11y />
          <Link
            href="/dashboard"
            aria-label={t("ShifAI patient overview")}
            className="flex items-center gap-2.5"
          >
            <span className="grid size-9 place-items-center rounded-xl bg-emerald-500/15 text-emerald-300">
              <Activity className="size-5" />
            </span>

            <span className="group-data-[collapsible=icon]:hidden">
              <span className="block text-[17px] font-bold tracking-tight text-white">
                ShifAI
              </span>
              <span className="block text-[10px] font-medium tracking-[0.13em] text-white/55">
                {t("PATIENT SPACE")}
              </span>
            </span>
          </Link>
          <SidebarMobileClose />
        </SidebarHeader>

        <SidebarContent className="px-2 pt-2 [scrollbar-width:thin] [scrollbar-color:#365477_transparent] [&::-webkit-scrollbar]:w-[5px] [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-[#365477]">
          <SidebarNavigation />
        </SidebarContent>

        <SidebarFooter className="gap-2 p-3">
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                asChild
                className={`h-10 rounded-xl px-3 text-white/85 hover:bg-white/10 hover:text-white ${language === "ar" ? "text-right" : ""}`}
              >
                <Link href="/pharmacy">
                  <ShoppingBag />
                  <span>{t("Visit pharmacy")}</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>

            <SidebarMenuItem>
              <SidebarMenuButton
                onClick={() => void logout("/login")}
                className={`h-10 rounded-xl px-3 text-white/75 hover:bg-white/10 hover:text-white ${language === "ar" ? "text-right" : ""}`}
              >
                <LogOut className={language === "ar" ? "-scale-x-100" : undefined} />
                <span>{t("Sign out")}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>

          <div className="rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2.5 group-data-[collapsible=icon]:hidden">
            <p className="text-xs font-semibold text-white">
              {t("Your information stays personal")}
            </p>
            <p className="mt-1 text-[11px] leading-4 text-white/55">
              {t("Only records linked to your account are shown here.")}
            </p>
          </div>
        </SidebarFooter>

        <SidebarRail aria-label={t("Toggle Sidebar")} title={t("Toggle Sidebar")} />
      </Sidebar>

      <SidebarInset className="min-h-svh min-w-0 bg-slate-50">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <SidebarTrigger
              aria-label={t("Toggle Sidebar")}
              className={`size-9 rounded-lg border border-slate-200 text-slate-600 ${language === "ar" ? "[&>svg]:rotate-180" : ""}`}
            />

            <span className="hidden text-sm text-slate-400 sm:inline">
              {t("My space")}
            </span>

            <span className="hidden text-slate-300 sm:inline">/</span>

            <span className="truncate text-sm font-semibold text-[#082C52]">
              {t(routeLabel(pathname))}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <span className="hidden items-center gap-2 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700 sm:inline-flex">
              <span className="size-1.5 rounded-full bg-emerald-600" />
              {t("Personal records")}
            </span>

            <LanguageSwitcher className="shrink-0" />

            <span
              className="grid size-9 place-items-center rounded-full border border-emerald-100 bg-emerald-50 text-xs font-bold text-emerald-700"
              aria-label={data?.name || t("Patient profile")}
            >
              {initials || "P"}
            </span>
          </div>
        </header>

        <div className="w-full px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}

export default function PatientDashboardShell({
  children,
}: {
  children: React.ReactNode;
}) {
  return <DashboardShellContent>{children}</DashboardShellContent>;
}