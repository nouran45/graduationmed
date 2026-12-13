"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { LogOut } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getCachedUser, getToken } from "@/lib/auth-client"

const API_BASE = (
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000"
).replace(/\/$/, "")

export function AuthStateHandler() {
  const router = useRouter()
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
        await fetch(`${API_BASE}/logout`, {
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
    <div className="flex items-center gap-4">
      <Link href="/login">
        <Button
          variant="outline"
          size="sm"
          className="inline-flex border-primary text-primary hover:bg-primary hover:text-white"
        >
          Sign In
        </Button>
      </Link>
      <Link href="/symptom-checker">
        <Button size="sm" className="bg-primary text-white hover:bg-primary/90">
          Get Started
        </Button>
      </Link>
    </div>
  )

  // Server render and signed-out state
  if (!isClient || !isLoggedIn) return signedOut

  return (
    <div className="flex items-center gap-3">
      <Link href="/dashboard">
        <Button
          variant="outline"
          size="sm"
          className="border-primary text-primary hover:bg-primary hover:text-white"
        >
          Dashboard
        </Button>
      </Link>

      {isAdmin && (
        <Link href="/admin">
          <Button size="sm" className="bg-primary text-white hover:bg-primary/90">
            Admin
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
      >
        <LogOut className="mr-1.5 h-4 w-4" />
        {loggingOut ? "Signing out…" : "Logout"}
      </Button>
    </div>
  )
}