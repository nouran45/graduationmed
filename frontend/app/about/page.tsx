
import Link from "next/link"
import {
  ArrowRight,
  Activity,
  Brain,
  CheckCircle2,
  HeartPulse,
  Microscope,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Target,
  Eye,
  Lightbulb,
  Heart,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Logo } from "@/components/logo"
import { AuthStateHandler } from "@/components/auth-state-handler"

const values = [
  {
    icon: Brain,
    title: "Intelligence with purpose",
    description:
      "We use AI to make complex health information easier to explore and understand, helping people take a more informed role in their healthcare journey.",
  },
  {
    icon: ShieldCheck,
    title: "Trust and responsibility",
    description:
      "Healthcare deserves transparency. We aim to communicate clearly, respect privacy, and make the limitations of AI understandable.",
  },
  {
    icon: Heart,
    title: "People at the center",
    description:
      "Technology should make healthcare feel more approachable, accessible, and connected—not more complicated.",
  },
]

const capabilities = [
  {
    icon: Activity,
    title: "Understand your symptoms",
    description:
      "Explore your health concerns through an AI-assisted symptom-checking experience designed to help you understand possible next steps.",
    href: "/symptom-checker",
    label: "Explore symptom checker",
  },
  {
    icon: Microscope,
    title: "Explore health assessments",
    description:
      "Use AI-assisted tools for selected medical images and laboratory information, with results intended to support screening and awareness.",
    href: "/lab-assessments",
    label: "Explore assessments",
  },
  {
    icon: ShoppingBag,
    title: "Discover pharmacy services",
    description:
      "Explore pharmacy products, compare available offers, and access pharmacy services through one connected experience.",
    href: "/pharmacy",
    label: "Visit pharmacy",
  },
]

const team = [
  {
    name: "Farida Elselmy",
    role: "Software Development",
    initials: "FE",
  },
  {
    name: "Nouran Yasser",
    role: "Deep Learning Engineering",
    initials: "NY",
  },
  {
    name: "Sara Aiman",
    role: "Software Engineering",
    initials: "SA",
  },
  {
    name: "Nour Elhadidy",
    role: "Deep Learning Engineering",
    initials: "NE",
  },
]

const journey = [
  {
    number: "01",
    title: "Recognizing the challenge",
    description:
      "Health information is everywhere, but finding information that is understandable, relevant, and useful can still be difficult.",
    icon: Lightbulb,
  },
  {
    number: "02",
    title: "Building with AI",
    description:
      "We bring together artificial intelligence, software engineering, and healthcare-focused thinking to make health information easier to explore.",
    icon: Brain,
  },
  {
    number: "03",
    title: "Connecting the experience",
    description:
      "ShifAI brings AI-assisted health screening and pharmacy access together, helping users move from questions toward informed next steps.",
    icon: HeartPulse,
  },
]

export default function AboutPage() {
  return (
    <div className="flex min-h-screen flex-col bg-white text-secondary">
      {/* Top bar */}
      <div className="bg-primary py-2">
        <div className="container mx-auto flex flex-col items-center justify-between gap-2 px-4 text-sm text-white sm:flex-row">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4" />
            <span>ShifAI — Connecting healthcare through intelligent technology</span>
          </div>

          <div className="flex items-center gap-5">
            <Link href="/about" className="transition hover:underline">
              About Us
            </Link>
            <Link href="/contact" className="transition hover:underline">
              Contact
            </Link>
          </div>
        </div>
      </div>

      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-gray-200 bg-white">
        <div className="container mx-auto flex items-center justify-between px-4 py-4">
          <Link href="/" aria-label="ShifAI home">
            <Logo />
          </Link>

          <nav className="hidden items-center gap-8 md:flex">
            <Link
              href="/"
              className="font-medium text-secondary transition-colors hover:text-primary"
            >
              Home
            </Link>
            <Link
              href="/symptom-checker"
              className="font-medium text-secondary transition-colors hover:text-primary"
            >
              Health Assessments
            </Link>
            <Link
              href="/pharmacy"
              className="font-medium text-secondary transition-colors hover:text-primary"
            >
              Pharmacy
            </Link>
            <Link
              href="/services"
              className="font-medium text-secondary transition-colors hover:text-primary"
            >
              Services
            </Link>
            <Link
              href="/about"
              className="font-semibold text-primary"
            >
              About Us
            </Link>
          </nav>

          <div className="flex items-center gap-3">
            <AuthStateHandler />
            <Link href="/symptom-checker">
              <Button size="sm" className="hidden sm:inline-flex">
                Get Started
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden bg-secondary text-white">
          <div className="absolute -right-32 -top-32 h-96 w-96 rounded-full bg-primary/20 blur-3xl" />
          <div className="absolute -bottom-40 -left-32 h-96 w-96 rounded-full bg-primary/10 blur-3xl" />

          <div className="container relative mx-auto grid items-center gap-12 px-4 py-20 md:py-28 lg:grid-cols-2">
            <div className="max-w-2xl">
              <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-sm text-white">
                <Sparkles className="h-4 w-4 text-primary" />
                The story behind ShifAI
              </div>

              <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
                Healthcare is complex.
                <span className="mt-2 block text-primary">
                  Understanding it shouldn't be.
                </span>
              </h1>

              <p className="mt-6 max-w-xl text-base leading-8 text-gray-200 sm:text-lg">
                We created ShifAI around one simple idea: make healthcare
                information easier to understand and healthcare services
                easier to access. By bringing AI-assisted health tools and
                pharmacy access together, we're working toward a more
                connected healthcare experience.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link href="/symptom-checker">
                  <Button size="lg" className="w-full sm:w-auto">
                    Explore ShifAI
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                </Link>

                <Link href="/pharmacy">
                  <Button
                    size="lg"
                    variant="outline"
                    className="w-full border-white/30 bg-white/5 text-white hover:bg-white/10 hover:text-white sm:w-auto"
                  >
                    Discover Pharmacy
                    <ShoppingBag className="ml-2 h-4 w-4" />
                  </Button>
                </Link>
              </div>

              <div className="mt-10 flex flex-wrap gap-x-6 gap-y-3 border-t border-white/15 pt-6 text-sm text-gray-200">
                <span className="flex items-center gap-2">
                  <Brain className="h-4 w-4 text-primary" />
                  AI-assisted tools
                </span>
                <span className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-primary" />
                  Responsible technology
                </span>
                <span className="flex items-center gap-2">
                  <ShoppingBag className="h-4 w-4 text-primary" />
                  Pharmacy access
                </span>
              </div>
            </div>

            {/* ShifAI journey visual */}
            <div className="mx-auto w-full max-w-lg">
              <div className="rounded-3xl border border-white/15 bg-white/[0.07] p-6 shadow-2xl backdrop-blur-sm sm:p-8">
                <div className="flex items-center justify-between border-b border-white/15 pb-5">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-widest text-gray-300">
                      The ShifAI experience
                    </p>
                    <h2 className="mt-2 text-xl font-bold">
                      One connected journey
                    </h2>
                  </div>
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/20 text-primary">
                    <Sparkles className="h-6 w-6" />
                  </div>
                </div>

                <div className="space-y-3 py-6">
                  {[
                    {
                      icon: Activity,
                      title: "Understand",
                      description: "Explore symptoms and health concerns",
                    },
                    {
                      icon: Brain,
                      title: "Explore",
                      description: "Use AI-assisted screening tools",
                    },
                    {
                      icon: ShoppingBag,
                      title: "Access",
                      description: "Discover products through pharmacy services",
                    },
                  ].map((item, index) => {
                    const Icon = item.icon

                    return (
                      <div key={item.title}>
                        <div className="flex items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.06] p-4">
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
                            <Icon className="h-6 w-6" />
                          </div>

                          <div className="min-w-0 flex-1">
                            <p className="font-semibold">{item.title}</p>
                            <p className="mt-1 text-xs leading-5 text-gray-300">
                              {item.description}
                            </p>
                          </div>

                          <CheckCircle2 className="h-5 w-5 shrink-0 text-primary" />
                        </div>

                        {index !== 2 && (
                          <div className="ml-9 h-3 border-l border-dashed border-white/30" />
                        )}
                      </div>
                    )
                  })}
                </div>

                <div className="rounded-xl border border-primary/20 bg-primary/10 p-4">
                  <div className="flex items-start gap-3">
                    <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                    <p className="text-xs leading-6 text-gray-200">
                      Designed to support informed healthcare decisions—not
                      replace professional medical advice.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Our story */}
        <section className="bg-white py-20 md:py-24">
          <div className="container mx-auto px-4">
            <div className="mx-auto mb-14 max-w-3xl text-center">
              <span className="text-sm font-bold uppercase tracking-widest text-primary">
                Why we started
              </span>

              <h2 className="mt-4 text-3xl font-bold tracking-tight text-secondary sm:text-4xl">
                It started with a simple question.
                <span className="block text-primary">
                  What if healthcare felt less overwhelming?
                </span>
              </h2>

              <p className="mt-5 leading-8 text-gray-600">
                A health concern can lead to dozens of searches, unfamiliar
                medical terms, conflicting information, and uncertainty about
                what to do next. Finding a pharmacy product can be another
                separate challenge.
              </p>
            </div>

            <div className="grid items-center gap-12 lg:grid-cols-2">
              <div className="rounded-3xl bg-muted p-6 sm:p-9">
                <div className="grid grid-cols-2 gap-4">
                  {[
                    {
                      icon: Activity,
                      title: "Health questions",
                      description: "Making information easier to explore",
                    },
                    {
                      icon: Brain,
                      title: "AI technology",
                      description: "Turning complex data into useful insights",
                    },
                    {
                      icon: ShoppingBag,
                      title: "Pharmacy access",
                      description: "Connecting users with pharmacy services",
                    },
                    {
                      icon: Sparkles,
                      title: "One experience",
                      description: "A more connected healthcare journey",
                    },
                  ].map((item) => {
                    const Icon = item.icon

                    return (
                      <div
                        key={item.title}
                        className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm"
                      >
                        <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-xl bg-accent text-primary">
                          <Icon className="h-6 w-6" />
                        </div>
                        <h3 className="text-sm font-bold text-secondary">
                          {item.title}
                        </h3>
                        <p className="mt-2 text-xs leading-5 text-gray-500">
                          {item.description}
                        </p>
                      </div>
                    )
                  })}
                </div>
              </div>

              <div>
                <div className="mb-5 inline-flex items-center gap-2 rounded-full bg-accent px-3 py-2 text-xs font-bold uppercase tracking-wider text-primary">
                  <Target className="h-4 w-4" />
                  Our story
                </div>

                <h3 className="text-3xl font-bold leading-tight tracking-tight text-secondary">
                  Not just another health platform.
                  <span className="block text-primary">
                    A better way to navigate healthcare.
                  </span>
                </h3>

                <div className="mt-6 space-y-4 leading-8 text-gray-600">
                  <p>
                    ShifAI grew from the idea that technology could help bridge
                    the gap between healthcare information and the people who
                    need it. Instead of making users navigate disconnected
                    experiences, we wanted to bring useful tools together.
                  </p>
                  <p>
                    Our approach combines artificial intelligence, software
                    engineering, and a focus on practical healthcare needs.
                    From symptom exploration to AI-assisted assessments and
                    pharmacy access, each part of ShifAI is designed around a
                    clearer, more convenient user experience.
                  </p>
                  <p>
                    We're continuing to develop the platform with one goal in
                    mind: make technology a helpful part of the healthcare
                    journey while keeping people and professional care at the
                    center.
                  </p>
                </div>

                <Link
                  href="/services"
                  className="mt-7 inline-flex items-center gap-2 font-semibold text-primary transition hover:gap-3"
                >
                  Discover what ShifAI can do
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Journey */}
        <section className="bg-muted py-20 md:py-24">
          <div className="container mx-auto px-4">
            <div className="mx-auto mb-12 max-w-2xl text-center">
              <span className="text-sm font-bold uppercase tracking-widest text-primary">
                Our journey
              </span>
              <h2 className="mt-4 text-3xl font-bold tracking-tight text-secondary sm:text-4xl">
                From a healthcare challenge
                <span className="block text-primary">
                  to a connected solution.
                </span>
              </h2>
              <p className="mt-5 leading-7 text-gray-600">
                Identify a real problem, apply technology thoughtfully, and
                build something that makes a difference.
              </p>
            </div>

            <div className="grid gap-6 md:grid-cols-3">
              {journey.map((item) => {
                const Icon = item.icon

                return (
                  <div
                    key={item.number}
                    className="rounded-2xl border border-gray-200 bg-white p-7 transition duration-300 hover:-translate-y-1 hover:shadow-lg"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold tracking-widest text-primary">
                        {item.number}
                      </span>
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent text-primary">
                        <Icon className="h-6 w-6" />
                      </div>
                    </div>

                    <h3 className="mt-7 text-xl font-bold text-secondary">
                      {item.title}
                    </h3>
                    <p className="mt-3 text-sm leading-7 text-gray-600">
                      {item.description}
                    </p>
                  </div>
                )
              })}
            </div>
          </div>
        </section>

        {/* Capabilities */}
        <section className="bg-white py-20 md:py-24">
          <div className="container mx-auto px-4">
            <div className="mx-auto mb-12 max-w-3xl text-center">
              <span className="text-sm font-bold uppercase tracking-widest text-primary">
                What we're building
              </span>
              <h2 className="mt-4 text-3xl font-bold tracking-tight text-secondary sm:text-4xl">
                Three ways ShifAI brings healthcare closer.
              </h2>
              <p className="mt-5 leading-7 text-gray-600">
                Different tools, one connected experience—designed to make
                healthcare easier to explore and access.
              </p>
            </div>

            <div className="grid gap-6 md:grid-cols-3">
              {capabilities.map((item) => {
                const Icon = item.icon

                return (
                  <div
                    key={item.title}
                    className="group flex flex-col rounded-2xl border border-gray-200 bg-white p-7 shadow-sm transition duration-300 hover:-translate-y-1 hover:border-primary/40 hover:shadow-lg"
                  >
                    <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-accent text-primary">
                      <Icon className="h-7 w-7" />
                    </div>

                    <h3 className="mt-6 text-xl font-bold text-secondary">
                      {item.title}
                    </h3>

                    <p className="mt-3 flex-1 text-sm leading-7 text-gray-600">
                      {item.description}
                    </p>

                    <Link
                      href={item.href}
                      className="mt-7 inline-flex items-center gap-2 text-sm font-bold text-primary transition group-hover:gap-3"
                    >
                      {item.label}
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                )
              })}
            </div>
          </div>
        </section>

        {/* Mission and values */}
        <section className="bg-muted py-20 md:py-24">
          <div className="container mx-auto px-4">
            <div className="grid gap-12 lg:grid-cols-[0.85fr_1.15fr] lg:items-center">
              <div>
                <span className="text-sm font-bold uppercase tracking-widest text-primary">
                  What drives us
                </span>

                <h2 className="mt-4 text-3xl font-bold tracking-tight text-secondary sm:text-4xl">
                  Our mission is bigger than technology.
                </h2>

                <p className="mt-6 leading-8 text-gray-600">
                  We want to make healthcare information easier to navigate
                  and digital healthcare services more accessible. Every
                  feature should serve a real purpose, communicate clearly,
                  and help users feel more informed—not overwhelmed.
                </p>

                <div className="mt-8 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
                  <div className="flex items-start gap-3">
                    <Eye className="mt-1 h-5 w-5 shrink-0 text-primary" />
                    <div>
                      <p className="font-bold text-secondary">Our vision</p>
                      <p className="mt-1 text-sm leading-6 text-gray-600">
                        A healthcare experience where useful information,
                        intelligent technology, and accessible services work
                        better together.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                {values.map((value, index) => {
                  const Icon = value.icon

                  return (
                    <div
                      key={value.title}
                      className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm transition hover:shadow-md"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent text-primary">
                          <Icon className="h-6 w-6" />
                        </div>
                        <span className="text-xs font-bold tracking-widest text-gray-400">
                          0{index + 1}
                        </span>
                      </div>

                      <h3 className="mt-6 text-lg font-bold text-secondary">
                        {value.title}
                      </h3>
                      <p className="mt-3 text-sm leading-7 text-gray-600">
                        {value.description}
                      </p>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </section>

        {/* Team */}
        <section className="bg-white py-20 md:py-24">
          <div className="container mx-auto px-4">
            <div className="mx-auto mb-12 max-w-2xl text-center">
              <span className="text-sm font-bold uppercase tracking-widest text-primary">
                The people behind the platform
              </span>
              <h2 className="mt-4 text-3xl font-bold tracking-tight text-secondary sm:text-4xl">
                Built by people who believe technology can make a difference.
              </h2>
              <p className="mt-5 leading-7 text-gray-600">
                ShifAI brings together software development and AI engineering
                to turn an ambitious idea into a practical healthcare platform.
              </p>
            </div>

            <div className="mx-auto grid max-w-5xl gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {team.map((member) => (
                <div
                  key={member.name}
                  className="rounded-2xl border border-gray-200 bg-white p-6 text-center transition duration-300 hover:-translate-y-1 hover:shadow-lg"
                >
                  <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-accent text-2xl font-bold text-primary ring-8 ring-muted">
                    {member.initials}
                  </div>
                  <h3 className="mt-6 font-bold text-secondary">
                    {member.name}
                  </h3>
                  <p className="mt-2 text-sm text-gray-500">
                    {member.role}
                  </p>
                </div>
              ))}
            </div>

            <p className="mt-8 text-center text-sm text-gray-500">
              Different skills. One shared goal: making healthcare technology more useful.
            </p>
          </div>
        </section>

        {/* Responsible AI */}
        <section className="bg-accent/50 py-16">
          <div className="container mx-auto px-4">
            <div className="mx-auto flex max-w-4xl flex-col items-start gap-5 rounded-2xl border border-primary/15 bg-white p-7 shadow-sm sm:flex-row sm:p-9">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
                <ShieldCheck className="h-7 w-7" />
              </div>

              <div>
                <h2 className="text-2xl font-bold text-secondary">
                  Innovation needs responsibility.
                </h2>

                <p className="mt-3 text-sm leading-7 text-gray-600 sm:text-base">
                  ShifAI's AI-powered tools are designed to provide screening
                  support and health-related information. They do not replace
                  a qualified healthcare professional, and their results
                  should not be treated as a medical diagnosis or treatment
                  recommendation. Always consult a licensed professional
                  about health concerns and medical decisions.
                </p>

                <Link
                  href="/disclaimer"
                  className="mt-5 inline-flex items-center gap-2 text-sm font-bold text-primary hover:underline"
                >
                  Read our medical disclaimer
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="bg-secondary py-20 text-white md:py-24">
          <div className="container mx-auto px-4 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/20 text-primary">
              <Sparkles className="h-7 w-7" />
            </div>

            <h2 className="mx-auto mt-7 max-w-3xl text-3xl font-bold tracking-tight sm:text-5xl">
              Your healthcare journey deserves
              <span className="block text-primary">
                a smarter starting point.
              </span>
            </h2>

            <p className="mx-auto mt-6 max-w-2xl leading-8 text-gray-200">
              Explore AI-assisted health tools, discover pharmacy services,
              and experience a more connected approach to healthcare with
              ShifAI.
            </p>

            <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row">
              <Link href="/symptom-checker">
                <Button size="lg" className="h-12 rounded-full px-8">
                  Start Exploring
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>

              <Link href="/pharmacy">
                <Button
                  size="lg"
                  variant="outline"
                  className="h-12 rounded-full border-white/30 bg-white/5 px-8 text-white hover:bg-white/10 hover:text-white"
                >
                  Explore Pharmacy
                  <ShoppingBag className="ml-2 h-4 w-4" />
                </Button>
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-secondary text-white">
        <div className="container mx-auto px-4 py-12">
          <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-4">
              <Link href="/">
                <Logo />
              </Link>

              <p className="max-w-xs text-sm leading-7 text-gray-300">
                Bringing AI-assisted health tools and pharmacy access together
                to create a more connected healthcare experience.
              </p>

              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-2 text-xs text-gray-300">
                <Heart className="h-3.5 w-3.5 text-primary" />
                Technology with a human purpose
              </div>
            </div>

            <div>
              <h3 className="mb-4 font-bold">Explore</h3>
              <ul className="space-y-3 text-sm text-gray-300">
                <li><Link href="/" className="transition hover:text-white">Home</Link></li>
                <li><Link href="/symptom-checker" className="transition hover:text-white">Symptom Checker</Link></li>
                <li><Link href="/x-ray" className="transition hover:text-white">X-ray Analysis</Link></li>
                <li><Link href="/lab-assessments" className="transition hover:text-white">Lab Assessments</Link></li>
                <li><Link href="/pharmacy" className="transition hover:text-white">Pharmacy</Link></li>
              </ul>
            </div>

            <div>
              <h3 className="mb-4 font-bold">Company</h3>
              <ul className="space-y-3 text-sm text-gray-300">
                <li><Link href="/about" className="transition hover:text-white">About ShifAI</Link></li>
                <li><Link href="/services" className="transition hover:text-white">Our Services</Link></li>
                <li><Link href="/contact" className="transition hover:text-white">Contact Us</Link></li>
                <li><Link href="/login" className="transition hover:text-white">Patient Portal</Link></li>
              </ul>
            </div>

            <div>
              <h3 className="mb-4 font-bold">Important Information</h3>
              <ul className="space-y-3 text-sm text-gray-300">
                <li><Link href="/privacy" className="transition hover:text-white">Privacy Policy</Link></li>
                <li><Link href="/terms" className="transition hover:text-white">Terms of Service</Link></li>
                <li><Link href="/disclaimer" className="transition hover:text-white">Medical Disclaimer</Link></li>
                <li><Link href="/accessibility" className="transition hover:text-white">Accessibility</Link></li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col gap-5 border-t border-white/15 pt-7 md:flex-row md:items-center md:justify-between">
            <p className="text-xs text-gray-400">
              © {new Date().getFullYear()} ShifAI. All rights reserved.
            </p>

            <p className="max-w-2xl text-xs leading-6 text-gray-400 md:text-right">
              ShifAI provides AI-assisted screening and health information.
              It is not a substitute for professional medical advice,
              diagnosis, or treatment. Always consult a qualified healthcare
              professional.
            </p>
          </div>
        </div>
      </footer>
    </div>
  )
}
