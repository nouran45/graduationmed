"use client"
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
import { useLanguage } from "@/lib/i18n"

export default function AboutPage() {
  const { t } = useLanguage()
  const values = [
    {
      icon: Brain,
      title: t("ذكاء اصطناعي له هدف"),
      description:
        t("بنستخدم الذكاء الاصطناعي علشان نبسّط المعلومات الصحية المعقدة ونساعدك تفهمها، وتكون مشاركتك في رحلتك الصحية مبنية على معرفة ووعي أكبر."),
    },
    {
      icon: ShieldCheck,
      title: t("الثقة والمسؤولية"),
      description:
        t("الرعاية الصحية محتاجة وضوح وشفافية. علشان كده بنحرص على تقديم المعلومات بشكل واضح، واحترام خصوصيتك، وتوضيح إمكانيات الذكاء الاصطناعي وحدوده."),
    },
    {
      icon: Heart,
      title: t("الإنسان أولًا"),
      description:
        t("دور التكنولوجيا إنها تخلّي الرعاية الصحية أسهل وفي متناول الناس، وتربط خدماتها ببعض، مش تزودها تعقيد."),
    },
  ]

  const capabilities = [
    {
      icon: Activity,
      title: t("افهم الأعراض اللي بتواجهك"),
      description:
        t("اكتشف مخاوفك الصحية من خلال تجربة فحص أعراض مدعومة بالذكاء الاصطناعي، صُممت لمساعدتك على فهم الخطوات التالية المحتملة."),
      href: "/symptom-checker",
      label: t("اكتشف فحص الأعراض"),
    },
    {
      icon: Microscope,
      title: t("اكتشف التقييمات الصحية"),
      description:
        t("استخدم أدوات بالذكاء الاصطناعي لتحليل بعض الصور الطبية ومعلومات التحاليل، بهدف دعم الفحص الأولي وزيادة الوعي الصحي."),
      href: "/lab-assessments",
      label: t("اكتشف التقييمات"),
    },
    {
      icon: ShoppingBag,
      title: t("اكتشف خدمات الصيدليات"),
      description:
        t("تصفح منتجات الصيدليات، وقارن العروض المتاحة، واستفد من الخدمات الصيدلانية من خلال تجربة متكاملة متكاملة."),
      href: "/pharmacy",
      label: t("تصفّح الصيدليات"),
    },
  ]

  const team = [
    {
      name: "Farida Elselmy",
      role: t("تطوير البرمجيات"),
      initials: "FE",
    },
    {
      name: "Nouran Yasser",
      role: t("هندسة التعلم العميق"),
      initials: "NY",
    },
    {
      name: "Sara Aiman",
      role: t("هندسة البرمجيات"),
      initials: "SA",
    },
    {
      name: "Nour Elhadidy",
      role: t("هندسة التعلم العميق"),
      initials: "NE",
    },
  ]

  const journey = [
    {
      number: "01",
      title: t("فهم التحدي"),
      description:
        t("المعلومات الصحية موجودة في كل مكان، لكن مش دايمًا سهل تلاقي معلومة واضحة وموثوقة ومناسبة لاحتياجك."),
      icon: Lightbulb,
    },
    {
      number: "02",
      title: t("التطوير باستخدام الذكاء الاصطناعي"),
      description:
        t("بنجمع بين الذكاء الاصطناعي وهندسة البرمجيات وفهم احتياجات الرعاية الصحية، علشان نخلي المعلومات أسهل في الاستكشاف والفهم."),
      icon: Brain,
    },
    {
      number: "03",
      title: t("ربط الخدمات الصحية"),
      description:
        t("ShifAI بيجمع أدوات الفحص المدعومة بالذكاء الاصطناعي مع خدمات الصيدليات، علشان يساعدك تنتقل من مجرد التساؤل لخطوات صحية أوعى."),
      icon: HeartPulse,
    },
  ]

  return (
    <div className="flex min-h-screen flex-col bg-white text-secondary">
      {/* Top bar */}
      <div className="bg-primary py-2">
        <div className="container mx-auto flex flex-col items-center justify-between gap-2 px-4 text-sm text-white sm:flex-row">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4" />
            <span>{t("ShifAI — بنقرّب خدمات الرعاية الصحية ليك بالتكنولوجيا الذكية")}</span>
          </div>

          <div className="flex items-center gap-5">
            <Link href="/about" className="transition hover:underline">
              {t("عن ShifAI")}
            </Link>
            <Link href="/contact" className="transition hover:underline">
              {t("كلمنا")}
            </Link>
          </div>
        </div>
      </div>

      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-gray-200 bg-white">
        <div className="container mx-auto flex items-center justify-between px-4 py-4">
          <Link href="/" aria-label={t("الصفحة الرئيسية لـ ShifAI")}>
            <Logo />
          </Link>

          <nav className="hidden items-center gap-8 md:flex">
            <Link
              href="/"
              className="font-medium text-secondary transition-colors hover:text-primary"
            >
              {t("الرئيسية")}
            </Link>
            <Link
              href="/symptom-checker"
              className="font-medium text-secondary transition-colors hover:text-primary"
            >
              {t("التقييمات الصحية")}
            </Link>
            <Link
              href="/pharmacy"
              className="font-medium text-secondary transition-colors hover:text-primary"
            >
              {t("الصيدليات")}
            </Link>
            <Link
              href="/services"
              className="font-medium text-secondary transition-colors hover:text-primary"
            >
              {t("خدماتنا")}
            </Link>
            <Link
              href="/about"
              className="font-semibold text-primary"
            >
              {t("عن ShifAI")}
            </Link>
          </nav>

          <div className="flex items-center gap-3">
            <AuthStateHandler />
            <Link href="/symptom-checker">
              <Button size="sm" className="hidden sm:inline-flex">
                {t("ابدأ دلوقتي")}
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
                {t("حكايتنا مع ShifAI")}
              </div>

              <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
                {t("الرعاية الصحية ممكن تكون معقدة.")}
                <span className="mt-2 block text-primary">
                  {t("بس فهمها مش لازم يكون صعب.")}
                </span>
              </h1>

              <p className="mt-6 max-w-xl text-base leading-8 text-gray-200 sm:text-lg">
                {t("بدأنا ShifAI بفكرة بسيطة: نخلي المعلومات الصحية أسهل في الفهم، والوصول للخدمات الصحية أبسط. ومن خلال الجمع بين الأدوات المدعومة بالذكاء الاصطناعي وخدمات الصيدليات، بنسعى نقدّم تجربة صحية مترابطة وأسهل في الاستخدام.")}
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link href="/symptom-checker">
                  <Button size="lg" className="w-full sm:w-auto">
                    {t("اكتشف ShifAI")}
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
                </Link>

                <Link href="/pharmacy">
                  <Button
                    size="lg"
                    variant="outline"
                    className="w-full border-white/30 bg-white/5 text-white hover:bg-white/10 hover:text-white sm:w-auto"
                  >
                    {t("اكتشف خدمات الصيدليات")}
                    <ShoppingBag className="ml-2 h-4 w-4" />
                  </Button>
                </Link>
              </div>

              <div className="mt-10 flex flex-wrap gap-x-6 gap-y-3 border-t border-white/15 pt-6 text-sm text-gray-200">
                <span className="flex items-center gap-2">
                  <Brain className="h-4 w-4 text-primary" />
                  {t("أدوات بالذكاء الاصطناعي")}
                </span>
                <span className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-primary" />
                  {t("تكنولوجيا بمسؤولية")}
                </span>
                <span className="flex items-center gap-2">
                  <ShoppingBag className="h-4 w-4 text-primary" />
                  {t("خدمات الصيدليات")}
                </span>
              </div>
            </div>

            {/* ShifAI journey visual */}
            <div className="mx-auto w-full max-w-lg">
              <div className="rounded-3xl border border-white/15 bg-white/[0.07] p-6 shadow-2xl backdrop-blur-sm sm:p-8">
                <div className="flex items-center justify-between border-b border-white/15 pb-5">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-widest text-gray-300">
                      {t("تجربة ShifAI")}
                    </p>
                    <h2 className="mt-2 text-xl font-bold">
                      {t("رحلة صحية متكاملة")}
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
                      title: t("افهم"),
                      description: t("اكتشف الأعراض والمخاوف الصحية"),
                    },
                    {
                      icon: Brain,
                      title: t("اكتشف"),
                      description: t("استفيد من أدوات الفحص بالذكاء الاصطناعي"),
                    },
                    {
                      icon: ShoppingBag,
                      title: t("وصّل للخدمات"),
                      description: t("اكتشف منتجات وخدمات الصيدليات"),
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
                      {t("المنصة بتساعدك تفهم معلوماتك الصحية وتاخد قرارات أوعى، لكنها مش بديل عن استشارة الطبيب أو المتخصص.")}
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
                {t("إيه اللي خلانا نبدأ؟")}
              </span>

              <h2 className="mt-4 text-3xl font-bold tracking-tight text-secondary sm:text-4xl">
                {t("رحلتنا بدأت بسؤال بسيط:")}
                <span className="block text-primary">
                  {t("ماذا لو خلّينا الرعاية الصحية أبسط وأسهل؟")}
                </span>
              </h2>

              <p className="mt-5 leading-8 text-gray-600">
                {t("لما تقلق على صحتك، ممكن تلاقي نفسك بتدور في مواقع كتير، وبتقابل مصطلحات طبية مش واضحة ومعلومات متضاربة، ومش عارف تبدأ منين أو إيه الخطوة الجاية. وحتى اختيار المنتج الصيدلي المناسب ممكن يكون تحدي لوحده.")}
              </p>
            </div>

            <div className="grid items-center gap-12 lg:grid-cols-2">
              <div className="rounded-3xl bg-muted p-6 sm:p-9">
                <div className="grid grid-cols-2 gap-4">
                  {[
                    {
                      icon: Activity,
                      title: t("أسئلتك الصحية"),
                      description: t("معلومات أوضح وأسهل في الوصول والفهم"),
                    },
                    {
                      icon: Brain,
                      title: t("الذكاء الاصطناعي"),
                      description: t("تبسيط البيانات وتحويلها لمعلومات مفيدة"),
                    },
                    {
                      icon: ShoppingBag,
                      title: t("خدمات الصيدليات"),
                      description: t("تسهيل الوصول للخدمات الصيدلانية"),
                    },
                    {
                      icon: Sparkles,
                      title: t("تجربة متكاملة"),
                      description: t("رحلة صحية أسهل وأكثر ترابطًا"),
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
                  {t("حكايتنا")}
                </div>

                <h3 className="text-3xl font-bold leading-tight tracking-tight text-secondary">
                  {t("ShifAI مش مجرد منصة صحية.")}
                  <span className="block text-primary">
                    {t("إحنا بنقدّم طريقة أبسط للتعامل مع احتياجاتك الصحية.")}
                  </span>
                </h3>

                <div className="mt-6 space-y-4 leading-8 text-gray-600">
                  <p>
                    {t("بدأ ShifAI من إيماننا إن التكنولوجيا تقدر تقرّب المعلومات الصحية من الناس اللي محتاجينها. وبدل ما تضطر تتنقل بين خدمات ومنصات مختلفة، هدفنا نجمع الأدوات والخدمات المفيدة في مكان واحد.")}
                  </p>
                  <p>
                    {t("بنجمع في ShifAI بين الذكاء الاصطناعي وهندسة البرمجيات، مع التركيز على احتياجات الرعاية الصحية الفعلية. من استكشاف الأعراض والتقييمات المدعومة بالذكاء الاصطناعي، لحد الوصول لخدمات الصيدليات، صممنا كل جزء علشان تكون تجربتك أوضح وأسهل.")}
                  </p>
                  <p>
                    {t("وبنطوّر المنصة باستمرار بهدف واحد: إن التكنولوجيا تكون جزء مفيد من رحلتك الصحية، مع التأكيد دايمًا إن الإنسان والرعاية الطبية المتخصصة هم الأساس.")}
                  </p>
                </div>

                <Link
                  href="/services"
                  className="mt-7 inline-flex items-center gap-2 font-semibold text-primary transition hover:gap-3"
                >
                  {t("اعرف أكتر عن خدمات ShifAI")}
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
                {t("رحلتنا")}
              </span>
              <h2 className="mt-4 text-3xl font-bold tracking-tight text-secondary sm:text-4xl">
                {t("من تحدي في الرعاية الصحية")}
                <span className="block text-primary">
                  {t("لحل متكامل.")}
                </span>
              </h2>
              <p className="mt-5 leading-7 text-gray-600">
                {t("بنبدأ بتحديد مشكلة حقيقية، ونستخدم التكنولوجيا بشكل مسؤول، ونطوّر حلول تساعد في إحداث فرق فعلي.")}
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
                {t("إيه الخدمات اللي بنقدّمها؟")}
              </span>
              <h2 className="mt-4 text-3xl font-bold tracking-tight text-secondary sm:text-4xl">
                {t("تلات طرق ShifAI بيقرّب بيها خدمات الرعاية الصحية ليك.")}
              </h2>
              <p className="mt-5 leading-7 text-gray-600">
                {t("أدوات متنوعة وتجربة متكاملة متكاملة، صُممت لتسهيل استكشاف")}
                {t("خدمات الرعاية الصحية والوصول إليها.")}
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
                  {t("إيه اللي بيحرّكنا؟")}
                </span>

                <h2 className="mt-4 text-3xl font-bold tracking-tight text-secondary sm:text-4xl">
                  {t("رسالتنا أكبر من مجرد تكنولوجيا.")}
                </h2>

                <p className="mt-6 leading-8 text-gray-600">
                  {t("هدفنا نخلي الوصول للمعلومات الصحية وفهمها أسهل، ونوفّر خدمات صحية رقمية تكون متاحة لعدد أكبر من الناس. كل ميزة بنطوّرها لازم يكون ليها هدف واضح، وتقدّم المعلومة ببساطة، وتساعدك تاخد قرارات أوعى من غير لخبطة.")}
                </p>

                <div className="mt-8 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
                  <div className="flex items-start gap-3">
                    <Eye className="mt-1 h-5 w-5 shrink-0 text-primary" />
                    <div>
                      <p className="font-bold text-secondary">{t("رؤيتنا")}</p>
                      <p className="mt-1 text-sm leading-6 text-gray-600">
                        {t("تجربة صحية بتجمع بين المعلومات المفيدة، والتكنولوجيا الذكية، والخدمات اللي تقدر توصل لها بسهولة.")}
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
                {t("الفريق اللي ورا ShifAI")}
              </span>
              <h2 className="mt-4 text-3xl font-bold tracking-tight text-secondary sm:text-4xl">
                {t("فريق مؤمن إن التكنولوجيا تقدر تعمل فرق حقيقي.")}
              </h2>
              <p className="mt-5 leading-7 text-gray-600">
                {t("فريقنا بيجمع خبرات تطوير البرمجيات وهندسة الذكاء الاصطناعي علشان نحوّل فكرة طموحة لمنصة عملية تخدم الرعاية الصحية.")}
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
              {t("خبرات مختلفة، وهدف واحد: نخلي تكنولوجيا الرعاية الصحية أكثر فائدة.")}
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
                  {t("الابتكار لازم يكون مسؤول.")}
                </h2>

                <p className="mt-3 text-sm leading-7 text-gray-600 sm:text-base">
                  {t("أدوات ShifAI المدعومة بالذكاء الاصطناعي هدفها المساعدة في الفحص الأولي وتوفير معلومات صحية. لكنها لا تغني عن استشارة طبيب أو متخصص مؤهل، ونتائجها لا تُعتبر تشخيصًا طبيًا أو توصية بالعلاج. لازم ترجع دائمًا لمتخصص رعاية صحية مرخّص بخصوص أي مخاوف صحية أو قرارات طبية.")}
                </p>

                <Link
                  href="/disclaimer"
                  className="mt-5 inline-flex items-center gap-2 text-sm font-bold text-primary hover:underline"
                >
                  {t("اقرأ إخلاء المسؤولية الطبية")}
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
              {t("رحلتك الصحية تستاهل")}
              <span className="block text-primary">
                {t("بداية أذكى.")}
              </span>
            </h2>

            <p className="mx-auto mt-6 max-w-2xl leading-8 text-gray-200">
              {t("اكتشف الأدوات الصحية المدعومة بالذكاء الاصطناعي، واكتشف")}
              {t("خدمات الصيدليات، واستمتع بتجربة رعاية صحية أكثر ترابطًا")}
              {t("وتكاملًا مع ShifAI.")}
            </p>

            <div className="mt-9 flex flex-col justify-center gap-3 sm:flex-row">
              <Link href="/symptom-checker">
                <Button size="lg" className="h-12 rounded-full px-8">
                  {t("ابدأ رحلتك")}
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>

              <Link href="/pharmacy">
                <Button
                  size="lg"
                  variant="outline"
                  className="h-12 rounded-full border-white/30 bg-white/5 px-8 text-white hover:bg-white/10 hover:text-white"
                >
                  {t("اكتشف الصيدليات")}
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
                {t("بنجمع بين الأدوات الصحية المدعومة بالذكاء الاصطناعي وخدمات الصيدليات، علشان نقدّم تجربة رعاية صحية أكثر ترابطًا.")}
              </p>

              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-2 text-xs text-gray-300">
                <Heart className="h-3.5 w-3.5 text-primary" />
                {t("تكنولوجيا في خدمة الإنسان")}
              </div>
            </div>

            <div>
              <h3 className="mb-4 font-bold">{t("اكتشف")}</h3>
              <ul className="space-y-3 text-sm text-gray-300">
                <li><Link href="/" className="transition hover:text-white">{t("الرئيسية")}</Link></li>
                <li><Link href="/symptom-checker" className="transition hover:text-white">{t("فحص الأعراض")}</Link></li>
                <li><Link href="/x-ray" className="transition hover:text-white">{t("تحليل الأشعة")}</Link></li>
                <li><Link href="/lab-assessments" className="transition hover:text-white">{t("تقييمات التحاليل")}</Link></li>
                <li><Link href="/pharmacy" className="transition hover:text-white">{t("الصيدليات")}</Link></li>
              </ul>
            </div>

            <div>
              <h3 className="mb-4 font-bold">{t("عن الشركة")}</h3>
              <ul className="space-y-3 text-sm text-gray-300">
                <li><Link href="/about" className="transition hover:text-white">{t("عن ShifAI")}</Link></li>
                <li><Link href="/services" className="transition hover:text-white">{t("خدماتنا")}</Link></li>
                <li><Link href="/contact" className="transition hover:text-white">{t("كلمنا")}</Link></li>
                <li><Link href="/login" className="transition hover:text-white">{t("حساب المريض")}</Link></li>
              </ul>
            </div>

            <div>
              <h3 className="mb-4 font-bold">{t("معلومات تهمك")}</h3>
              <ul className="space-y-3 text-sm text-gray-300">
                <li><Link href="/privacy" className="transition hover:text-white">{t("سياسة الخصوصية")}</Link></li>
                <li><Link href="/terms" className="transition hover:text-white">{t("شروط الاستخدام")}</Link></li>
                <li><Link href="/disclaimer" className="transition hover:text-white">{t("إخلاء المسؤولية الطبية")}</Link></li>
                <li><Link href="/accessibility" className="transition hover:text-white">{t("إمكانية الوصول")}</Link></li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col gap-5 border-t border-white/15 pt-7 md:flex-row md:items-center md:justify-between">
            <p className="text-xs text-gray-400">
              © {new Date().getFullYear()} ShifAI. {t("جميع الحقوق محفوظة.")}
            </p>

            <p className="max-w-2xl text-xs leading-6 text-gray-400 md:text-right">
              {t("ShifAI بيقدّم أدوات للفحص الأولي ومعلومات صحية مدعومة بالذكاء الاصطناعي. الخدمات دي مش بديل عن استشارة الطبيب أو التشخيص أو العلاج. احرص دايمًا على الرجوع لمتخصص رعاية صحية مؤهل.")}
            </p>
          </div>
        </div>
      </footer>
    </div>
  )
}