

"use client"

import { Suspense, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { ArrowLeft, Eye, EyeOff, Store } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Logo } from "@/components/logo"
import { useToast } from "@/hooks/use-toast"
import { LanguageSwitcher, useLanguage } from "@/lib/i18n"

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/$/, "")

const PHARMACY_PORTAL_PATH = "/pharmacy/portal"

export default function SignupPage() {
  return (
    <Suspense fallback={null}>
      <SignupForm />
    </Suspense>
  )
}

// تسجيل الدخول إلى الحساب الجديد باستخدام مفاتيح التخزين نفسها المستخدمة في صفحة تسجيل الدخول.
async function signIn(email: string, password: string): Promise<boolean> {
  try {
    const response = await fetch(`${ API_BASE }/login`, {
method: "POST",
  headers: { "Content-Type": "application/json" },
body: JSON.stringify({ email, password }),
    })
if (!response.ok) return false

const data = await response.json()
if (!data.access_token) return false

localStorage.setItem("access_token", data.access_token)
localStorage.setItem("user", JSON.stringify(data.user || {}))
localStorage.setItem("isLoggedIn", "true")
return true
  } catch (error) {
  console.error("Automatic sign-in failed:", error)
  return false
}
}

function SignupForm() {
  const router = useRouter()
  const { language, t } = useLanguage()
  const searchParams = useSearchParams()
  const isPharmacy = searchParams.get("role") === "pharmacy"
  const loginHref = isPharmacy ? `/login?next=${encodeURIComponent(PHARMACY_PORTAL_PATH)}` : "/login"

  const { toast } = useToast()
  const [isLoading, setIsLoading] = useState(false)
  const [formError, setFormError] = useState("")
  const [showPassword, setShowPassword] = useState(false)

  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    email: "",
    password: "",
    confirmPassword: "",
  })

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target
    setFormData((prev) => ({ ...prev, [name]: value }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError("")

    if (formData.password !== formData.confirmPassword) {
      setFormError("The passwords do not match. Enter the same password in both fields.")
      toast({
        title: "Passwords do not match",
        description: "Make sure both password fields match.",
        variant: "destructive",
      })
      return
    }

    setIsLoading(true)

    try {
      const response = await fetch(`${API_BASE}/register`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(formData),
        credentials: "include",
      })

      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        setFormError(typeof data.detail === "string" ? data.detail : "We couldn't create your account. Check your information and try again.")
      }

      toast({
        title: response.ok ? "Account created successfully" : "Account creation failed",
        description:
          data.message ||
          (Array.isArray(data.detail)
            ? data.detail.map((e: any) => e?.msg ?? "Invalid information").join("\n")
            : data.detail) ||
          "Unknown response",
        variant: response.ok ? "default" : "destructive",
      })

      if (response.ok) {
        // يتيح لصفحة تسجيل الدخول توجيه هذا الحساب إلى بوابة الصيدلية قبل تقديم الطلب.
        if (isPharmacy) localStorage.setItem(`pharmacy_signup:${formData.email.trim().toLowerCase()}`, "1")

        // ينتقل المتقدمون لفتح حساب صيدلية مباشرةً إلى البوابة. وفي حال فشل تسجيل الدخول، يتم توجيههم إلى صفحة تسجيل الدخول.
        if (isPharmacy && (await signIn(formData.email, formData.password))) {
          router.replace(PHARMACY_PORTAL_PATH)
        } else {
          router.push(loginHref)
        }
      }
    } catch (error: any) {
      setFormError("Couldn't connect to the server. Check that the backend is running and try again.")
      toast({
        title: "Error creating account",
        description: error.message || "An unexpected error occurred",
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
            <div className="flex items-center gap-3">
              <LanguageSwitcher />
              <Link href="/" className="flex items-center gap-2 text-secondary hover:text-primary transition-colors">
                <ArrowLeft className={`h-4 w-4 ${language === "ar" ? "rotate-180" : ""}`} />
                <span>{t("Back to Home")}</span>
              </Link>
            </div>
          </div>
        </div>
      </header>

      <div className="flex-1 flex items-center justify-center p-4">
        <Card className="w-full max-w-md border-0 shadow-lg">
          <CardHeader className="space-y-1">
            <CardTitle className="text-2xl font-bold text-center text-secondary">
              {isPharmacy ? t("Create a pharmacy account") : t("Create an account")}
            </CardTitle>
            <CardDescription className="text-center">
              {isPharmacy
                ? t("First, create your account. Then you can add your pharmacy details.")
                : t("Enter your details below to create your account.")}
            </CardDescription>
          </CardHeader>

          <form onSubmit={handleSubmit}>
            <CardContent className="space-y-4">
              {formError && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{t(formError)}</p>}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="firstName">{t("First name")}</Label>
                  <Input
                    id="firstName"
                    name="firstName"
                    required
                    value={formData.firstName}
                    onChange={handleChange}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="lastName">{t("Last name")}</Label>
                  <Input
                    id="lastName"
                    name="lastName"
                    required
                    value={formData.lastName}
                    onChange={handleChange}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="email">{t("Email")}</Label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  required
                  value={formData.email}
                  onChange={handleChange}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">{t("Password")}</Label>
                <div className="relative">
                  <Input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    required
                    value={formData.password}
                    onChange={handleChange}
                    className="pe-10"
                  />

                  <button
                    type="button"
                    aria-label={showPassword ? t("Hide password") : t("Show password")}
                    className="absolute end-3 top-1/2 transform -translate-y-1/2 text-gray-500"
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="confirmPassword">{t("Confirm password")}</Label>
                <Input
                  id="confirmPassword"
                  name="confirmPassword"
                  type="password"
                  required
                  value={formData.confirmPassword}
                  onChange={handleChange}
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <input type="checkbox" id="terms" className="h-4 w-4" required />
                  <label htmlFor="terms" className="text-sm text-gray-600">
                    {t("I agree to the")}{" "}
                    <Link href="/terms" className="text-primary hover:underline">
                      {t("Terms and Conditions")}
                    </Link>{" "}
                    {t("and")}{" "}
                    <Link href="/privacy" className="text-primary hover:underline">
                      {t("Privacy Policy")}
                    </Link>
                  </label>
                </div>
              </div>
            </CardContent>

            <CardFooter className="flex flex-col space-y-4">
              <Button type="submit" className="w-full" disabled={isLoading}>
                {isLoading ? t("Creating account...") : isPharmacy ? t("Create a pharmacy account") : t("Create account")}
              </Button>

              <Button asChild variant="outline" className="w-full">
                <Link href={isPharmacy ? "/signup" : "/signup?role=pharmacy"}>
                  <Store className="me-2 h-4 w-4" />
                  {isPharmacy ? t("Sign up as a patient instead") : t("Sign up as a pharmacy")}
                </Link>
              </Button>

              <div className="text-center text-sm">
                <span className="text-gray-600">{t("Already have an account?")}</span>{" "}
                <Link href={loginHref} className="text-primary hover:underline">
                  {t("Sign in")}
                </Link>
              </div>
            </CardFooter>
          </form>
        </Card>
      </div>
    </div>
  )
}

