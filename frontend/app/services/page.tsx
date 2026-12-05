"use client"

import { useState, type ReactNode } from "react"
import Link from "next/link"
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Brain,
  Check,
  ChevronDown,
  ClipboardList,
  Droplets,
  FileHeart,
  HeartPulse,
  Image as ImageIcon,
  LockKeyhole,
  Menu,
  MessageCircle,
  PackageCheck,
  Pill,
  ScanLine,
  ShieldCheck,
  ShoppingBag,
  Stethoscope,
  UserRound,
  X,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Logo } from "@/components/logo"

const aiModels = [
  {
    number: "01",
    name: "Heart disease risk",
    
    category: "Cardiovascular screening",
    description:
      "Reviews submitted cardiovascular and health indicators to identify patterns associated with heart-disease risk. The result is presented as screening information to help users understand when further clinical discussion may be appropriate.",
    href: "/heart-assessment",
    icon: HeartPulse,
    tags: ["Health indicators", "Risk estimation"],
  },
  {
    number: "02",
    name: "Diabetes risk",
    
    category: "Metabolic health",
    description:
      "Uses health and lifestyle information to estimate patterns associated with type 2 diabetes risk. It helps turn submitted information into an accessible screening result rather than a clinical diagnosis.",
    href: "/diabetes-prediction",
    icon: Activity,
    tags: ["Lifestyle factors", "Risk estimation"],
  },
  {
    number: "03",
    name: "Kidney health",
    
    category: "Kidney screening",
    description:
      "Analyzes structured health and clinical indicators for patterns associated with kidney-health risk, organizing the output into an understandable result that can be discussed with a healthcare professional.",
    href: "/kidney-prediction",
    icon: Droplets,
    tags: ["Structured data", "Clinical indicators"],
  },
  {
    number: "04",
    name: "Skin image analysis",
    
    category: "Computer vision",
    description:
      "Processes an uploaded skin image to identify visual patterns that may be associated with selected skin conditions. The output is an AI-assisted screening result and should be interpreted with professional guidance.",
    href: "/skin-checker",
    icon: ScanLine,
    tags: ["Image input", "Visual pattern analysis"],
  },
  {
    number: "05",
    name: "X-ray fracture screening",
    
    category: "Medical image analysis",
    description:
      "Examines uploaded X-ray images for visual features that may indicate a fracture. The model provides an additional screening signal, not a replacement for radiologist interpretation.",
    href: "/x-ray",
    icon: ImageIcon,
    tags: ["X-ray image input", "Image classification"],
  },
]

const dashboardFeatures = [
  {
    icon: ClipboardList,
    title: "Assessment history",
    text: "Return to assessment activity and review results that have been saved to your account.",
  },
  {
    icon: FileHeart,
    title: "Medical records",
    text: "Keep available medical information and documents organized in your personal health space.",
  },
  {
    icon: Pill,
    title: "Prescription information",
    text: "Access prescription-related details and records made available through your account.",
  },
  {
    icon: Activity,
    title: "Personal health profile",
    text: "Keep relevant health details together to make your information easier to revisit.",
  },
]

const pharmacySteps = [
  {
    number: "01",
    title: "Discover products",
    text: "Browse the pharmacy catalogue and explore the products available to you.",
  },
  {
    number: "02",
    title: "Compare details",
    text: "Review product information, pharmacy details, and available offers before choosing.",
  },
  {
    number: "03",
    title: "Manage your cart",
    text: "Add products, update quantities, and review your selected items in one place.",
  },
  {
    number: "04",
    title: "Continue to checkout",
    text: "Check your order details and proceed through the available checkout steps.",
  },
]

const extraServices = [
  {
    icon: MessageCircle,
    title: "AI Health Chat",
    description:
      "Explore general health questions through a conversational assistant. Use it to understand health topics and prepare questions for a qualified professional.",
    href: "/health-chat",
    action: "Open health chat",
    number: "01",
  },
  {
    icon: Stethoscope,
    title: "Symptom Checker",
    description:
      "Describe symptoms and explore general information about possible causes and sensible next steps. It does not diagnose or rule out medical conditions.",
    href: "/symptom-checker",
    action: "Check symptoms",
    number: "02",
  },
  {
    icon: BookOpen,
    title: "Health Library",
    description:
      "Explore educational content about health conditions, prevention, and wellbeing to support more informed conversations about your health.",
    href: "/health-library",
    action: "Explore the library",
    number: "03",
  },
]

const journey = [
  {
    number: "01",
    title: "Choose a service",
    text: "Start with an AI screening tool, symptom checker, or health information resource.",
    icon: Brain,
  },
  {
    number: "02",
    title: "Review your information",
    text: "Sign in to revisit the health information, records, and assessment activity available in your patient dashboard.",
    icon: UserRound,
  },
  {
    number: "03",
    title: "Continue your care journey",
    text: "Explore pharmacy products, manage your cart, and proceed through the ordering experience.",
    icon: ShoppingBag,
  },
]

const faqs = [
  {
    question: "What is MediCheck?",
    answer:
      "MediCheck is a connected digital healthcare platform that brings together AI-assisted health screening, a personal patient dashboard, health information tools, and pharmacy ordering.",
  },
  {
    question: "What are the five AI models used for?",
    answer:
      "The platform includes specialized models for heart-disease risk screening, diabetes risk prediction, kidney-health assessment, skin image analysis, and X-ray fracture screening. Each model supports a specific screening use case.",
  },
  {
    question: "Do AI results confirm a medical condition?",
    answer:
      "No. AI outputs are screening and informational results based on the information submitted. They do not confirm or exclude a disease, replace a clinician, or determine treatment. Discuss concerns and results with a qualified healthcare professional.",
  },
  {
    question: "What information can I access in my patient dashboard?",
    answer:
      "The patient area is designed to organize available health information, assessment activity, medical records, and prescription-related information associated with your account. The exact information shown depends on the records and features available to your account.",
  },
  {
    question: "How does pharmacy ordering work?",
    answer:
      "You can browse the pharmacy catalogue, review product information and available offers, add items to your cart, adjust quantities, and continue to checkout through the pharmacy ordering flow.",
  },
  {
    question: "Can I use MediCheck on mobile?",
    answer:
      "The Services page and main platform areas are designed to adapt to mobile, tablet, and desktop screens. Some tools may have their own input requirements.",
  },
  {
    question: "Is MediCheck an emergency service?",
    answer:
      "No. MediCheck does not provide emergency care. If you have severe, sudden, or urgent symptoms, contact local emergency services or seek immediate medical attention.",
  },
]

function SectionIntro({
  eyebrow,
  title,
  description,
  align = "center",
}: {
  eyebrow: string
  title: string
  description: string
  align?: "center" | "left"
}) {
  return (
    <div className={align === "center" ? "mx-auto mb-12 max-w-3xl text-center" : "mb-10 max-w-2xl"}>
      <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-primary">{eyebrow}</p>
      <h2 className="text-3xl font-bold leading-tight tracking-tight text-secondary sm:text-4xl lg:text-[2.65rem]">
        {title}
      </h2>
      <p className="mt-4 text-base leading-8 text-gray-600">{description}</p>
    </div>
  )
}

function ArrowLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="group inline-flex items-center gap-2 text-sm font-bold text-primary transition-colors hover:text-secondary"
    >
      {children}
      <ArrowUpRight className="h-4 w-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
    </Link>
  )
}

export default function ServicesPage() {
  const [openFaq, setOpenFaq] = useState<number | null>(0)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  return (
    <div className="min-h-screen bg-white text-secondary">
      {/* Navigation */}
      <header className="sticky top-0 z-50 border-b border-gray-200/80 bg-white/95 backdrop-blur-xl">
        <div className="border-b border-gray-100 bg-[#f8fafc]">
          <div className="container flex min-h-9 items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-medium text-gray-600">
              <ShieldCheck className="h-4 w-4 text-primary" />
              <span>Healthcare information, screening and services in one place</span>
            </div>
            <div className="hidden items-center gap-5 sm:flex">
              <Link href="/login" className="text-xs font-semibold text-gray-600 transition hover:text-primary">Patient Portal</Link>
              <Link href="/about" className="text-xs font-semibold text-gray-600 transition hover:text-primary">About Us</Link>
              <Link href="/contact" className="text-xs font-semibold text-gray-600 transition hover:text-primary">Contact</Link>
            </div>
          </div>
        </div>
        <div className="container">
          <div className="flex min-h-[76px] items-center justify-between gap-5">
            <Link href="/" aria-label="MediCheck home" className="shrink-0"><Logo /></Link>
            <nav className="hidden items-center gap-7 lg:flex">
              <Link className="text-sm font-semibold text-gray-600 transition hover:text-primary" href="/">Home</Link>
              <Link className="text-sm font-semibold text-gray-600 transition hover:text-primary" href="/health-assessments">Health Assessments</Link>
              <Link className="text-sm font-semibold text-gray-600 transition hover:text-primary" href="/pharmacy">Pharmacy</Link>
              <Link className="border-b-2 border-primary py-2 text-sm font-bold text-primary" href="/services">Services</Link>
              <Link className="text-sm font-semibold text-gray-600 transition hover:text-primary" href="/about">About Us</Link>
            </nav>
            <div className="hidden items-center gap-3 md:flex">
              <Link href="/login">
                <Button variant="outline" size="sm" className="rounded-full border-gray-300 px-5 text-secondary hover:border-primary hover:bg-primary/5 hover:text-primary">
                  Sign in
                </Button>
              </Link>
              <Link href="/health-assessments">
                <Button size="sm" className="rounded-full px-5 shadow-sm shadow-primary/20">
                  Explore assessments <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>
            </div>
            <button
              type="button"
              aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((open) => !open)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-gray-200 text-secondary transition hover:border-primary hover:text-primary lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
          {mobileMenuOpen && (
            <nav className="grid gap-1 border-t border-gray-100 py-3 lg:hidden">
              {[
                ["Home", "/"],
                ["Health Assessments", "/health-assessments"],
                ["Pharmacy", "/pharmacy"],
                ["Services", "/services"],
                ["About Us", "/about"],
                ["Patient Portal", "/login"],
              ].map(([label, href]) => (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`rounded-xl px-3 py-3 text-sm font-semibold transition hover:bg-primary/5 hover:text-primary ${href === "/services" ? "bg-primary/5 text-primary" : "text-secondary"}`}
                >
                  {label}
                </Link>
              ))}
            </nav>
          )}
        </div>
      </header>

      <main>
        {/* Platform snapshot */}
        <section className="border-b border-gray-100 bg-white py-12 sm:py-16">
          <div className="container">
            <div className="mb-9 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div className="max-w-2xl">
                <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-primary">The MediCheck platform</p>
                <h1 className="text-3xl font-bold leading-tight tracking-tight text-secondary sm:text-4xl lg:text-[2.8rem]">
                  Healthcare tools, connected around you.
                </h1>
                <p className="mt-4 max-w-xl text-base leading-8 text-gray-600">
                  Explore the core services that help you screen, organize, learn, and access pharmacy products—all from one digital platform.
                </p>
              </div>
              <Link href="/health-assessments" className="inline-flex w-fit items-center gap-2 rounded-full border border-primary/25 px-5 py-3 text-sm font-bold text-primary transition hover:bg-primary hover:text-white">
                Explore all services <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="grid overflow-hidden rounded-3xl border border-gray-200 bg-white sm:grid-cols-2 xl:grid-cols-4">
              {[
                { icon: Brain, metric: "05", label: "AI screening models", detail: "Five focused health screening use cases", href: "/health-assessments", action: "Explore models" },
                { icon: UserRound, metric: "01", label: "Personal dashboard", detail: "A dedicated space for your available health information", href: "/login", action: "Open portal" },
                { icon: ShoppingBag, metric: "01", label: "Pharmacy experience", detail: "Product discovery, cart management and ordering", href: "/pharmacy", action: "Visit pharmacy" },
                { icon: MessageCircle, metric: "03", label: "Digital health tools", detail: "Health chat, symptom information and education", href: "/health-chat", action: "Discover tools" },
              ].map((item, index) => (
                <div key={item.label} className={`group p-6 transition hover:bg-[#f8fbff] sm:p-7 ${index > 0 ? "border-t border-gray-100 sm:border-l sm:border-t-0" : ""} ${index === 2 ? "xl:border-l" : ""}`}>
                  <div className="flex items-center justify-between">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary transition group-hover:bg-primary group-hover:text-white">
                      <item.icon className="h-5 w-5" />
                    </span>
                    <span className="text-3xl font-black tracking-tight text-primary">{item.metric}</span>
                  </div>
                  <h2 className="mt-6 text-base font-bold text-secondary">{item.label}</h2>
                  <p className="mt-2 min-h-[48px] text-sm leading-6 text-gray-500">{item.detail}</p>
                  <Link href={item.href} className="mt-5 inline-flex items-center gap-2 text-xs font-bold text-primary transition group-hover:gap-3">
                    {item.action} <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* AI screening */}
        <section className="py-16 sm:py-20 lg:py-24">
          <div className="container">
            <div className="mb-11 grid gap-6 lg:grid-cols-[1fr_0.72fr] lg:items-end">
              <div>
                <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-primary">01 / AI-powered health screening</p>
                <h2 className="max-w-3xl text-3xl font-bold leading-tight tracking-tight text-secondary sm:text-4xl lg:text-[2.8rem]">
                  Five specialized models. Each focused on a different health question.
                </h2>
              </div>
              <div>
                <p className="text-sm leading-7 text-gray-600">
                  MediCheck combines machine learning for structured health data with computer vision for medical images. Explore what each model is designed to screen and how to access its assessment.
                </p>
                <Link href="/health-assessments" className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-primary transition hover:gap-3">
                  Browse all assessments <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>

            <div className="mb-6 flex flex-wrap items-center gap-x-6 gap-y-3 border-y border-gray-200 py-4">
              <div className="flex items-center gap-2 text-sm font-bold text-secondary">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary"><Brain className="h-4 w-4" /></span>
                5 AI architectures
              </div>
              <span className="hidden h-5 w-px bg-gray-200 sm:block" />
              <p className="text-xs font-medium text-gray-500">3 structured-data models</p>
              <span className="hidden h-5 w-px bg-gray-200 sm:block" />
              <p className="text-xs font-medium text-gray-500">2 medical-image models</p>
              <span className="hidden h-5 w-px bg-gray-200 sm:block" />
              <p className="text-xs font-medium text-gray-500">Screening support—not diagnosis</p>
            </div>

            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {aiModels.map((model) => {
                const Icon = model.icon
                return (
                  <article key={model.number} className="group flex h-full flex-col rounded-2xl border border-gray-200 bg-white p-6 transition duration-300 hover:-translate-y-1 hover:border-primary/35 hover:shadow-[0_18px_50px_-28px_rgba(15,23,42,0.3)] sm:p-7">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary transition group-hover:bg-primary group-hover:text-white">
                          <Icon className="h-6 w-6" />
                        </span>
                        <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-gray-400">Model {model.number}</span>
                      </div>
                      <span className="rounded-full bg-gray-50 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-gray-500">{model.category}</span>
                    </div>

                    <h3 className="mt-6 text-xl font-bold leading-snug text-secondary">{model.name}</h3>
                    <p className="mt-2 min-h-[84px] text-sm leading-7 text-gray-600">{model.description}</p>

                    <div className="mt-5 rounded-xl border border-primary/10 bg-[#f8fbff] p-4">
                      <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-primary">Underlying AI architecture</p>
                      <p className="mt-2 break-words text-base font-bold leading-snug text-secondary">{model.model}</p>
                      <p className="mt-1 text-xs leading-5 text-gray-500">{model.type}</p>
                    </div>

                    <div className="mt-5 flex flex-wrap gap-2">
                      {model.tags.map((tag) => (
                        <span key={tag} className="rounded-full border border-gray-200 px-3 py-1 text-[10px] font-semibold text-gray-500">{tag}</span>
                      ))}
                    </div>

                    <div className="mt-auto border-t border-gray-100 pt-5">
                      <Link href={model.href} className="inline-flex items-center gap-2 text-sm font-bold text-primary transition group-hover:gap-3">
                        Explore this assessment <ArrowRight className="h-4 w-4" />
                      </Link>
                    </div>
                  </article>
                )
              })}
            </div>

            <div className="mt-8 flex flex-col gap-4 rounded-2xl border border-amber-200 bg-amber-50/70 p-5 sm:flex-row sm:items-center">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-amber-700">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <p className="text-sm leading-7 text-gray-700">
                <strong className="text-secondary">A note about AI results:</strong> These tools provide screening and informational outputs based on submitted information. They do not diagnose, rule out disease, or replace professional medical assessment.
              </p>
            </div>
          </div>
        </section>

        {/* Patient dashboard */}
        <section className="border-y border-gray-100 bg-[#f7f9fc] py-16 sm:py-20 lg:py-24">
          <div className="container">
            <div className="grid items-center gap-12 lg:grid-cols-[1fr_0.92fr] lg:gap-16">
              <div>
                <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-primary">02 / Your patient dashboard</p>
                <h2 className="max-w-xl text-3xl font-bold leading-tight tracking-tight text-secondary sm:text-4xl lg:text-[2.7rem]">
                  Your health information, brought together in one personal space.
                </h2>
                <p className="mt-5 max-w-xl leading-8 text-gray-600">
                  Your patient dashboard is designed to give you a more organized view of the health
                  information associated with your account. It brings together available assessment
                  activity, medical records, personal health details, and prescription-related information.
                </p>
                <div className="mt-8 grid gap-x-7 gap-y-6 sm:grid-cols-2">
                  {dashboardFeatures.map((feature) => (
                    <div key={feature.title} className="flex gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-primary shadow-sm ring-1 ring-gray-200/70">
                        <feature.icon className="h-5 w-5" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-secondary">{feature.title}</h3>
                        <p className="mt-1.5 text-sm leading-6 text-gray-500">{feature.text}</p>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                  <Link href="/login">
                    <Button className="w-full rounded-full px-6 shadow-sm shadow-primary/20 sm:w-auto">
                      Open patient portal <ArrowRight className="ml-2 h-4 w-4" />
                    </Button>
                  </Link>
                  <Link href="/about" className="inline-flex items-center justify-center rounded-full border border-gray-300 px-6 py-2 text-sm font-semibold text-secondary transition hover:border-primary hover:text-primary">
                    Learn about MediCheck
                  </Link>
                </div>
              </div>

              {/* Dashboard concept preview */}
              <div className="relative mx-auto w-full max-w-xl">
                <div className="absolute -inset-4 rounded-[2rem] bg-primary/[0.06] blur-2xl" />
                <div className="relative overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-[0_24px_70px_-30px_rgba(15,23,42,0.25)]">
                  <div className="flex items-center justify-between border-b border-gray-100 px-6 py-5">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-gray-400">Patient portal</p>
                      <h3 className="mt-1 text-lg font-bold text-secondary">Your health space</h3>
                    </div>
                    <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                      <UserRound className="h-5 w-5" />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3 p-5 sm:p-6">
                    {[
                      { icon: ClipboardList, title: "Assessments", caption: "Your screening activity", value: "History" },
                      { icon: FileHeart, title: "Medical records", caption: "Available health documents", value: "Records" },
                      { icon: Pill, title: "Prescriptions", caption: "Prescription information", value: "Details" },
                      { icon: Activity, title: "Health profile", caption: "Your personal health data", value: "Profile" },
                    ].map((item) => (
                      <div key={item.title} className="rounded-2xl border border-gray-100 bg-[#fafbfd] p-4">
                        <div className="flex items-center justify-between">
                          <item.icon className="h-5 w-5 text-primary" />
                          <span className="text-[9px] font-bold uppercase tracking-wider text-gray-400">{item.value}</span>
                        </div>
                        <p className="mt-5 text-sm font-bold text-secondary">{item.title}</p>
                        <p className="mt-1 text-[11px] leading-5 text-gray-500">{item.caption}</p>
                      </div>
                    ))}
                  </div>
                  <div className="mx-5 mb-5 flex items-start gap-3 rounded-2xl border border-primary/15 bg-primary/[0.045] p-4 sm:mx-6 sm:mb-6">
                    <LockKeyhole className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                    <div>
                      <p className="text-xs font-bold text-secondary">Your account, your information</p>
                      <p className="mt-1 text-[11px] leading-5 text-gray-500">
                        Sign in to access the records and features available to your account. Keep your credentials private.
                      </p>
                    </div>
                  </div>
                  <p className="pb-4 text-center text-[10px] text-gray-400">Illustrative interface preview — not live patient data</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Pharmacy */}
        <section className="py-16 sm:py-20 lg:py-24">
          <div className="container">
            <SectionIntro
              eyebrow="03 / Pharmacy and ordering"
              title="From product discovery to checkout, in a clear flow."
              description="MediCheck's pharmacy experience gives users a dedicated place to explore available products, review offers, organize a cart, and continue through the ordering process."
            />
            <div className="grid gap-6 lg:grid-cols-[0.92fr_1.08fr]">
              <div className="relative overflow-hidden rounded-3xl bg-[#172b46] p-7 text-white sm:p-9">
                <div className="absolute -right-16 -top-16 h-56 w-56 rounded-full border-[35px] border-white/[0.04]" />
                <div className="absolute -bottom-20 -left-12 h-52 w-52 rounded-full bg-primary/20 blur-3xl" />
                <div className="relative">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 text-white ring-1 ring-white/15">
                    <ShoppingBag className="h-6 w-6" />
                  </div>
                  <p className="mt-7 text-xs font-bold uppercase tracking-[0.2em] text-blue-200">The ordering experience</p>
                  <h3 className="mt-3 max-w-md text-2xl font-bold leading-tight sm:text-3xl">
                    A simple journey from browsing to placing an order.
                  </h3>
                  <p className="mt-4 max-w-md text-sm leading-7 text-blue-100/80">
                    Keep your selected products together, review the details, and move through the available checkout steps.
                  </p>
                  <div className="mt-8 flex flex-wrap gap-2">
                    {["Product catalogue", "Offers", "Cart management", "Checkout"].map((label) => (
                      <span key={label} className="rounded-full border border-white/15 bg-white/[0.07] px-3 py-1.5 text-[11px] font-semibold text-white/90">{label}</span>
                    ))}
                  </div>
                  <Link href="/pharmacy" className="mt-9 inline-flex">
                    <Button className="rounded-full bg-white px-6 text-secondary hover:bg-blue-50">
                      Explore pharmacy <ArrowRight className="ml-2 h-4 w-4" />
                    </Button>
                  </Link>
                </div>
              </div>

              <div className="rounded-3xl border border-gray-200 bg-white p-6 sm:p-8">
                <div className="mb-7 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">How it works</p>
                    <h3 className="mt-2 text-xl font-bold text-secondary">Four steps to order</h3>
                  </div>
                  <div className="hidden h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary sm:flex">
                    <PackageCheck className="h-6 w-6" />
                  </div>
                </div>
                <div className="space-y-1">
                  {pharmacySteps.map((step, index) => (
                    <div key={step.number} className="relative flex gap-4 pb-6 last:pb-0">
                      {index !== pharmacySteps.length - 1 && (
                        <span className="absolute left-[17px] top-9 h-[calc(100%-1.75rem)] w-px bg-gray-200" />
                      )}
                      <span className="relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-black text-primary">
                        {step.number}
                      </span>
                      <div className="pt-0.5">
                        <h4 className="font-bold text-secondary">{step.title}</h4>
                        <p className="mt-1 text-sm leading-6 text-gray-500">{step.text}</p>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-7 grid gap-3 border-t border-gray-100 pt-6 sm:grid-cols-2">
                  {[
                    "Browse available products",
                    "Review product and offer details",
                    "Update cart quantities",
                    "Review order before checkout",
                  ].map((item) => (
                    <div key={item} className="flex items-start gap-2 text-xs font-medium leading-5 text-gray-600">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" /> {item}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Additional services */}
        <section className="border-y border-gray-100 bg-[#f7f9fc] py-16 sm:py-20 lg:py-24">
          <div className="container">
            <SectionIntro
              eyebrow="04 / Everyday health tools"
              title="More support for the questions between assessments."
              description="MediCheck also includes tools for exploring health topics, understanding symptoms, and finding educational information."
            />
            <div className="grid gap-5 md:grid-cols-3">
              {extraServices.map((service) => (
                <article key={service.number} className="group flex h-full flex-col rounded-2xl border border-gray-200 bg-white p-6 transition duration-300 hover:-translate-y-1 hover:border-primary/30 hover:shadow-xl hover:shadow-gray-200/70 sm:p-7">
                  <div className="flex items-center justify-between">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary transition group-hover:bg-primary group-hover:text-white">
                      <service.icon className="h-6 w-6" />
                    </div>
                    <span className="text-2xl font-black text-gray-200">{service.number}</span>
                  </div>
                  <h3 className="mt-6 text-xl font-bold text-secondary">{service.title}</h3>
                  <p className="mt-3 flex-1 text-sm leading-7 text-gray-600">{service.description}</p>
                  <div className="mt-6 border-t border-gray-100 pt-5">
                    <ArrowLink href={service.href}>{service.action}</ArrowLink>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* User journey */}
        <section className="py-16 sm:py-20 lg:py-24">
          <div className="container">
            <SectionIntro
              eyebrow="05 / A connected experience"
              title="One account. Multiple parts of your healthcare journey."
              description="Move between the platform's main services as your needs change. Start with information, revisit your personal health space, and access pharmacy ordering when needed."
            />
            <div className="grid gap-5 md:grid-cols-3">
              {journey.map((step, index) => (
                <div key={step.number} className="relative rounded-2xl border border-gray-200 bg-white p-7">
                  <div className="flex items-center justify-between">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                      <step.icon className="h-6 w-6" />
                    </div>
                    <span className="text-3xl font-black text-gray-200">{step.number}</span>
                  </div>
                  <h3 className="mt-6 text-lg font-bold text-secondary">{step.title}</h3>
                  <p className="mt-3 text-sm leading-7 text-gray-600">{step.text}</p>
                  {index < journey.length - 1 && (
                    <div className="absolute -right-4 top-1/2 z-10 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-gray-200 bg-white text-primary shadow-sm md:flex">
                      <ArrowRight className="h-4 w-4" />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Trust, safety and FAQ */}
        <section className="border-y border-gray-100 bg-[#f7f9fc] py-16 sm:py-20 lg:py-24">
          <div className="container grid gap-12 lg:grid-cols-[0.82fr_1.18fr] lg:gap-16">
            <div>
              <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-primary">Trust and transparency</p>
              <h2 className="text-3xl font-bold leading-tight tracking-tight text-secondary sm:text-4xl">
                Technology to inform. Professionals to guide care.
              </h2>
              <p className="mt-5 text-sm leading-8 text-gray-600">
                MediCheck is designed to make health information and digital healthcare services easier to access.
                AI-generated screening outputs can support awareness, but they should never be used alone to make
                decisions about diagnosis or treatment.
              </p>
              <div className="mt-7 rounded-2xl border border-amber-200 bg-amber-50 p-5">
                <div className="flex gap-3">
                  <ShieldCheck className="mt-0.5 h-6 w-6 shrink-0 text-amber-700" />
                  <div>
                    <h3 className="font-bold text-secondary">Important medical information</h3>
                    <p className="mt-2 text-sm leading-7 text-gray-600">
                      MediCheck is not an emergency service and does not replace professional medical advice,
                      diagnosis, or treatment. Do not delay seeking medical attention because of an AI result.
                      For severe or urgent symptoms, seek immediate medical care.
                    </p>
                  </div>
                </div>
              </div>
              <div className="mt-5 flex items-center gap-3 rounded-2xl border border-gray-200 bg-white p-4">
                <LockKeyhole className="h-5 w-5 shrink-0 text-primary" />
                <p className="text-xs leading-6 text-gray-600">
                  Access personal dashboard information by signing in to your account. Never share your password.
                </p>
              </div>
            </div>

            <div>
              <div className="mb-6">
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">Need to know</p>
                <h2 className="mt-2 text-2xl font-bold text-secondary sm:text-3xl">Frequently asked questions</h2>
              </div>
              <div className="space-y-3">
                {faqs.map((faq, index) => {
                  const isOpen = openFaq === index
                  return (
                    <div key={faq.question} className={`overflow-hidden rounded-2xl border bg-white transition-colors ${isOpen ? "border-primary/30 shadow-sm" : "border-gray-200"}`}>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpenFaq(isOpen ? null : index)}
                        className="flex w-full items-center justify-between gap-5 px-5 py-5 text-left"
                      >
                        <span className="text-sm font-bold leading-6 text-secondary sm:text-base">{faq.question}</span>
                        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition ${isOpen ? "bg-primary text-white" : "bg-gray-100 text-gray-500"}`}>
                          <ChevronDown className={`h-4 w-4 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                        </span>
                      </button>
                      {isOpen && (
                        <div className="border-t border-gray-100 px-5 pb-5 pt-4 text-sm leading-7 text-gray-600">
                          {faq.answer}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Closing links - restrained, not a second hero */}
        <section className="py-14 sm:py-16">
          <div className="container">
            <div className="flex flex-col gap-7 rounded-3xl border border-gray-200 bg-white p-7 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-10">
              <div className="max-w-2xl">
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">Explore MediCheck</p>
                <h2 className="mt-2 text-2xl font-bold tracking-tight text-secondary sm:text-3xl">
                  Find the service that fits your next step.
                </h2>
                <p className="mt-3 text-sm leading-7 text-gray-600">
                  Explore health assessments, visit the online pharmacy, or sign in to your patient portal.
                </p>
              </div>
              <div className="flex shrink-0 flex-col gap-3 sm:min-w-[190px]">
                <Link href="/health-assessments">
                  <Button className="w-full rounded-full">Health assessments <ArrowRight className="ml-2 h-4 w-4" /></Button>
                </Link>
                <Link href="/pharmacy">
                  <Button variant="outline" className="w-full rounded-full border-gray-300 text-secondary hover:border-primary hover:text-primary">
                    Online pharmacy <ShoppingBag className="ml-2 h-4 w-4" />
                  </Button>
                </Link>
                <Link href="/login" className="text-center text-xs font-bold text-primary hover:underline">Patient portal</Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-[#14263d] text-white">
        <div className="container py-12 sm:py-14">
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.25fr_0.8fr_0.8fr_1.1fr]">
            <div>
              <div className="inline-flex rounded-xl bg-white px-3 py-2">
                <Logo />
              </div>
              <p className="mt-5 max-w-xs text-sm leading-7 text-slate-300">
                Connecting AI-assisted health screening, personal health information, and pharmacy ordering in one digital healthcare experience.
              </p>
              <div className="mt-5 flex gap-5 text-sm">
                <Link href="/about" className="text-slate-300 transition hover:text-white">About us</Link>
                <Link href="/contact" className="text-slate-300 transition hover:text-white">Contact</Link>
              </div>
            </div>
            <div>
              <h3 className="mb-5 text-sm font-bold text-white">AI health models</h3>
              <ul className="space-y-3 text-sm text-slate-300">
                <li><Link href="/heart-assessment" className="hover:text-white">Heart disease risk</Link></li>
                <li><Link href="/diabetes-prediction" className="hover:text-white">Diabetes risk</Link></li>
                <li><Link href="/kidney-prediction" className="hover:text-white">Kidney health</Link></li>
                <li><Link href="/skin-checker" className="hover:text-white">Skin image analysis</Link></li>
                <li><Link href="/x-ray" className="hover:text-white">X-ray fracture screening</Link></li>
              </ul>
            </div>
            <div>
              <h3 className="mb-5 text-sm font-bold text-white">Platform</h3>
              <ul className="space-y-3 text-sm text-slate-300">
                <li><Link href="/health-assessments" className="hover:text-white">Health assessments</Link></li>
                <li><Link href="/login" className="hover:text-white">Patient portal</Link></li>
                <li><Link href="/pharmacy" className="hover:text-white">Online pharmacy</Link></li>
                <li><Link href="/health-chat" className="hover:text-white">AI health chat</Link></li>
                <li><Link href="/health-library" className="hover:text-white">Health library</Link></li>
              </ul>
            </div>
            <div>
              <h3 className="mb-5 text-sm font-bold text-white">Health information</h3>
              <p className="text-sm leading-7 text-slate-300">
                AI-generated screening information is not a substitute for professional medical advice, diagnosis, or treatment.
              </p>
              <ul className="mt-4 space-y-3 text-sm text-slate-300">
                <li><Link href="/terms" className="hover:text-white">Terms of Service</Link></li>
                <li><Link href="/privacy" className="hover:text-white">Privacy Policy</Link></li>
                <li><Link href="/disclaimer" className="hover:text-white">Medical Disclaimer</Link></li>
                <li><Link href="/accessibility" className="hover:text-white">Accessibility</Link></li>
              </ul>
            </div>
          </div>
          <div className="mt-11 flex flex-col gap-3 border-t border-white/10 pt-6 text-center sm:flex-row sm:items-center sm:justify-between sm:text-left">
            <p className="text-xs text-slate-400">© 2026 MediCheck. All rights reserved.</p>
            <p className="max-w-2xl text-xs leading-6 text-slate-400">
              MediCheck is an informational and screening platform. It does not provide emergency services or replace evaluation by a licensed medical professional.
            </p>
          </div>
        </div>
      </footer>
    </div>
  )
}
