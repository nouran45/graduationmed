
"use client";

import { Fragment, useEffect, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getToken } from "@/lib/auth-client";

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
    <div>
      <Fragment key={session}>
        {children}
      </Fragment>
    </div>
  );
}
