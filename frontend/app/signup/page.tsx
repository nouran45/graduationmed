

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
      setFormError("كلمتا المرور غير متطابقتين. يُرجى إدخال كلمة المرور نفسها في كلا الحقلين.")
      toast({
        title: "كلمتا المرور غير متطابقتين",
        description: "يُرجى التأكد من تطابق كلمتي المرور.",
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
        setFormError(typeof data.detail === "string" ? data.detail : "تعذر إنشاء حسابك. يُرجى التحقق من البيانات والمحاولة مرة أخرى.")
      }

      toast({
        title: response.ok ? "تم إنشاء الحساب بنجاح" : "فشل إنشاء الحساب",
        description:
          data.message ||
          (Array.isArray(data.detail)
            ? data.detail.map((e: any) => e?.msg ?? "بيانات غير صالحة").join("\n")
            : data.detail) ||
          "استجابة غير معروفة",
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
      setFormError("تعذر الاتصال بالخادم. يُرجى التأكد من تشغيل الخادم الخلفي والمحاولة مرة أخرى.")
      toast({
        title: "خطأ أثناء إنشاء الحساب",
        description: error.message || "حدث خطأ غير متوقع",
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
            <Link href="/" className="flex items-center gap-2 text-secondary hover:text-primary transition-colors">
              <ArrowLeft className="h-4 w-4" />
              <span>العودة إلى الرئيسية</span>
            </Link>
          </div>
        </div>
      </header>

      <div className="flex-1 flex items-center justify-center p-4">
        <Card className="w-full max-w-md border-0 shadow-lg">
          <CardHeader className="space-y-1">
            <CardTitle className="text-2xl font-bold text-center text-secondary">
              {isPharmacy ? "إنشاء حساب صيدلية" : "إنشاء حساب جديد"}
            </CardTitle>
            <CardDescription className="text-center">
              {isPharmacy
                ? "الخطوة الأولى: أنشئ حسابك. بعد ذلك، ستتمكن من إضافة بيانات الصيدلية."
                : "أدخل بياناتك أدناه لإنشاء حسابك"}
            </CardDescription>
          </CardHeader>

          <form onSubmit={handleSubmit}>
            <CardContent className="space-y-4">
              {formError && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{formError}</p>}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="firstName">الاسم الأول</Label>
                  <Input
                    id="firstName"
                    name="firstName"
                    required
                    value={formData.firstName}
                    onChange={handleChange}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="lastName">اسم العائلة</Label>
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
                <Label htmlFor="email">البريد الإلكتروني</Label>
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
                <Label htmlFor="password">كلمة المرور</Label>
                <div className="relative">
                  <Input
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    required
                    value={formData.password}
                    onChange={handleChange}
                    className="pr-10"
                  />

                  <button
                    type="button"
                    aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                    className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-500"
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="confirmPassword">تأكيد كلمة المرور</Label>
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
                <div className="flex items-center space-x-2">
                  <input type="checkbox" id="terms" className="h-4 w-4" required />
                  <label htmlFor="terms" className="text-sm text-gray-600">
                    أوافق على{" "}
                    <Link href="/terms" className="text-primary hover:underline">
                      الشروط والأحكام
                    </Link>{" "}
                    و{" "}
                    <Link href="/privacy" className="text-primary hover:underline">
                      سياسة الخصوصية
                    </Link>
                  </label>
                </div>
              </div>
            </CardContent>

            <CardFooter className="flex flex-col space-y-4">
              <Button type="submit" className="w-full" disabled={isLoading}>
                {isLoading ? "جارٍ إنشاء الحساب..." : isPharmacy ? "إنشاء حساب صيدلية" : "إنشاء الحساب"}
              </Button>

              <Button asChild variant="outline" className="w-full">
                <Link href={isPharmacy ? "/signup" : "/signup?role=pharmacy"}>
                  <Store className="mr-2 h-4 w-4" />
                  {isPharmacy ? "التسجيل كمريض بدلًا من ذلك" : "التسجيل كصيدلية"}
                </Link>
              </Button>

              <div className="text-center text-sm">
                <span className="text-gray-600">لديك حساب بالفعل؟</span>{" "}
                <Link href={loginHref} className="text-primary hover:underline">
                  تسجيل الدخول
                </Link>
              </div>
            </CardFooter>
          </form>
        </Card>
      </div>
    </div>
  )
}

