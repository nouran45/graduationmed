"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getToken } from "@/lib/auth-client";
import { DashboardDataProvider } from "@/components/patient-dashboard/dashboard-data-provider";
import PatientDashboardShell from "@/components/patient-dashboard/layout/PatientDashboardShell";
import { Skeleton } from "@/components/ui/skeleton";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [authorized, setAuthorized] = useState(false);

  useEffect(() => {
    if (!getToken()) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
      return;
    }
    setAuthorized(true);
  }, [pathname, router]);

  if (!authorized) {
    return (
      <div className="flex min-h-svh items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="mt-3 h-3 w-56" />
          <Skeleton className="mt-8 h-24 w-full" />
          <p className="mt-4 text-center text-xs text-muted-foreground">Checking your patient session…</p>
        </div>
      </div>
    );
  }

  return (
    <DashboardDataProvider>
      <PatientDashboardShell>{children}</PatientDashboardShell>
    </DashboardDataProvider>
  );
}
