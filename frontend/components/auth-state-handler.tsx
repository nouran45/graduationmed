
"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Activity, LogIn, LogOut, Shield, UserRound } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getCachedUser, getToken } from "@/lib/auth-client"
import { useLanguage } from "@/lib/i18n"

const API_BASE = (
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000"
).replace(/\/$/, "")

export function AuthStateHandler({ compact = false }: { compact?: boolean }) {
  const router = useRouter()
  const { t } = useLanguage()
  const [isLoggedIn, setIsLoggedIn] = useState(false)
  const [isClient, setIsClient] = useState(false)
  const [isAdmin, setIsAdmin] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)

  useEffect(() => {
    setIsClient(true)
    const loggedIn = Boolean(getToken())
    setIsLoggedIn(loggedIn)
    // Navigation only: the /admin layout re-checks the role with the server.
    setIsAdmin(loggedIn && getCachedUser()?.role === "admin")
  }, [])

  async function handleLogout() {
    if (loggingOut) return
    setLoggingOut(true)

    const token = getToken()
    try {
      if (token) {
        await fetch(`${ API_BASE }/logout`, {
method: "POST",
  headers: { Authorization: `Bearer ${token}` },
        })
      }
    } catch (error) {
  // Still sign out locally if the server is unreachable.
  console.error("Logout request failed:", error)
} finally {
  localStorage.removeItem("access_token")
  localStorage.removeItem("user")
  localStorage.removeItem("isLoggedIn")
  setIsLoggedIn(false)
  setIsAdmin(false)
  setLoggingOut(false)
  router.replace("/")
  router.refresh()
}
  }

const signedOut = (
  <div className="flex items-center gap-2 sm:gap-4">
    <Link href="/login">
      <Button
        aria-label={compact ? t("Sign in") : undefined}
        variant="outline"
        size="sm"
        className="inline-flex border-primary text-primary hover:bg-primary hover:text-white"
      >
        <LogIn className="h-4 w-4 sm:me-1.5" />
        <span className={compact ? "hidden sm:inline" : undefined}>{t("Sign in")}</span>
      </Button>
    </Link>
    <Link href="/symptom-checker">
      <Button
        aria-label={compact ? t("Start now") : undefined}
        size="sm"
        className="bg-primary text-white hover:bg-primary/90"
      >
        <Activity className="h-4 w-4 sm:me-1.5" />
        <span className={compact ? "hidden sm:inline" : undefined}>{t("Start now")}</span>
      </Button>
    </Link>
  </div>
)

// Server render and signed-out state
if (!isClient || !isLoggedIn) return signedOut

return (
  <div className="flex items-center gap-1.5 sm:gap-3">
    <Link href="/dashboard">
      <Button
        aria-label={compact ? t("My dashboard") : undefined}
        variant="outline"
        size="sm"
        className="border-primary text-primary hover:bg-primary hover:text-white"
      >
        <UserRound className="h-4 w-4 sm:me-1.5" />
        <span className={compact ? "hidden sm:inline" : undefined}>{t("My dashboard")}</span>
      </Button>
    </Link>

    {isAdmin && (
      <Link href="/admin">
        <Button
          aria-label={compact ? t("Admin") : undefined}
          size="sm"
          className="bg-primary text-white hover:bg-primary/90"
        >
          <Shield className="h-4 w-4 sm:me-1.5" />
          <span className={compact ? "hidden sm:inline" : undefined}>{t("Admin")}</span>
        </Button>
      </Link>
    )}

    <Button
      type="button"
      variant="ghost"
      size="sm"
      disabled={loggingOut}
      onClick={() => void handleLogout()}
      className="text-gray-600 hover:text-red-600"
      aria-label={compact ? (loggingOut ? t("Signing out...") : t("Sign out")) : undefined}
    >
      <LogOut className="h-4 w-4 sm:me-1.5" />
      <span className={compact ? "hidden sm:inline" : undefined}>
        {loggingOut ? t("Signing out...") : t("Sign out")}
      </span>
    </Button>
  </div>
)
}
