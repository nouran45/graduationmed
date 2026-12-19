"use client"

import Image from "next/image"
import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { motion, useReducedMotion } from "framer-motion"
import { ArrowRight, ClipboardList, LayoutDashboard, ShoppingBag } from "lucide-react"

import MediPet, { type MediPose } from "@/components/patient-dashboard/MediPet"
import { getToken } from "@/lib/auth-client"
import { useLanguage } from "@/lib/i18n"

const choices = [
  {
    id: "assessment",
    tour: ["Start with Symptom Checker, or choose Heart Assessment, X-ray Analysis, Kidney Assessment, Skin Checker, or Diabetes Risk Assessment.", "ابدأ بفاحص الأعراض أو اختر تقييم القلب، تحليل الأشعة، تقييم الكلى، فحص الجلد، أو تقييم السكري."],
    href: "/health-assessments",
    icon: ClipboardList,
    label: ["Explore health assessments", "استكشف التقييمات الصحية"],
    message: ["Let’s find the right assessment for you.", "لنجد التقييم المناسب لك."],
    pose: "thinking",
  },
  {
    id: "pharmacy",
    tour: ["Browse medicines and compare prices from pharmacies.", "\u062a\u0635\u0641\u062d \u0627\u0644\u0623\u062f\u0648\u064a\u0629 \u0648\u0642\u0627\u0631\u0646 \u0627\u0644\u0623\u0633\u0639\u0627\u0631 \u0628\u064a\u0646 \u0627\u0644\u0635\u064a\u062f\u0644\u064a\u0627\u062a."],
    href: "/pharmacy",
    icon: ShoppingBag,
    label: ["Shop the pharmacy", "تسوق من الصيدلية"],
    message: ["Let’s head to the pharmacy.", "لنذهب إلى الصيدلية."],
    pose: "idle",
  },
  {
    id: "dashboard",
    tour: ["Sign in to see your saved assessments and health history.", "\u0633\u062c\u0651\u0644 \u0627\u0644\u062f\u062e\u0648\u0644 \u0644\u0639\u0631\u0636 \u062a\u0642\u064a\u064a\u0645\u0627\u062a\u0643 \u0627\u0644\u0645\u062d\u0641\u0648\u0638\u0629 \u0648\u0633\u062c\u0644\u0643 \u0627\u0644\u0635\u062d\u064a."],
    href: "/dashboard",
    icon: LayoutDashboard,
    label: ["Open my dashboard", "افتح لوحة المتابعة"],
    message: ["Your dashboard is this way.", "لوحة المتابعة من هنا."],
    pose: "thinking",
  },
] as const

type Choice = (typeof choices)[number]["id"]

export function HomeMediGuide() {
  const { language } = useLanguage()
  const prefersReducedMotion = useReducedMotion()
  const [wave, setWave] = useState(1)
  const [waving, setWaving] = useState(true)
  const [hovered, setHovered] = useState<Choice | null>(null)
  const [focused, setFocused] = useState<Choice | null>(null)
  const [signedIn, setSignedIn] = useState(false)
  const [tourStep, setTourStep] = useState<number | null>(null)
  const tourButton = useRef<HTMLButtonElement>(null)
  const locale = language === "ar" ? 1 : 0
  const activeStop = tourStep === null ? null : choices[tourStep]
  const selected = activeStop ?? choices.find((choice) => choice.id === (focused ?? hovered))

  function advanceTour() {
    setWaving(false)
    setTourStep((step) => step === null ? 0 : step + 1 === choices.length ? null : step + 1)
  }

  function skipTour() {
    setTourStep(null)
    tourButton.current?.focus()
  }

  useEffect(() => {
    setSignedIn(Boolean(getToken()))
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => setWaving(false), 1900)
    return () => window.clearTimeout(timer)
  }, [wave])

  const pose: MediPose = waving ? "welcome" : selected?.pose ?? "idle"
  const artwork = selected?.id === "assessment"
    ? locale ? "/images/medi/medi-lab-reports-ar.png" : "/images/medi/medi-lab-reports.png"
    : selected?.id === "pharmacy" ? "/images/medi/medi-with-cart.png" : null

  function sayHello() {
    setWaving(true)
    setWave((value) => value + 1)
  }

  return (
    <section aria-labelledby="medi-home-heading" className="mx-auto w-full max-w-lg rounded-[2rem] border border-white/15 bg-white/[0.07] p-5 shadow-2xl shadow-black/15 sm:p-7">
      <div className="relative grid min-h-40 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:min-h-48 sm:gap-4">
        <div className="space-y-3">
          <h2 id="medi-home-heading" className="text-xl font-bold leading-tight text-white sm:text-3xl">
            {locale ? "ماذا تريد أن تفعل اليوم؟" : "What would you like to do today?"}
          </h2>
          <p aria-live="polite" className="min-h-12 text-sm leading-relaxed text-gray-200">
            {tourStep !== null && activeStop && (
              <span className="mb-1 block text-xs font-semibold text-emerald-200">
                {locale ? `الخطوة ${tourStep + 1} من ${choices.length}` : `Step ${tourStep + 1} of ${choices.length}`}
              </span>
            )}
            {activeStop?.tour[locale] ?? selected?.message[locale] ??
              (locale ? "مرحبًا، أنا ميدي. اختر من أين نبدأ." : "Hi, I’m Medi. Pick where you’d like to start.")}
          </p>
        </div>
        <motion.div
          className="relative grid aspect-square w-28 place-items-center sm:w-40"
          initial={false}
          animate={{ x: prefersReducedMotion || !selected ? 0 : locale ? 5 : -5 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.22 }}
        >
          <button
            type="button"
            onClick={sayHello}
            aria-label={locale ? "ألقِ التحية على ميدي" : "Say hello to Medi"}
            title={locale ? "ألقِ التحية على ميدي" : "Say hello to Medi"}
            className="relative grid size-full place-items-center rounded-3xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
          >
            {artwork && !waving ? (
              <motion.span
                className="relative block size-full"
                animate={prefersReducedMotion ? { y: 0 } : { y: [0, -3, 0] }}
                transition={{ duration: prefersReducedMotion ? 0 : 4.5, repeat: prefersReducedMotion ? 0 : Infinity }}
              >
                <Image src={artwork} alt="" fill sizes="(min-width: 640px) 160px, 112px" className="object-contain" draggable={false} />
              </motion.span>
            ) : (
              <span aria-hidden="true" className="block w-full">
                <MediPet key={wave} pose={pose} size={160} />
              </span>
            )}
          </button>
          {selected?.id === "dashboard" && !waving && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -top-2 end-0 rounded-full rounded-es-sm bg-white px-2.5 py-1 text-xs font-semibold text-secondary shadow-sm sm:-top-3"
            >
              {locale ? "السجلات؟" : "history?"}
            </span>
          )}
        </motion.div>
      </div>

      <div className="mt-4 grid gap-2">
        {choices.map(({ id, href, icon: Icon, label }) => (
          <Link
            key={id}
            href={id === "dashboard" && !signedIn ? "/login" : href}
            onPointerEnter={(event) => {
              if (event.pointerType === "mouse") setHovered(id)
            }}
            onPointerLeave={() => setHovered(null)}
            onFocus={() => setFocused(id)}
            onBlur={() => setFocused(null)}
            aria-current={activeStop?.id === id ? "step" : undefined}
            className={`group flex min-h-12 items-center gap-3 rounded-xl border px-3 py-2 text-sm font-semibold text-white transition-colors hover:border-primary hover:bg-primary/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${activeStop?.id === id ? "border-emerald-300 bg-primary/25" : "border-white/15 bg-white/[0.06]"}`}
          >
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/20">
              <Icon className="size-4" aria-hidden="true" />
            </span>
            <span className="flex-1">{label[locale]}</span>
            <ArrowRight className="size-4 shrink-0 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5 rtl:rotate-180 rtl:motion-safe:group-hover:-translate-x-0.5" aria-hidden="true" />
          </Link>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {tourStep !== null && (
          <button
            type="button"
            disabled={tourStep === 0}
            onClick={() => setTourStep(tourStep - 1)}
            className="min-h-10 rounded-lg px-3 text-sm font-semibold text-white hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-40"
          >
            {locale ? "السابق" : "Back"}
          </button>
        )}
        <button
          ref={tourButton}
          type="button"
          onClick={advanceTour}
          className="min-h-10 rounded-lg border border-emerald-300/50 px-3 text-sm font-semibold text-emerald-100 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
        >
          {tourStep === null
            ? (locale ? "خذني في جولة" : "Show me around")
            : tourStep === choices.length - 1
              ? (locale ? "تم" : "Done")
              : (locale ? "التالي" : "Next")}
        </button>
        {tourStep !== null && (
          <button
            type="button"
            onClick={skipTour}
            className="min-h-10 rounded-lg px-3 text-sm text-gray-200 underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
          >
            {locale ? "تخطي الجولة" : "Skip tour"}
          </button>
        )}
      </div>
    </section>
  )
}
