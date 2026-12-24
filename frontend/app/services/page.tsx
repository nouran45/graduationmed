"use client"
import { useEffect, useState } from "react"
import { getToken } from "@/lib/auth-client"
import { AuthStateHandler } from "@/components/auth-state-handler"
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
import { useLanguage, LanguageSwitcher } from "@/lib/i18n"

const healthAssessments = [
  {
    number: "01",
    name: "Heart disease risk assessment",
    description:
      "Analyzes relevant health indicators to estimate heart disease risk and presents an easy-to-understand result.",
    href: "/heart-assessment",
    icon: HeartPulse,
    accent: "Cardiovascular health",
  },
  {
    number: "02",
    name: "Diabetes risk assessment",
    description:
      "Uses your health and lifestyle information to explore patterns associated with type 2 diabetes risk and provides an indicative risk estimate.",
    href: "/diabetes-prediction",
    icon: Activity,
    accent: "Metabolic health",
  },
  {
    number: "03",
    name: "Kidney health assessment",
    description:
      "Analyzes relevant medical indicators to explore patterns associated with kidney health risks and explains the result clearly.",
    href: "/kidney-prediction",
    icon: Droplets,
    accent: "Kidney health",
  },
  {
    number: "04",
    name: "Skin image analysis",
    description:
      "Analyzes uploaded skin images to explore visual patterns potentially associated with skin conditions and helps you understand the screening result.",
    href: "/skin-checker",
    icon: ScanLine,
    accent: "Medical image screening",
  },
  {
    number: "05",
    name: "X-ray fracture screening",
    description:
      "Screens uploaded X-rays for possible signs of fractures and provides a preliminary result to help you understand the image.",
    href: "/x-ray",
    icon: ImageIcon,
    accent: "X-ray image screening",
  },
]

const faqs = [
  {
    question: "What services does ShifAI offer?",
    answer:
      "ShifAI combines AI-assisted health assessments, a personal patient dashboard, health information tools and online pharmacy ordering in one platform.",
  },
  {
    question: "Are health assessment results a diagnosis?",
    answer:
      "No. Assessments provide preliminary results and information based on your inputs. They do not confirm disease, replace a doctor or determine treatment. Discuss health concerns or results with a qualified healthcare professional.",
  },
  {
    question: "What can I find in the patient dashboard?",
    answer:
      "The patient dashboard helps organize available health information, assessment history, medical records and prescription information associated with your account. Displayed content depends on the records and features available to your account.",
  },
  {
    question: "How do I order from the pharmacy?",
    answer:
      "Browse pharmacy products, view details and available offers, add items to your cart, adjust quantities and complete checkout.",
  },
  {
    question: "Can I use ShifAI on my phone?",
    answer:
      "Yes. The platform is designed for phones, tablets and computers. Some tools may have specific input requirements.",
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

export default function ServicesPage() {
  const { t, language } = useLanguage()
  const [openFaq, setOpenFaq] = useState<number | null>(0)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [isLoggedIn, setIsLoggedIn] = useState(false)

  useEffect(() => {
    const syncAuth = () => setIsLoggedIn(Boolean(getToken()))
    syncAuth()
    window.addEventListener("storage", syncAuth)
    window.addEventListener("focus", syncAuth)
    return () => {
      window.removeEventListener("storage", syncAuth)
      window.removeEventListener("focus", syncAuth)
    }
  }, [])

  const patientAccountHref = isLoggedIn ? "/dashboard" : "/login"


  return (
    <div
      dir={language === "ar" ? "rtl" : "ltr"}
      lang={language}
      className="flex min-h-screen flex-col bg-white font-sans text-base leading-relaxed text-secondary antialiased"
    >
      {/* Site navigation */}
      <header className="sticky top-0 z-50 border-b border-gray-200 bg-white">
        <div className="bg-primary py-2">
          <div className="container flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm text-white">
              <ShieldCheck className="h-4 w-4" />
              <span>{t("Your digital health assistant")}</span>
            </div>

            <div className="hidden items-center gap-5 sm:flex">
              <Link href={patientAccountHref} className="text-sm text-white hover:underline">
                {t("Patient portal")}
              </Link>
              <Link href="/about" className="text-sm text-white hover:underline">
                {t("About ShifAI")}
              </Link>
              <Link href="/contact" className="text-sm text-white hover:underline">
                {t("Contact us")}
              </Link>
            </div>
          </div>
        </div>

        <div className="container py-4">
          <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-4">
            <Link href="/" aria-label={t("ShifAI home")}>
              <Logo asLink={false} />
            </Link>
            <nav className="hidden items-center gap-6 lg:flex">
              <Link className="font-medium text-secondary transition-colors hover:text-primary" href="/">
                {t("Home")}
              </Link>
              <Link className="font-medium text-secondary transition-colors hover:text-primary" href="/health-assessments">
                {t("Health Assessments")}
              </Link>
              <Link className="font-medium text-secondary transition-colors hover:text-primary" href="/pharmacy">
                {t("Pharmacy")}
              </Link>
              <Link className="font-medium text-primary" href="/services">
                {t("Services")}
              </Link>
              <Link className="font-medium text-secondary transition-colors hover:text-primary" href="/about">
                {t("About ShifAI")}
              </Link>
            </nav>

            <div className="ms-auto flex shrink-0 items-center gap-2 sm:gap-3">
              <AuthStateHandler compact />
              <Button asChild size="sm" className="bg-primary text-white hover:bg-primary/90">
                    <Link href="/health-assessments" className="hidden xl:inline-flex">
                  {t("Explore assessments")}
                  <ArrowRight className="ms-2 h-4 w-4 rtl:rotate-180" />
                
                    </Link>
                  </Button>
            </div>

            <LanguageSwitcher />
            <button
              type="button"
              aria-label={t(mobileMenuOpen ? "Close navigation menu" : "Open navigation menu")}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((open) => !open)}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-gray-200 text-secondary lg:hidden"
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
                ["Home", "/"],
                ["Health Assessments", "/health-assessments"],
                ["Pharmacy", "/pharmacy"],
                ["Services", "/services"],
                ["About ShifAI", "/about"],
                ["Patient portal", patientAccountHref],
              ].map(([label, href]) => (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg px-3 py-2.5 text-sm font-medium text-secondary hover:bg-muted hover:text-primary"
                >
                  {t(label)}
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
                {t("Your digital healthcare in one place")}
              </div>

              <h1 className="text-3xl font-black leading-tight tracking-tight sm:text-4xl lg:text-5xl">
                {t("Your health deserves smarter, simpler care.")}
              </h1>

              <p className="mx-auto mt-6 max-w-2xl text-base leading-8 text-gray-300 sm:text-lg">
                {t("With ShifAI, explore AI-assisted health assessments, manage medical information through your personal account and access pharmacy services and digital health tools in one place.")}
              </p>

              <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row">
                <Button asChild size="lg" className="w-full bg-primary text-white hover:bg-primary/90 sm:w-auto">
                    <Link href="/health-assessments">
                    {t("Explore health assessments")}
                    <ArrowRight className="ms-2 h-5 w-5 rtl:rotate-180" />
                  
                    </Link>
                  </Button>

                <Button asChild
                    size="lg"
                    variant="outline"
                    className="w-full border-white/40 bg-transparent text-white hover:bg-white hover:text-secondary sm:w-auto"
                  >
                    <Link href={patientAccountHref}>
                    {t("Open patient account")}
                    <UserRound className="ms-2 h-5 w-5 rtl:rotate-180" />
                  
                    </Link>
                  </Button>
              </div>

              <p className="mt-6 text-sm text-gray-400">
                {t("Health information and digital tools to help you better understand your health.")}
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
                title: "Health assessments",
                text: "Explore different health indicators",
              },
              {
                icon: UserRound,
                value: "1",
                title: "Patient dashboard",
                text: "One place for your health information",
              },
              {
                icon: Pill,
                value: "Online",
                title: "Pharmacy",
                text: "Browse products and manage orders",
              },
              {
                icon: MessageCircle,
                value: "Available",
                title: "Health tools",
                text: "Interactive information and guidance",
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
                    {t(item.value)}
                  </span>
                </div>
                <h3 className="mt-4 font-bold text-secondary">{t(item.title)}</h3>
                <p className="mt-1 text-sm leading-6 text-gray-500">{t(item.text)}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Health assessments */}
        <section className="bg-white py-14 md:py-20">
          <div className="container">
            <SectionHeading
              eyebrow={t("Health Assessments")}
              title={t("Get closer to understanding your health indicators.")}
              description={t("Choose an assessment from tools that help explore heart, diabetes, kidney and skin health indicators, as well as X-ray images.")}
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
                      {t(assessment.accent)}
                    </p>
                    <h3 className="mt-3 text-lg font-bold leading-snug text-secondary sm:text-xl">
                      {t(assessment.name)}
                    </h3>
                    <p className="mt-4 flex-1 leading-7 text-gray-600">
                      {t(assessment.description)}
                    </p>

                    <Link
                      href={assessment.href}
                      className="mt-7 inline-flex min-h-11 items-center font-semibold text-base text-primary transition group-hover:gap-3"
                    >
                      {t("Start assessment")}
                      <ArrowRight className="ms-2 h-4 w-4 rtl:rotate-180" />
                    </Link>
                  </article>
                )
              })}
            </div>

            <div className="mt-9 text-center">
              <Button asChild
                  variant="outline"
                  className="border-primary text-primary hover:bg-primary hover:text-white"
                >
                    <Link href="/health-assessments">
                  {t("View all health assessments")}
                  <ArrowRight className="ms-2 h-4 w-4 rtl:rotate-180" />
                
                    </Link>
                  </Button>
            </div>

            <p className="mt-8 text-center text-sm leading-8 text-gray-500">
              {t("Assessment results provide preliminary screening information based on your inputs, not a medical diagnosis or a substitute for medical consultation.")}
            </p>
          </div>
        </section>

        {/* Patient dashboard */}
        <section className="bg-muted py-14 md:py-20">
          <div className="container grid items-center gap-9 lg:grid-cols-2 lg:gap-12">
            <div>
              <p className="mb-3 text-sm font-bold uppercase tracking-[0.18em] text-primary">
                {t("Personal health dashboard")}
              </p>

              <h2 className="text-2xl font-bold leading-tight tracking-tight text-secondary sm:text-3xl lg:text-4xl">
                {t("All your medical information organized in one personal space.")}
              </h2>

              <p className="mt-5 leading-8 text-gray-600">
                {t("The patient dashboard brings account-related health information together. Review available medical data, previous assessment results and prescription-related information and records.")}
              </p>

              <div className="mt-7 space-y-4">
                {[
                  {
                    icon: ClipboardList,
                    title: "Assessment history",
                    text: "Review your previous assessments and saved results.",
                  },
                  {
                    icon: FileHeart,
                    title: "Medical records",
                    text: "Keep health information and medical documents associated with your account.",
                  },
                  {
                    icon: Pill,
                    title: "Medical prescriptions",
                    text: "Access prescription information available in your account.",
                  },
                  {
                    icon: Activity,
                    title: "Your personal health profile",
                    text: "Bring important health data together as you use ShifAI.",
                  },
                ].map((item) => (
                  <div key={item.title} className="flex gap-3">
                    <div className="mt-0.5 rounded-xl bg-primary/10 p-2 text-primary">
                      <item.icon className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="font-bold text-secondary">{t(item.title)}</h3>
                      <p className="mt-1 text-base leading-8 text-gray-600">
                        {t(item.text)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              <Button asChild className="bg-primary text-white hover:bg-primary/90">
                    <Link href={patientAccountHref} className="mt-8 inline-flex">
                  {t("Access patient account")}
                  <ArrowRight className="ms-2 h-4 w-4 rtl:rotate-180" />
                
                    </Link>
                  </Button>
            </div>

            <div className="rounded-3xl border border-gray-200 bg-white p-5 shadow-xl sm:p-7">
              <div className="flex items-center justify-between border-b border-gray-100 pb-5">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-gray-400">
                    {t("Patient portal preview")}
                  </p>
                  <h3 className="mt-1 text-xl font-bold text-secondary">
                    {t("Your health space")}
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
                    title: "Assessments",
                    subtitle: "Screening history",
                  },
                  {
                    icon: FileHeart,
                    title: "Medical records",
                    subtitle: "Health documents",
                  },
                  {
                    icon: Pill,
                    title: "Medical prescriptions",
                    subtitle: "Prescription details",
                  },
                  {
                    icon: Activity,
                    title: "Health profile",
                    subtitle: "Your health data",
                  },
                ].map((item) => (
                  <div key={item.title} className="rounded-2xl bg-gray-50 p-4">
                    <item.icon className="h-5 w-5 text-primary" />
                    <p className="mt-3 font-bold text-secondary">{t(item.title)}</p>
                    <p className="mt-1 text-sm text-gray-500">{t(item.subtitle)}</p>
                  </div>
                ))}
              </div>

              <div className="mt-4 rounded-2xl border border-primary/15 bg-primary/5 p-4">
                <div className="flex items-start gap-3">
                  <LockKeyhole className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                  <div>
                    <p className="text-sm font-bold text-secondary">
                      {t("Access your personal account")}
                    </p>
                    <p className="mt-1 text-base leading-8 text-gray-600">
                      {t("Sign in to view information and records available to your account, and keep your login credentials confidential.")}
                    </p>
                  </div>
                </div>
              </div>

              <p className="mt-4 text-center text-sm text-gray-400">
                {t("Illustrative dashboard preview")}
              </p>
            </div>
          </div>
        </section>

        {/* Online pharmacy */}
        <section className="bg-white py-14 md:py-20">
          <div className="container">
            <SectionHeading
              eyebrow={t("ShifAI online pharmacy")}
              title={t("From browsing products to checkout, with clearer steps.")}
              description={t("Discover pharmacy products, compare available offers and organize your choices with a shopping cart and clear checkout steps.")}
            />

            <div className="grid items-stretch gap-8 lg:grid-cols-[1.05fr_0.95fr]">
              <div className="rounded-3xl bg-secondary p-6 text-white shadow-xl sm:p-8">
                <div className="flex items-center justify-between border-b border-white/15 pb-5">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-gray-400">
                      {t("Pharmacy ordering steps")}
                    </p>
                    <h3 className="mt-1 text-2xl font-bold">
                      {t("From product listings to checkout")}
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
                      title: "Browse pharmacy products",
                      text: "Explore available products and read their details.",
                    },
                    {
                      number: "02",
                      title: "Review pharmacy offers",
                      text: "View available offers and choose products suited to your needs.",
                    },
                    {
                      number: "03",
                      title: "Prepare your shopping cart",
                      text: "Add products, adjust quantities and review your choices.",
                    },
                    {
                      number: "04",
                      title: "Complete checkout",
                      text: "Confirm cart details and complete the ordering steps.",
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
                        <p className="font-bold">{t(step.title)}</p>
                        <p className="mt-1 text-base leading-7 text-gray-300">
                          {t(step.text)}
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
                  {t("A simple shopping experience connected to your health journey.")}
                </h3>

                <p className="mt-4 leading-8 text-gray-600">
                  {t("The pharmacy section provides a dedicated space to discover products and manage orders. Your cart collects selected products and quantities for review before checkout.")}
                </p>

                <div className="mt-7 space-y-3">
                  {[
                    "Organized product browsing",
                    "Pharmacy details and product offers",
                    "Shopping cart with adjustable quantities",
                    "Checkout steps",
                  ].map((feature) => (
                    <div
                      key={feature}
                      className="flex items-center gap-3 text-sm font-medium text-gray-700"
                    >
                      <CheckCircle className="h-5 w-5 shrink-0 text-primary" />
                      {t(feature)}
                    </div>
                  ))}
                </div>

                <Button asChild className="bg-primary text-white hover:bg-primary/90">
                    <Link href="/pharmacy" className="mt-8 inline-flex">
                    {t("Visit the online pharmacy")}
                    <ArrowRight className="ms-2 h-4 w-4 rtl:rotate-180" />
                  
                    </Link>
                  </Button>
              </div>
            </div>
          </div>
        </section>

        {/* Additional digital services */}
        <section className="bg-muted py-14 md:py-20">
          <div className="container">
            <SectionHeading
              eyebrow={t("Additional health services")}
              title={t("Information and tools to support your health journey.")}
              description={t("Alongside health assessments, ShifAI brings together tools to explore health information, understand symptoms and access reliable educational content.")}
            />

            <div className="grid gap-5 md:grid-cols-3 lg:gap-6">
              {[
                {
                  icon: MessageCircle,
                  title: "Health chat",
                  text: "Ask about health topics and explore general information through an interactive conversation.",
                  href: "/health-chat",
                  link: "Start a conversation",
                },
                {
                  icon: Stethoscope,
                  title: "Symptom checker",
                  text: "Describe your symptoms and explore general information and possible explanations to consider your next step.",
                  href: "/symptom-checker",
                  link: "Check symptoms",
                },
                {
                  icon: BookOpen,
                  title: "Health library",
                  text: "Explore health education content and learn about medical conditions, general health and prevention.",
                  href: "/health-library",
                  link: "Explore the library",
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
                    {t(service.title)}
                  </h3>

                  <p className="mt-3 min-h-[84px] leading-7 text-gray-600">
                    {t(service.text)}
                  </p>

                  <Link
                    href={service.href}
                    className="mt-6 inline-flex min-h-11 items-center font-semibold text-base text-primary"
                  >
                    {t(service.link)}
                    <ArrowRight className="ms-2 h-4 w-4 rtl:rotate-180" />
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
              eyebrow={t("Your journey with ShifAI")}
              title={t("Start with simple steps.")}
              description={t("Use platform services according to your needs and move easily between assessments, your personal account and pharmacy services.")}
            />

            <div className="grid gap-5 md:grid-cols-3 lg:gap-6">
              {[
                {
                  number: "01",
                  icon: Brain,
                  title: "Explore health tools",
                  text: "Choose a suitable assessment or health service and follow the instructions to enter the required data.",
                },
                {
                  number: "02",
                  icon: UserRound,
                  title: "Review your health space",
                  text: "Sign in to access health information, assessments and records available to your account.",
                },
                {
                  number: "03",
                  icon: ShoppingBag,
                  title: "Use pharmacy services",
                  text: "Browse products, organize your cart and complete pharmacy checkout.",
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
                    {t(step.title)}
                  </h3>
                  <p className="mt-3 leading-7 text-gray-600">{t(step.text)}</p>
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
                {t("Trust and transparency")}
              </p>

              <h2 className="text-2xl font-bold leading-tight tracking-tight text-secondary sm:text-3xl lg:text-4xl">
                {t("Technology to help you understand, not replace your doctor.")}
              </h2>

              <p className="mt-5 leading-8 text-gray-600">
                {t("ShifAI is designed to make digital health information and services easier to access. Assessment results can support awareness, but diagnosis and treatment decisions must involve qualified healthcare professionals.")}
              </p>

              <div className="mt-7 rounded-2xl border border-primary/20 bg-white p-5">
                <div className="flex gap-3">
                  <ShieldCheck className="mt-0.5 h-6 w-6 shrink-0 text-primary" />
                  <div>
                    <h3 className="font-bold text-secondary">{t("Important medical notice")}</h3>
                    <p className="mt-2 text-base leading-8 text-gray-600">
                      {t("ShifAI is not an emergency service and does not replace professional medical advice, diagnosis or treatment. Do not delay medical care based on an AI result. For severe or urgent symptoms, seek immediate medical care.")}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <h2 className="mb-5 text-2xl font-bold text-secondary">
                {t("Frequently asked questions")}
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
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-start font-semibold text-secondary transition hover:bg-gray-50"
                    >
                      <span>{t(faq.question)}</span>
                      <ChevronDown
                        className={`h-5 w-5 shrink-0 text-primary transition-transform ${openFaq === index ? "rotate-180" : ""
                          }`}
                      />
                    </button>

                    {openFaq === index && (
                      <div className="border-t border-gray-100 px-5 py-4 text-base leading-8 text-gray-600">
                        {t(faq.answer)}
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
                {t("Your health journey starts here.")}
              </h2>

              <p className="mx-auto mt-5 max-w-2xl leading-8 text-gray-300">
                {t("Explore health assessments, organize medical information and use digital tools and pharmacy services through ShifAI.")}
              </p>

              <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
                <Button asChild
                    size="lg"
                    className="w-full bg-primary text-white hover:bg-primary/90 sm:w-auto"
                  >
                    <Link href="/health-assessments">
                    {t("Explore health assessments")}
                    <ArrowRight className="ms-2 h-5 w-5 rtl:rotate-180" />
                  
                    </Link>
                  </Button>

                <Button asChild
                    size="lg"
                    variant="outline"
                    className="w-full border-white/40 bg-transparent text-white hover:bg-white hover:text-secondary sm:w-auto"
                  >
                    <Link href={patientAccountHref}>
                    {t("Open patient portal")}
                    <UserRound className="ms-2 h-5 w-5 rtl:rotate-180" />
                  
                    </Link>
                  </Button>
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
                {t("ShifAI brings health assessments, personal medical information, pharmacy services and digital tools into one healthcare experience.")}
              </p>

              <div className="flex flex-wrap gap-4 text-sm">
                <Link href="/about" className="text-gray-300 hover:text-primary">
                  {t("About ShifAI")}
                </Link>
                <Link href="/contact" className="text-gray-300 hover:text-primary">
                  {t("Contact us")}
                </Link>
              </div>
            </div>

            <div>
              <h3 className="mb-4 font-bold">{t("Health Assessments")}</h3>
              <ul className="space-y-3 text-base text-gray-300">
                <li>
                  <Link href="/heart-assessment" className="hover:text-primary">
                    {t("Heart disease risk")}
                  </Link>
                </li>
                <li>
                  <Link href="/diabetes-prediction" className="hover:text-primary">
                    {t("Diabetes risk")}
                  </Link>
                </li>
                <li>
                  <Link href="/kidney-prediction" className="hover:text-primary">
                    {t("Kidney health")}
                  </Link>
                </li>
                <li>
                  <Link href="/skin-checker" className="hover:text-primary">
                    {t("Skin image analysis")}
                  </Link>
                </li>
                <li>
                  <Link href="/x-ray" className="hover:text-primary">
                    {t("X-ray fracture screening")}
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="mb-4 font-bold">{t("Platform")}</h3>
              <ul className="space-y-3 text-base text-gray-300">
                <li>
                  <Link href="/health-assessments" className="hover:text-primary">
                    {t("All health assessments")}
                  </Link>
                </li>
                <li>
                  <Link href={patientAccountHref} className="hover:text-primary">
                    {t("Patient portal")}
                  </Link>
                </li>
                <li>
                  <Link href="/pharmacy" className="hover:text-primary">
                    {t("Online pharmacy")}
                  </Link>
                </li>
                <li>
                  <Link href="/health-chat" className="hover:text-primary">
                    {t("Health chat")}
                  </Link>
                </li>
                <li>
                  <Link href="/symptom-checker" className="hover:text-primary">
                    {t("Symptom checker")}
                  </Link>
                </li>
                <li>
                  <Link href="/health-library" className="hover:text-primary">
                    {t("Health library")}
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="mb-4 font-bold">{t("Important information")}</h3>

              <p className="text-base leading-8 text-gray-300">
                {t("Health assessment information does not replace professional medical advice, diagnosis or treatment. Always consult a qualified healthcare professional about medical concerns.")}
              </p>

              <ul className="mt-4 space-y-3 text-sm text-gray-300">
                <li>
                  <Link href="/terms" className="hover:text-primary">
                    {t("Terms of use")}
                  </Link>
                </li>
                <li>
                  <Link href="/privacy" className="hover:text-primary">
                    {t("Privacy policy")}
                  </Link>
                </li>
                <li>
                  <Link href="/disclaimer" className="hover:text-primary">
                    {t("Medical disclaimer")}
                  </Link>
                </li>
                <li>
                  <Link href="/accessibility" className="hover:text-primary">
                    {t("Accessibility")}
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-gray-700 pt-7 text-center md:flex-row md:text-start">
            <p className="text-sm text-gray-400">
              {t("© 2026 ShifAI. All rights reserved.")}
            </p>

            <p className="max-w-2xl text-sm leading-7 text-gray-400">
              {t("ShifAI is a health information and screening platform. It does not provide emergency services or replace assessment by a licensed medical professional.")}
            </p>
          </div>
        </div>
      </footer>
    </div>
  )
}
