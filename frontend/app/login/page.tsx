"use client"

import React, { useState, useEffect } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, Eye, EyeOff } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Logo } from "@/components/logo"
import { LanguageSwitcher, useLanguage } from "@/lib/i18n"
import { useToast } from "@/hooks/use-toast"

const API_BASE = (
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000"
).replace(/\/$/, "")

const PHARMACY_PORTAL = "/pharmacy/portal"

// Patients land on the main page (the navbar there has Dashboard and Logout).
const HOME = "/"

const ROLE_ROUTES: Record<string, string> = {
  super_admin: "/admin",
  admin: "/admin",

  // Default for a pharmacist with no approved pharmacy yet.
  pharmacist: "/pharmacy",

  // Approved owners and staff always land in the portal.
  pharmacy_owner: PHARMACY_PORTAL,
  pharmacy_staff: PHARMACY_PORTAL,

  physician: "/physician",
  patient: HOME,
}

const PATIENT_DESTINATIONS = new Set([
  "/dashboard",
  "/dashboard/screenings",
  "/dashboard/assessments",
  "/dashboard/activity",
  "/dashboard/medical-history",
  "/dashboard/prescriptions",
  "/dashboard/orders",
  // New pharmacy applicants are still patients until an admin approves them.
  PHARMACY_PORTAL,
])

function getDashboardRoute(userRole?: string): string {
  // The backend treats an account without a role as a patient.
  const role = userRole || "patient"
  const defaultRoute = ROLE_ROUTES[role] || HOME

  // Only patients can use the optional `next` redirect.
  // This prevents redirects to arbitrary external URLs or protected areas.
  if (role === "patient" && typeof window !== "undefined") {
    const next = new URLSearchParams(window.location.search).get("next")

    if (next && PATIENT_DESTINATIONS.has(next)) {
      return next
    }
  }

  return defaultRoute
}

// GET helper: returns parsed JSON, or null on any failure.
async function authGet(path: string, token: string): Promise<any | null> {
  try {
    const response = await fetch(`${API_BASE}${path}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(5000),
    })
    return response.ok ? await response.json() : null
  } catch (error) {
    console.error(`Request to ${path} failed:`, error)
    return null
  }
}

// Decides where a signed-in user belongs.
//  - admin / physician / pharmacy_owner / pharmacy_staff: fixed role route
//  - pharmacist: owner portal once an approved pharmacy is linked
//  - patient: honours ?next=, then pharmacy applicants go to the portal,
//    everyone else lands on the main page
async function resolveDestination(
  user: { role?: string; email?: string } | undefined,
  token: string,
): Promise<string> {
  const role = user?.role || "patient"
  const route = getDashboardRoute(role)

  if (role !== "patient" && role !== "pharmacist") return route

  if (role === "pharmacist") {
    // Same approved-owner / staff-membership logic the portal uses.
    const accessible = await authGet("/api/pharmacy-applications/accessible", token)
    if (Array.isArray(accessible) && accessible.length > 0) {
      return PHARMACY_PORTAL
    }
    return route
  }

  // Patients: an explicit ?next= destination wins.
  if (route !== HOME) return route

  // Signed up as a pharmacy in this browser (routing hint only, grants no access).
  const email = user?.email?.toLowerCase()
  if (email && localStorage.getItem(`pharmacy_signup:${email}`)) {
    return PHARMACY_PORTAL
  }

  if (await authGet("/api/pharmacy-applications/me", token)) {
    return PHARMACY_PORTAL
  }

  return route
}

export default function LoginPage() {
  const { t } = useLanguage()
  const router = useRouter()
  const { toast } = useToast()

  const [isLoading, setIsLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [formError, setFormError] = useState("")
  const [asPharmacy, setAsPharmacy] = useState(false)
  const signupHref = asPharmacy ? "/signup?role=pharmacy" : "/signup"

  // Preselect pharmacy sign-in when arriving from the pharmacy flow.
  useEffect(() => {
    const next = new URLSearchParams(window.location.search).get("next")
    if (next === PHARMACY_PORTAL) setAsPharmacy(true)
  }, [])

  useEffect(() => {
    let cancelled = false

    const verifyToken = async () => {
      const token = localStorage.getItem("access_token")
      if (!token) return

      try {
        const response = await fetch(`${API_BASE}/users/me`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        })

        if (!response.ok) {
          localStorage.removeItem("access_token")
          localStorage.removeItem("user")
          localStorage.removeItem("isLoggedIn")
          return
        }

        const user = await response.json()

        if (cancelled) return

        localStorage.setItem("user", JSON.stringify(user))
        localStorage.setItem("isLoggedIn", "true")

        const destination = await resolveDestination(user, token)
        if (!cancelled) router.replace(destination)
      } catch (error) {
        console.error("Token verification failed:", error)
      }
    }

    verifyToken()

    return () => {
      cancelled = true
    }
  }, [router])

  const handleLogin = async (credentials: {
    email: string
    password: string
  }) => {
    try {
      const response = await fetch(`${API_BASE}/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: credentials.email,
          password: credentials.password,
        }),
      })

      if (!response.ok) {
        let errorMessage = t("Login failed")

        try {
          const errorData = await response.json()

          if (Array.isArray(errorData.detail)) {
            errorMessage = errorData.detail
              .map((err: any) => {
                const location = Array.isArray(err.loc)
                  ? err.loc.join(".")
                  : t("Error")

                return `${location}: ${err.msg || t("Invalid value")}`
              })
              .join("\n")
          } else if (typeof errorData.detail === "string") {
            errorMessage = errorData.detail
          } else if (errorData.message) {
            errorMessage = errorData.message
          } else {
            errorMessage = response.statusText || t("Login failed")
          }
        } catch {
          errorMessage = response.statusText || t("Login failed")
        }

        throw new Error(errorMessage)
      }

      const data = await response.json()

      if (!data.access_token) {
        throw new Error(t("No access token received from the server."))
      }

      // Preserve the existing local authentication storage contract.
      localStorage.setItem("access_token", data.access_token)
      localStorage.setItem("user", JSON.stringify(data.user || {}))
      localStorage.setItem("isLoggedIn", "true")

      return data
    } catch (error) {
      console.error("Login error:", error)
      throw error
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError("")
    setIsLoading(true)

    try {
      const data = await handleLogin({ email, password })

      toast({
        title: t("Login successful"),
        description: t("You are now logged in to your account."),
      })

      // Redirect using the role returned by the backend.
      const role = data.user?.role || "patient"
      const wantsPortal =
        data.redirectTo === PHARMACY_PORTAL || (asPharmacy && role === "patient")

      router.replace(
        wantsPortal
          ? PHARMACY_PORTAL
          : await resolveDestination({ email, ...data.user }, data.access_token),
      )
    } catch (error) {
      let errorMessage = t("Invalid email or password. Please try again.")

      if (error instanceof TypeError) {
        errorMessage =
          t("Cannot connect to the server. Please check that the backend is running and try again.")
      } else if (error instanceof Error) {
        errorMessage = error.message
      }

      setFormError(errorMessage)

      toast({
        title: t("Login failed"),
        description: t(errorMessage),
        variant: "destructive",
      })
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-muted flex flex-col">
      <header className="bg-white border-b border-gray-200">
        <div className="container py-4">
          <div className="flex justify-between items-center">
            <Logo />

            <LanguageSwitcher className="ms-auto me-4" />

            <Link
              href="/"
              className="flex items-center gap-2 text-secondary hover:text-primary transition-colors"
            >
              <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
              <span>{t("Back to Home")}</span>
            </Link>
          </div>
        </div>
      </header>

      <div className="flex-1 flex items-center justify-center p-4">
        <Card className="w-full max-w-md border-0 shadow-lg">
          <CardHeader className="space-y-1">
            <CardTitle className="text-2xl font-bold text-center text-secondary">
              {asPharmacy ? t("Pharmacy sign in") : t("Sign in to your account")}
            </CardTitle>

            <CardDescription className="text-center">
              {asPharmacy
                ? t("Enter your email and password to open the pharmacy portal")
                : t("Enter your email and password to access your health dashboard")}
            </CardDescription>
          </CardHeader>

          <form onSubmit={handleSubmit}>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-2" role="group" aria-label={t("Account type")}>
                <Button
                  type="button"
                  variant={asPharmacy ? "outline" : "default"}
                  aria-pressed={!asPharmacy}
                  onClick={() => setAsPharmacy(false)}
                >
                  {t("Personal")}
                </Button>
                <Button
                  type="button"
                  variant={asPharmacy ? "default" : "outline"}
                  aria-pressed={asPharmacy}
                  onClick={() => setAsPharmacy(true)}
                >
                  {t("Pharmacy")}
                </Button>
              </div>

              {formError && (
                <p
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 whitespace-pre-line"
                >
                  {t(formError)}
                </p>
              )}

              <div className="space-y-2">
                <Label htmlFor="email" className="text-secondary">
                  {t("Email")}
                </Label>

                <Input
                  id="email"
                  type="email"
                  placeholder="name@example.com"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="border-gray-300 focus:border-primary focus:ring-primary"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password" className="text-secondary">
                    {t("Password")}
                  </Label>

                  <Link
                    href="/forgot-password"
                    className="text-sm text-primary hover:underline"
                  >
                    {t("Forgot password?")}
                  </Link>
                </div>

                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="border-gray-300 focus:border-primary focus:ring-primary pe-10"
                  />

                  <button
                    type="button"
                    aria-label={showPassword ? t("Hide password") : t("Show password")}
                    aria-pressed={showPassword}
                    className="absolute end-3 top-1/2 -translate-y-1/2 text-gray-500"
                    onClick={() => setShowPassword((previous) => !previous)}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="remember"
                  className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                />

                <Label htmlFor="remember" className="text-sm text-gray-600">
                  {t("Remember me")}
                </Label>
              </div>
            </CardContent>

            <CardFooter className="flex flex-col space-y-4">
              <Button
                type="submit"
                className="w-full bg-primary text-white hover:bg-primary/90"
                disabled={isLoading}
              >
                {isLoading ? t("Signing in...") : t("Sign In")}
              </Button>

              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <span className="w-full border-t" />
                </div>

                <div className="relative flex justify-center text-xs uppercase">
                  <span className="bg-white px-2 text-gray-500">
                    {t("Or continue with")}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <Button variant="outline" type="button" className="border-gray-300">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="me-2"
                    aria-hidden="true"
                  >
                    <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
                  </svg>
                  Facebook
                </Button>

                <Button variant="outline" type="button" className="border-gray-300">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="me-2"
                    aria-hidden="true"
                  >
                    <path d="M23 3a10.9 10.9 0 0 1-3.14 1.53 4.48 4.48 0 0 0-7.86 3v1A10.66 10.66 0 0 1 3 4s-4 9 5 13a11.64 11.64 0 0 1-7 2c9 5 20 0 20-11.5a4.5 4.5 0 0 0-.08-.83A7.72 7.72 0 0 0 23 3z" />
                  </svg>
                  Google
                </Button>
              </div>

              <div className="text-center text-sm mt-4">
                <span className="text-gray-600">{t("Don't have an account?")}</span>{" "}
                <Link href={signupHref} className="text-primary hover:underline">
                  {t("Sign up")}
                </Link>
              </div>
            </CardFooter>
          </form>
        </Card>
      </div>
    </div>
  )
}