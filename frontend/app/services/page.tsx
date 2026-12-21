
"use client"

import { useState } from "react"
import Link from "next/link"
import {
  Activity,
  ArrowRight,
  Brain,
  CheckCircle,
  ChevronDown,
  ClipboardList,
  Droplets,
  FileHeart,
  HeartPulse,
  Image as ImageIcon,
  Menu,
  Pill,
  ScanLine,
  ShieldCheck,
  ShoppingBag,
  Stethoscope,
  UserRound,
  X,
  MessageCircle,
  BookOpen,
  PackageCheck,
  LockKeyhole,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Logo } from "@/components/logo"

const healthAssessments = [
  {
    number: "01",
    name: "تقييم مخاطر أمراض القلب",
    description:
      "بيحلّل المؤشرات الصحية ذات الصلة علشان يقدّر احتمالية مخاطر أمراض القلب، وبيعرضلك نتيجة واضحة وسهلة الفهم.",
    href: "/heart-assessment",
    icon: HeartPulse,
    accent: "صحة القلب والأوعية الدموية",
  },
  {
    number: "02",
    name: "تقييم مخاطر الإصابة بالسكري",
    description:
      "بيعتمد على معلوماتك الصحية ونمط حياتك لاستكشاف الأنماط المرتبطة بمخاطر السكري من النوع التاني، وبيقدّم تقديرًا توضيحيًا لمستوى الخطورة.",
    href: "/diabetes-prediction",
    icon: Activity,
    accent: "صحة التمثيل الغذائي",
  },
  {
    number: "03",
    name: "تقييم صحة الكلى",
    description:
      "بيحلّل المؤشرات الطبية ذات الصلة علشان يستكشف أنماط ممكن تكون مرتبطة بمخاطر صحة الكلى، وبيوضّح النتيجة بطريقة سهلة.",
    href: "/kidney-prediction",
    icon: Droplets,
    accent: "صحة الكلى",
  },
  {
    number: "04",
    name: "تحليل صور الجلد",
    description:
      "بيحلّل صور الجلد اللي بترفعها لاستكشاف أنماط بصرية ممكن تكون مرتبطة بحالات جلدية، وبيقدّم معلومات تساعدك تفهم نتيجة الفحص.",
    href: "/skin-checker",
    icon: ScanLine,
    accent: "فحص الصور الطبية",
  },
  {
    number: "05",
    name: "فحص الأشعة للكشف عن الكسور",
    description:
      "بيفحص صور الأشعة اللي بترفعها بحثًا عن علامات ممكن تشير لوجود كسر، وبيقدّم نتيجة مبدئية تساعدك في فهم الصورة.",
    href: "/x-ray",
    icon: ImageIcon,
    accent: "فحص صور الأشعة",
  },
]

const faqs = [
  {
    question: "إيه الخدمات اللي بتقدمها MediCheck؟",
    answer:
      "بتجمع MediCheck بين التقييمات الصحية بمساعدة الذكاء الاصطناعي، ولوحة تحكم شخصية للمريض، وأدوات للمعلومات الصحية، وتجربة طلب من الصيدلية أونلاين، وكل ده في منصة واحدة.",
  },
  {
    question: "هل نتائج التقييمات الصحية بتُعتبر تشخيصًا؟",
    answer:
      "لأ. التقييمات بتقدّم نتائج ومعلومات مبدئية اعتمادًا على البيانات اللي بتدخلها، لكنها مش بتأكد وجود مرض، ومش بديل عن الطبيب، ومش بتحدد العلاج. ناقش أي مخاوف صحية أو نتائج مع متخصص رعاية صحية مؤهل.",
  },
  {
    question: "إيه اللي هلاقيه في لوحة تحكم المريض؟",
    answer:
      "لوحة المريض بتساعدك ترتّب المعلومات الصحية المتاحة ليك، وسجل التقييمات، والسجلات الطبية، والمعلومات المتعلقة بالروشتات المرتبطة بحسابك. المحتوى اللي هيظهر بيعتمد على السجلات والخصائص المتاحة لحسابك.",
  },
  {
    question: "إزاي أطلب من الصيدلية؟",
    answer:
      "تقدر تتصفح منتجات الصيدلية، وتشوف تفاصيل المنتجات والعروض المتاحة، وتضيف اللي محتاجه للسلة، وتعدّل الكميات، وبعدها تكمل خطوات إتمام الطلب.",
  },
  {
    question: "هل أقدر أستخدم MediCheck من الموبايل؟",
    answer:
      "أيوه. المنصة متصممة علشان تشتغل بشكل مناسب على الموبايل والتابلت والكمبيوتر. وبعض الأدوات ممكن يكون ليها متطلبات خاصة لإدخال البيانات.",
  },
]

function SectionHeading({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string
  title: string
  description: string
}) {
  return (
    <div className="mx-auto mb-10 max-w-3xl px-2 text-center md:mb-12">
      <p className="mb-3 text-sm font-bold uppercase tracking-[0.18em] text-primary">
        {eyebrow}
      </p>
      <h2 className="text-2xl font-bold leading-tight tracking-tight text-secondary sm:text-3xl lg:text-4xl">
        {title}
      </h2>
      <p className="mx-auto mt-4 max-w-2xl leading-8 text-gray-600">
        {description}
      </p>
    </div>
  )
}

export default function الخدماتPage() {
  const [openFaq, setOpenFaq] = useState<number | null>(0)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  return (
    <div
      dir="rtl"
      lang="ar"
      className="flex min-h-screen flex-col bg-white font-sans text-base leading-relaxed text-secondary antialiased"
    >
      {/* Site navigation */}
      <header className="sticky top-0 z-50 border-b border-gray-200 bg-white">
        <div className="bg-primary py-2">
          <div className="container flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm text-white">
              <ShieldCheck className="h-4 w-4" />
              <span>مساعدك الصحي الرقمي</span>
            </div>

            <div className="hidden items-center gap-5 sm:flex">
              <Link href="/login" className="text-sm text-white hover:underline">
                بوابة المريض
              </Link>
              <Link href="/about" className="text-sm text-white hover:underline">
                عن MediCheck
              </Link>
              <Link href="/contact" className="text-sm text-white hover:underline">
                تواصل معانا
              </Link>
            </div>
          </div>
        </div>

        <div className="container py-4">
          <div className="flex items-center justify-between gap-4">
            <Link href="/" aria-label="MediCheck home">
              <Logo />
            </Link>

            <nav className="hidden items-center gap-6 lg:flex">
              <Link className="font-medium text-secondary transition-colors hover:text-primary" href="/">
                الرئيسية
              </Link>
              <Link className="font-medium text-secondary transition-colors hover:text-primary" href="/health-assessments">
                التقييمات الصحية
              </Link>
              <Link className="font-medium text-secondary transition-colors hover:text-primary" href="/pharmacy">
                الصيدلية
              </Link>
              <Link className="font-medium text-primary" href="/services">
                الخدمات
              </Link>
              <Link className="font-medium text-secondary transition-colors hover:text-primary" href="/about">
                عن MediCheck
              </Link>
            </nav>

            <div className="hidden items-center gap-3 md:flex">
              <Link href="/login">
                <Button
                  variant="outline"
                  size="sm"
                  className="border-primary text-primary hover:bg-primary hover:text-white"
                >
                  تسجيل الدخول
                </Button>
              </Link>
              <Link href="/health-assessments">
                <Button size="sm" className="bg-primary text-white hover:bg-primary/90">
                  استكشف التقييمات
                  <ArrowRight className="mr-2 h-4 w-4" />
                </Button>
              </Link>
            </div>

            <button
              type="button"
              aria-label={mobileMenuOpen ? "إغلاق قائمة التنقل" : "فتح قائمة التنقل"}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((open) => !open)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-gray-200 text-secondary lg:hidden"
            >
              {mobileMenuOpen ? (
                <X className="h-5 w-5" />
              ) : (
                <Menu className="h-5 w-5" />
              )}
            </button>
          </div>

          {mobileMenuOpen && (
            <nav className="grid gap-1 border-t border-gray-100 pt-3 lg:hidden">
              {[
                ["الرئيسية", "/"],
                ["التقييمات الصحية", "/health-assessments"],
                ["الصيدلية", "/pharmacy"],
                ["الخدمات", "/services"],
                ["عن MediCheck", "/about"],
                ["بوابة المريض", "/login"],
              ].map(([label, href]) => (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg px-3 py-2.5 text-sm font-medium text-secondary hover:bg-muted hover:text-primary"
                >
                  {label}
                </Link>
              ))}
            </nav>
          )}
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden bg-secondary py-16 text-white md:py-24">
          <div className="container relative z-10">
            <div className="mx-auto max-w-4xl text-center">
              <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-sm font-medium text-white">
                <HeartPulse className="h-4 w-4 text-primary" />
                رعايتك الصحية الرقمية في مكان واحد
              </div>

              <h1 className="text-3xl font-black leading-tight tracking-tight sm:text-4xl lg:text-5xl">
                صحتك تستحق رعاية أذكى وأسهل.
              </h1>

              <p className="mx-auto mt-6 max-w-2xl text-base leading-8 text-gray-300 sm:text-lg">
                مع MediCheck، تقدر تستكشف تقييمات صحية بمساعدة الذكاء الاصطناعي،
                وتتابع معلوماتك الطبية من خلال حسابك الشخصي، وتستفيد من خدمات
                الصيدلية والأدوات الصحية الرقمية في مكان واحد.
              </p>

              <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row">
                <Link href="/health-assessments">
                  <Button size="lg" className="w-full bg-primary text-white hover:bg-primary/90 sm:w-auto">
                    استكشف التقييمات الصحية
                    <ArrowRight className="mr-2 h-5 w-5" />
                  </Button>
                </Link>

                <Link href="/login">
                  <Button
                    size="lg"
                    variant="outline"
                    className="w-full border-white/40 bg-transparent text-white hover:bg-white hover:text-secondary sm:w-auto"
                  >
                    افتح حساب المريض
                    <UserRound className="mr-2 h-5 w-5" />
                  </Button>
                </Link>
              </div>

              <p className="mt-6 text-sm text-gray-400">
                معلومات صحية وأدوات رقمية تساعدك تكون أكثر وعيًا بصحتك.
              </p>
            </div>
          </div>

          <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-primary/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-32 -right-20 h-80 w-80 rounded-full bg-primary/10 blur-3xl" />
        </section>

        {/* Platform overview */}
        <section className="border-b border-gray-100 bg-white py-10">
          <div className="container grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: HeartPulse,
                value: "5",
                title: "تقييمات صحية",
                text: "للتعرّف على مؤشرات صحية مختلفة",
              },
              {
                icon: UserRound,
                value: "1",
                title: "لوحة تحكم المريض",
                text: "مساحة واحدة لمعلوماتك الصحية",
              },
              {
                icon: Pill,
                value: "أونلاين",
                title: "الصيدلية",
                text: "تصفّح المنتجات وإدارة طلباتك",
              },
              {
                icon: MessageCircle,
                value: "متاحة",
                title: "أدوات صحية",
                text: "معلومات وإرشادات تفاعلية",
              },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-2xl border border-gray-100 bg-white p-5 transition hover:-translate-y-1 hover:shadow-lg"
              >
                <div className="flex items-center justify-between">
                  <div className="rounded-xl bg-primary/10 p-3 text-primary">
                    <item.icon className="h-5 w-5" />
                  </div>
                  <span className="text-2xl font-black text-primary">
                    {item.value}
                  </span>
                </div>
                <h3 className="mt-4 font-bold text-secondary">{item.title}</h3>
                <p className="mt-1 text-sm leading-6 text-gray-500">{item.text}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Health assessments */}
        <section className="bg-white py-14 md:py-20">
          <div className="container">
            <SectionHeading
              eyebrow="التقييمات الصحية"
              title="خليك أقرب لفهم مؤشرات صحتك."
              description="اختار التقييم المناسب ليك من مجموعة أدوات بتساعدك تستكشف مؤشرات مرتبطة بصحة القلب والسكري والكلى والجلد، وكمان تحليل صور الأشعة."
            />

            <div className="grid gap-5 md:grid-cols-2 lg:gap-6 xl:grid-cols-3">
              {healthAssessments.map((assessment) => {
                const Icon = assessment.icon

                return (
                  <article
                    key={assessment.number}
                    className="group flex h-full flex-col rounded-2xl border border-gray-200 bg-white p-5 shadow-sm transition duration-300 hover:-translate-y-1 hover:border-primary/40 hover:shadow-xl hover:shadow-secondary/5 sm:p-6"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="rounded-2xl bg-primary/10 p-3.5 text-primary transition group-hover:bg-primary group-hover:text-white">
                        <Icon className="h-6 w-6" />
                      </div>
                      <span className="text-3xl font-black text-gray-100">
                        {assessment.number}
                      </span>
                    </div>

                    <p className="mt-6 text-xs font-bold uppercase tracking-wider text-primary">
                      {assessment.accent}
                    </p>
                    <h3 className="mt-3 text-lg font-bold leading-snug text-secondary sm:text-xl">
                      {assessment.name}
                    </h3>
                    <p className="mt-4 flex-1 leading-7 text-gray-600">
                      {assessment.description}
                    </p>

                    <Link
                      href={assessment.href}
                      className="mt-7 inline-flex min-h-11 items-center font-semibold text-base text-primary transition group-hover:gap-3"
                    >
                      ابدأ التقييم
                      <ArrowRight className="mr-2 h-4 w-4" />
                    </Link>
                  </article>
                )
              })}
            </div>

            <div className="mt-9 text-center">
              <Link href="/health-assessments">
                <Button
                  variant="outline"
                  className="border-primary text-primary hover:bg-primary hover:text-white"
                >
                  عرض كل التقييمات الصحية
                  <ArrowRight className="mr-2 h-4 w-4" />
                </Button>
              </Link>
            </div>

            <p className="mt-8 text-center text-sm leading-8 text-gray-500">
              نتائج التقييمات بتقدّم معلومات مبدئية للفحص والاسترشاد بناءً على
              البيانات اللي بتدخلها، لكنها مش تشخيصًا طبيًا أو بديلًا عن استشارة الطبيب.
            </p>
          </div>
        </section>

        {/* Patient dashboard */}
        <section className="bg-muted py-14 md:py-20">
          <div className="container grid items-center gap-9 lg:grid-cols-2 lg:gap-12">
            <div>
              <p className="mb-3 text-sm font-bold uppercase tracking-[0.18em] text-primary">
                لوحة التحكم الصحية الشخصية
              </p>

              <h2 className="text-2xl font-bold leading-tight tracking-tight text-secondary sm:text-3xl lg:text-4xl">
                كل معلوماتك الطبية مترتبة في مساحة شخصية واحدة.
              </h2>

              <p className="mt-5 leading-8 text-gray-600">
                لوحة تحكم المريض بتجمع المعلومات الصحية المرتبطة بحسابك في مكان
                واحد. تقدر تراجع بياناتك الطبية المتاحة، وترجع لنتائج التقييمات
                السابقة، وتوصل بسهولة للمعلومات والسجلات المتعلقة بالروشتات.
              </p>

              <div className="mt-7 space-y-4">
                {[
                  {
                    icon: ClipboardList,
                    title: "سجل التقييمات",
                    text: "راجع التقييمات اللي أجريتها والنتائج اللي اتحفظت قبل كده.",
                  },
                  {
                    icon: FileHeart,
                    title: "السجلات الطبية",
                    text: "احتفظ بمعلوماتك الصحية ومستنداتك الطبية المرتبطة بحسابك.",
                  },
                  {
                    icon: Pill,
                    title: "الروشتات الطبية",
                    text: "وصّل للمعلومات المتعلقة بالروشتات والمتاحة في حسابك.",
                  },
                  {
                    icon: Activity,
                    title: "ملفك الصحي الشخصي",
                    text: "اجمع بياناتك الصحية المهمة في مكان واحد مع استخدامك لـ MediCheck.",
                  },
                ].map((item) => (
                  <div key={item.title} className="flex gap-3">
                    <div className="mt-0.5 rounded-xl bg-primary/10 p-2 text-primary">
                      <item.icon className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="font-bold text-secondary">{item.title}</h3>
                      <p className="mt-1 text-base leading-8 text-gray-600">
                        {item.text}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              <Link href="/login" className="mt-8 inline-flex">
                <Button className="bg-primary text-white hover:bg-primary/90">
                  الدخول إلى حساب المريض
                  <ArrowRight className="mr-2 h-4 w-4" />
                </Button>
              </Link>
            </div>

            <div className="rounded-3xl border border-gray-200 bg-white p-5 shadow-xl sm:p-7">
              <div className="flex items-center justify-between border-b border-gray-100 pb-5">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-gray-400">
                    معاينة بوابة المريض
                  </p>
                  <h3 className="mt-1 text-xl font-bold text-secondary">
                    مساحتك الصحية
                  </h3>
                </div>
                <div className="rounded-2xl bg-primary/10 p-3 text-primary">
                  <UserRound className="h-6 w-6" />
                </div>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-3">
                {[
                  {
                    icon: ClipboardList,
                    title: "التقييمات",
                    subtitle: "سجل الفحوصات",
                  },
                  {
                    icon: FileHeart,
                    title: "السجلات الطبية",
                    subtitle: "المستندات الصحية",
                  },
                  {
                    icon: Pill,
                    title: "الروشتات الطبية",
                    subtitle: "تفاصيل الروشتات",
                  },
                  {
                    icon: Activity,
                    title: "الملف الصحي",
                    subtitle: "بياناتك الصحية",
                  },
                ].map((item) => (
                  <div key={item.title} className="rounded-2xl bg-gray-50 p-4">
                    <item.icon className="h-5 w-5 text-primary" />
                    <p className="mt-3 font-bold text-secondary">{item.title}</p>
                    <p className="mt-1 text-sm text-gray-500">{item.subtitle}</p>
                  </div>
                ))}
              </div>

              <div className="mt-4 rounded-2xl border border-primary/15 bg-primary/5 p-4">
                <div className="flex items-start gap-3">
                  <LockKeyhole className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                  <div>
                    <p className="text-sm font-bold text-secondary">
                      الدخول إلى حسابك الشخصي
                    </p>
                    <p className="mt-1 text-base leading-8 text-gray-600">
                      سجّل دخولك علشان تشوف المعلومات والسجلات المتاحة لحسابك،
                      واحرص على الحفاظ على سرية بيانات تسجيل الدخول.
                    </p>
                  </div>
                </div>
              </div>

              <p className="mt-4 text-center text-sm text-gray-400">
                عرض توضيحي لشكل لوحة التحكم
              </p>
            </div>
          </div>
        </section>

        {/* Online pharmacy */}
        <section className="bg-white py-14 md:py-20">
          <div className="container">
            <SectionHeading
              eyebrow="صيدلية MediCheck أونلاين"
              title="من تصفّح المنتجات لحد إتمام الطلب... بخطوات أوضح."
              description="اكتشف منتجات الصيدلية، وقارن بين العروض المتاحة، ونظّم اختياراتك من خلال سلة مشتريات وخطوات واضحة لإتمام الطلب."
            />

            <div className="grid items-stretch gap-8 lg:grid-cols-[1.05fr_0.95fr]">
              <div className="rounded-3xl bg-secondary p-6 text-white shadow-xl sm:p-8">
                <div className="flex items-center justify-between border-b border-white/15 pb-5">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-gray-400">
                      خطوات الطلب من الصيدلية
                    </p>
                    <h3 className="mt-1 text-2xl font-bold">
                      من قائمة المنتجات لإتمام الطلب
                    </h3>
                  </div>
                  <div className="rounded-2xl bg-primary p-3">
                    <ShoppingBag className="h-6 w-6" />
                  </div>
                </div>

                <div className="mt-6 space-y-4">
                  {[
                    {
                      number: "01",
                      title: "تصفّح منتجات الصيدلية",
                      text: "اتفرّج على المنتجات المتاحة واقرأ تفاصيلها.",
                    },
                    {
                      number: "02",
                      title: "راجع عروض الصيدلية",
                      text: "شوف العروض المتاحة واختار المنتجات المناسبة لاحتياجاتك.",
                    },
                    {
                      number: "03",
                      title: "جهّز سلة مشترياتك",
                      text: "ضيف المنتجات، وعدّل الكميات، وراجع اختياراتك.",
                    },
                    {
                      number: "04",
                      title: "كمّل إتمام الطلب",
                      text: "اتأكد من تفاصيل السلة وكمل خطوات الطلب.",
                    },
                  ].map((step) => (
                    <div
                      key={step.number}
                      className="flex gap-4 rounded-2xl border border-white/10 bg-white/[0.06] p-4"
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-sm font-bold">
                        {step.number}
                      </span>
                      <div>
                        <p className="font-bold">{step.title}</p>
                        <p className="mt-1 text-base leading-7 text-gray-300">
                          {step.text}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-col justify-center rounded-3xl border border-gray-200 p-6 sm:p-8">
                <div className="mb-5 inline-flex w-fit rounded-2xl bg-primary/10 p-3 text-primary">
                  <PackageCheck className="h-7 w-7" />
                </div>

                <h3 className="text-xl font-bold leading-snug text-secondary sm:text-2xl">
                  تجربة تسوّق سهلة ومتصلة برحلتك الصحية.
                </h3>

                <p className="mt-4 leading-8 text-gray-600">
                  قسم الصيدلية بيوفّرلك مساحة مخصصة لاكتشاف المنتجات وإدارة
                  الطلبات. وسلة المشتريات بتجمع المنتجات والكميات اللي اخترتها
                  علشان تراجعها قبل ما تكمل إتمام الطلب.
                </p>

                <div className="mt-7 space-y-3">
                  {[
                    "تصفّح منظم للمنتجات",
                    "تفاصيل الصيدليات وعروض المنتجات",
                    "سلة مشتريات مع إمكانية تعديل الكميات",
                    "خطوات إتمام الطلب",
                  ].map((feature) => (
                    <div
                      key={feature}
                      className="flex items-center gap-3 text-sm font-medium text-gray-700"
                    >
                      <CheckCircle className="h-5 w-5 shrink-0 text-primary" />
                      {feature}
                    </div>
                  ))}
                </div>

                <Link href="/pharmacy" className="mt-8 inline-flex">
                  <Button className="bg-primary text-white hover:bg-primary/90">
                    زيارة الصيدلية أونلاين
                    <ArrowRight className="mr-2 h-4 w-4" />
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Additional digital services */}
        <section className="bg-muted py-14 md:py-20">
          <div className="container">
            <SectionHeading
              eyebrow="خدمات صحية إضافية"
              title="معلومات وأدوات تساعدك في رحلتك الصحية."
              description="بجانب التقييمات الصحية، بتجمع MediCheck أدوات تساعدك تستكشف المعلومات الصحية، وتفهم الأعراض، وتوصل لمحتوى توعوي موثوق."
            />

            <div className="grid gap-5 md:grid-cols-3 lg:gap-6">
              {[
                {
                  icon: MessageCircle,
                  title: "المحادثة الصحية",
                  text: "اسأل عن الموضوعات الصحية واستكشف معلومات عامة من خلال محادثة تفاعلية.",
                  href: "/health-chat",
                  link: "ابدأ محادثة",
                },
                {
                  icon: Stethoscope,
                  title: "فاحص الأعراض",
                  text: "اوصف الأعراض اللي عندك واستكشف معلومات عامة وتفسيرات محتملة تساعدك تفكر في الخطوة التالية.",
                  href: "/symptom-checker",
                  link: "افحص الأعراض",
                },
                {
                  icon: BookOpen,
                  title: "المكتبة الصحية",
                  text: "استكشف محتوى التوعية الصحية واتعرّف أكتر على الحالات الطبية والصحة العامة وطرق الوقاية.",
                  href: "/health-library",
                  link: "استكشف المكتبة",
                },
              ].map((service) => (
                <article
                  key={service.title}
                  className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-lg sm:p-6"
                >
                  <div className="w-fit rounded-2xl bg-primary/10 p-3.5 text-primary">
                    <service.icon className="h-6 w-6" />
                  </div>

                  <h3 className="mt-5 text-xl font-bold text-secondary">
                    {service.title}
                  </h3>

                  <p className="mt-3 min-h-[84px] leading-7 text-gray-600">
                    {service.text}
                  </p>

                  <Link
                    href={service.href}
                    className="mt-6 inline-flex min-h-11 items-center font-semibold text-base text-primary"
                  >
                    {service.link}
                    <ArrowRight className="mr-2 h-4 w-4" />
                  </Link>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* How it works */}
        <section className="bg-white py-14 md:py-20">
          <div className="container">
            <SectionHeading
              eyebrow="رحلتك مع MediCheck"
              title="ابدأ بخطوات بسيطة."
              description="استخدم خدمات المنصة بالطريقة اللي تناسب احتياجاتك، وانتقل بسهولة بين التقييمات الصحية وحسابك الشخصي وخدمات الصيدلية."
            />

            <div className="grid gap-5 md:grid-cols-3 lg:gap-6">
              {[
                {
                  number: "01",
                  icon: Brain,
                  title: "استكشف الأدوات الصحية",
                  text: "اختار التقييم أو الخدمة الصحية المناسبة، واتبع التعليمات لإدخال البيانات المطلوبة.",
                },
                {
                  number: "02",
                  icon: UserRound,
                  title: "راجع مساحتك الصحية",
                  text: "سجّل دخولك علشان توصل للمعلومات الصحية والتقييمات والسجلات المتاحة لحسابك.",
                },
                {
                  number: "03",
                  icon: ShoppingBag,
                  title: "استخدم خدمات الصيدلية",
                  text: "تصفّح المنتجات، ونظّم سلة مشترياتك، وكمل خطوات إتمام الطلب من الصيدلية.",
                },
              ].map((step) => (
                <div
                  key={step.number}
                  className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-lg sm:p-7"
                >
                  <div className="flex items-center justify-between">
                    <div className="rounded-2xl bg-primary/10 p-3 text-primary">
                      <step.icon className="h-6 w-6" />
                    </div>
                    <span className="text-3xl font-black text-gray-100">
                      {step.number}
                    </span>
                  </div>

                  <h3 className="mt-5 text-lg font-bold leading-snug text-secondary sm:text-xl">
                    {step.title}
                  </h3>
                  <p className="mt-3 leading-7 text-gray-600">{step.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Trust, disclaimer and FAQs */}
        <section className="bg-muted py-14 md:py-20">
          <div className="container grid gap-9 lg:grid-cols-[0.8fr_1.2fr] lg:gap-12">
            <div>
              <p className="mb-3 text-sm font-bold uppercase tracking-[0.18em] text-primary">
                الثقة والشفافية
              </p>

              <h2 className="text-2xl font-bold leading-tight tracking-tight text-secondary sm:text-3xl lg:text-4xl">
                تكنولوجيا تساعدك تفهم... مش بديل عن طبيبك.
              </h2>

              <p className="mt-5 leading-8 text-gray-600">
                اتصممت MediCheck علشان تسهّل عليك الوصول للمعلومات والخدمات
                الصحية الرقمية. نتائج التقييمات ممكن تساعدك تكون على دراية
                أكتر، لكن التشخيص وقرارات العلاج لازم تكون بمشاركة متخصصين
                مؤهلين في الرعاية الصحية.
              </p>

              <div className="mt-7 rounded-2xl border border-primary/20 bg-white p-5">
                <div className="flex gap-3">
                  <ShieldCheck className="mt-0.5 h-6 w-6 shrink-0 text-primary" />
                  <div>
                    <h3 className="font-bold text-secondary">تنويه طبي مهم</h3>
                    <p className="mt-2 text-base leading-8 text-gray-600">
                      MediCheck مش بتقدم خدمات طوارئ، ومش بديل عن الاستشارة
                      الطبية المتخصصة أو التشخيص أو العلاج. ما تأجلش طلب الرعاية
                      الطبية اعتمادًا على نتيجة صادرة عن الذكاء الاصطناعي. لو
                      عندك أعراض شديدة أو طارئة، اطلب الرعاية الطبية فورًا.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <h2 className="mb-5 text-2xl font-bold text-secondary">
                الأسئلة الشائعة
              </h2>

              <div className="space-y-3">
                {faqs.map((faq, index) => (
                  <div
                    key={faq.question}
                    className="overflow-hidden rounded-2xl border border-gray-200 bg-white"
                  >
                    <button
                      type="button"
                      aria-expanded={openFaq === index}
                      onClick={() =>
                        setOpenFaq((current) =>
                          current === index ? null : index
                        )
                      }
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-right font-semibold text-secondary transition hover:bg-gray-50"
                    >
                      <span>{faq.question}</span>
                      <ChevronDown
                        className={`h-5 w-5 shrink-0 text-primary transition-transform ${openFaq === index ? "rotate-180" : ""
                          }`}
                      />
                    </button>

                    {openFaq === index && (
                      <div className="border-t border-gray-100 px-5 py-4 text-base leading-8 text-gray-600">
                        {faq.answer}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Closing CTA */}
        <section className="bg-secondary py-16 text-white md:py-20">
          <div className="container">
            <div className="mx-auto max-w-3xl text-center">
              <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/20 text-primary">
                <HeartPulse className="h-7 w-7" />
              </div>

              <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
                رحلتك الصحية بتبدأ من هنا.
              </h2>

              <p className="mx-auto mt-5 max-w-2xl leading-8 text-gray-300">
                استكشف التقييمات الصحية، ونظّم معلوماتك الطبية، واستفد من الأدوات
                الرقمية وخدمات الصيدلية من خلال MediCheck.
              </p>

              <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
                <Link href="/health-assessments">
                  <Button
                    size="lg"
                    className="w-full bg-primary text-white hover:bg-primary/90 sm:w-auto"
                  >
                    استكشف التقييمات الصحية
                    <ArrowRight className="mr-2 h-5 w-5" />
                  </Button>
                </Link>

                <Link href="/login">
                  <Button
                    size="lg"
                    variant="outline"
                    className="w-full border-white/40 bg-transparent text-white hover:bg-white hover:text-secondary sm:w-auto"
                  >
                    افتح بوابة المريض
                    <UserRound className="mr-2 h-5 w-5" />
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-secondary text-white">
        <div className="container py-10 md:py-12">
          <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-4">
              <Logo />

              <p className="max-w-xs text-base leading-8 text-gray-300">
                MediCheck بتجمع التقييمات الصحية ومعلوماتك الطبية الشخصية
                وخدمات الصيدلية والأدوات الرقمية في تجربة صحية واحدة.
              </p>

              <div className="flex flex-wrap gap-4 text-sm">
                <Link href="/about" className="text-gray-300 hover:text-primary">
                  عن MediCheck
                </Link>
                <Link href="/contact" className="text-gray-300 hover:text-primary">
                  تواصل معانا
                </Link>
              </div>
            </div>

            <div>
              <h3 className="mb-4 font-bold">التقييمات الصحية</h3>
              <ul className="space-y-3 text-base text-gray-300">
                <li>
                  <Link href="/heart-assessment" className="hover:text-primary">
                    مخاطر أمراض القلب
                  </Link>
                </li>
                <li>
                  <Link href="/diabetes-prediction" className="hover:text-primary">
                    مخاطر الإصابة بالسكري
                  </Link>
                </li>
                <li>
                  <Link href="/kidney-prediction" className="hover:text-primary">
                    صحة الكلى
                  </Link>
                </li>
                <li>
                  <Link href="/skin-checker" className="hover:text-primary">
                    تحليل صور الجلد
                  </Link>
                </li>
                <li>
                  <Link href="/x-ray" className="hover:text-primary">
                    فحص الأشعة للكشف عن الكسور
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="mb-4 font-bold">المنصة</h3>
              <ul className="space-y-3 text-base text-gray-300">
                <li>
                  <Link href="/health-assessments" className="hover:text-primary">
                    كل التقييمات الصحية
                  </Link>
                </li>
                <li>
                  <Link href="/login" className="hover:text-primary">
                    بوابة المريض
                  </Link>
                </li>
                <li>
                  <Link href="/pharmacy" className="hover:text-primary">
                    الصيدلية أونلاين
                  </Link>
                </li>
                <li>
                  <Link href="/health-chat" className="hover:text-primary">
                    المحادثة الصحية
                  </Link>
                </li>
                <li>
                  <Link href="/symptom-checker" className="hover:text-primary">
                    فاحص الأعراض
                  </Link>
                </li>
                <li>
                  <Link href="/health-library" className="hover:text-primary">
                    المكتبة الصحية
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="mb-4 font-bold">معلومات مهمة</h3>

              <p className="text-base leading-8 text-gray-300">
                المعلومات الناتجة عن التقييمات الصحية مش بديل عن الاستشارة
                الطبية المتخصصة أو التشخيص أو العلاج. استشر دائمًا متخصص رعاية
                صحية مؤهل بخصوص أي مخاوف طبية.
              </p>

              <ul className="mt-4 space-y-3 text-sm text-gray-300">
                <li>
                  <Link href="/terms" className="hover:text-primary">
                    شروط الاستخدام
                  </Link>
                </li>
                <li>
                  <Link href="/privacy" className="hover:text-primary">
                    سياسة الخصوصية
                  </Link>
                </li>
                <li>
                  <Link href="/disclaimer" className="hover:text-primary">
                    التنويه الطبي
                  </Link>
                </li>
                <li>
                  <Link href="/accessibility" className="hover:text-primary">
                    إمكانية الوصول
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-gray-700 pt-7 text-center md:flex-row md:text-right">
            <p className="text-sm text-gray-400">
              © 2026 MediCheck. جميع الحقوق محفوظة.
            </p>

            <p className="max-w-2xl text-sm leading-7 text-gray-400">
              MediCheck منصة للمعلومات والفحص الصحي. مش بتقدم خدمات طوارئ،
              ومش بديل عن التقييم الطبي بواسطة متخصص مرخّص.
            </p>
          </div>
        </div>
      </footer>
    </div>
  )
}
