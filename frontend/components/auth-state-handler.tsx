"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { getCachedUser, getToken } from "@/lib/auth-client"

const baseClass = "inline-flex h-9 shrink-0 items-center justify-center whitespace-nowrap rounded-md px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
const outlineClass = `${baseClass} border border-primary bg-background text-primary hover:bg-primary hover:text-white`
const primaryClass = `${baseClass} bg-primary text-white hover:bg-primary/90`

export function AuthStateHandler() {
  const [isLoggedIn, setIsLoggedIn] = useState(false)
  const [isAdmin, setIsAdmin] = useState(false)

  useEffect(() => {
    const loggedIn = Boolean(getToken())
    setIsLoggedIn(loggedIn)
    // Navigation only: protected layouts re-check authorization on the server.
    setIsAdmin(loggedIn && getCachedUser()?.role === "admin")
  }, [])

  return (
    <div className="flex items-center gap-4">
      {isLoggedIn ? (
        <>
          <Link href="/dashboard" className={outlineClass}>
            Dashboard
          </Link>
          {isAdmin && (
            <Link href="/admin" className={primaryClass}>
              Admin
            </Link>
          )}
        </>
      ) : (
        <>
          {/* Native navigation also works if the client router fails. */}
          <a href="/login" className={outlineClass}>
            Sign In
          </a>
          <Link href="/symptom-checker" className={primaryClass}>
            Get Started
          </Link>
        </>
      )}
    </div>
  )
}
