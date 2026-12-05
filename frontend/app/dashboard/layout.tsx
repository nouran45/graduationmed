
"use client";

import { Fragment, useEffect, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Inter } from "next/font/google";
import { getToken } from "@/lib/auth-client";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-dashboard",
  display: "swap",
});

function subscribe(update: () => void) {
  window.addEventListener("storage", update);
  window.addEventListener("pageshow", update);

  return () => {
    window.removeEventListener("storage", update);
    window.removeEventListener("pageshow", update);
  };
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const path = usePathname();

  const session = useSyncExternalStore<
    string | null | undefined
  >(subscribe, getToken, () => undefined);

  useEffect(() => {
    if (session === null) {
      router.replace(
        "/login?next=" + encodeURIComponent(path)
      );
    }
  }, [session, router, path]);

  if (!session) {
    return (
      <p role="status" className="p-6 text-secondary">
        Checking your session...
      </p>
    );
  }

  return (
    <div className={`${inter.className} ${inter.variable}`}>
      <Fragment key={session}>
        {children}
      </Fragment>
    </div>
  );
}
