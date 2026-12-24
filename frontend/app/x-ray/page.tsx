
"use client"

import { useState, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import {
  AlertTriangle,
  Bone,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Lock,
  Scan,
  ShieldCheck,
  Sun,
  Upload,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { SiteHeader } from "@/components/site-header"
import { PageHero } from "@/components/page-hero"
import {
  XRayPredictor,
  type XRayPredictionResult,
} from "@/components/x-ray-predictor"
import { useLanguage } from "@/lib/i18n"

const inputClass =
  "w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-secondary shadow-sm outline-none transition placeholder:text-gray-400 focus:border-primary focus:ring-4 focus:ring-primary/10"

const STEPS = [
  "Upload X-ray",
  "Clinical information",
]

const IMAGE_TIPS = [
  "Use a clear, high-resolution image of the affected area",
  "Make sure the whole region of interest is visible",
  "Use the original X-ray file when possible",
  "Avoid blurry, cropped, or strongly reflected images",
  "Review the image and confirm it is for the requested injury area",
]

const INJURY_LOCATIONS = [
  { value: "wrist", label: "Wrist" },
  { value: "hand", label: "Hand" },
  { value: "arm", label: "Arm" },
  { value: "elbow", label: "Elbow" },
  { value: "shoulder", label: "Shoulder" },
  { value: "rib", label: "Ribs" },
  { value: "hip", label: "Hip" },
  { value: "leg", label: "Leg" },
  { value: "ankle", label: "Ankle" },
  { value: "foot", label: "Foot" },
  { value: "other", label: "Other location" },
]

const PAIN_LEVELS = [
  { value: "mild", label: "Mild" },
  { value: "moderate", label: "Moderate" },
  { value: "severe", label: "Severe" },
]

const SWELLING_OPTIONS = [
  { value: "yes", label: "Yes (X-ray)" },
  { value: "no", label: "No (X-ray)" },
  { value: "unknown", label: "Not sure (X-ray)" },
]

const INJURY_CAUSES = [
  { value: "fall", label: "Fall" },
  { value: "sports", label: "Sports injury" },
  { value: "accident", label: "Accident" },
  { value: "direct_impact", label: "Direct impact" },
  { value: "unknown", label: "Unknown cause" },
]

interface InjuryInformation {
  location: string
  painLevel: string
  swelling: string
  mechanism: string
  symptoms: string
}

function SideCard({
  icon,
  title,
  children,
}: {
  icon: ReactNode
  title: string
  children: ReactNode
}) {
  return (
    <Card className="rounded-2xl border border-gray-100 shadow-sm">
      <CardContent className="p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            {icon}
          </div>
          <h2 className="font-bold text-secondary">{title}</h2>
        </div>
        <div className="mt-4">{children}</div>
      </CardContent>
    </Card>
  )
}

function SelectField({
  id,
  label,
  placeholder,
  options,
  value,
  onChange,
}: {
  id: string
  label: string
  placeholder: string
  options: { value: string; label: string }[]
  value: string
  onChange: (value: string) => void
}) {
  const { t } = useLanguage()
  return (
    <div className="space-y-2">
      <label
        htmlFor={id}
        className="block text-sm font-semibold text-secondary"
      >
        {t(label)}
      </label>

      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={inputClass}
      >
        <option value="">{t(placeholder)}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {t(option.label)}
          </option>
        ))}
      </select>
    </div>
  )
}

export default function XRayPrediction() {
  const { t } = useLanguage()
  const router = useRouter()

  const [step, setStep] = useState(1)
  const [image, setImage] = useState<string | null>(null)
  const [prediction, setPrediction] =
    useState<XRayPredictionResult | null>(null)

  const [injuryInfo, setInjuryInfo] = useState<InjuryInformation>({
    location: "",
    painLevel: "",
    swelling: "",
    mechanism: "",
    symptoms: "",
  })

  const [formError, setFormError] = useState("")

  const progress = step * 50

  const updateField = (
    field: keyof InjuryInformation,
    value: string
  ) => {
    setInjuryInfo((current) => ({
      ...current,
      [field]: value,
    }))
  }

  const handleNext = () => {
    setFormError("")

    if (step === 1) {
      if (!image || !prediction) {
        setFormError(
          t("Upload an X-ray image and wait for analysis to complete before continuing.")
        )
        return
      }

      setStep(2)
      return
    }

    if (!injuryInfo.location || !injuryInfo.painLevel) {
      setFormError(
        t("Please select the injury location and pain level to continue.")
      )
      return
    }

    try {
      sessionStorage.setItem(
        "xrayResults",
        JSON.stringify({
          ...prediction,
          uploadedImage: image,
          injuryInformation: injuryInfo,
          completedAt: new Date().toISOString(),
        })
      )

      router.push("/x-ray/results")
    } catch {
      setFormError(
        t("We could not save your data. Please try again.")
      )
    }
  }

  const handleBack = () => {
    setFormError("")
    if (step > 1) setStep(step - 1)
  }

  const handlePredictionComplete = (
    result: XRayPredictionResult
  ) => {
    setPrediction(result)
    setFormError("")
  }

  const handleImageUpload = (
    _file: File,
    previewUrl: string
  ) => {
    setImage(previewUrl)
    setPrediction(null)
    setFormError("")
  }

  return (
    <div className="min-h-screen bg-muted/40">
      <SiteHeader activeHref="/x-ray" />

      <PageHero
        crumbs={[
          { label: "Home", href: "/" },
          { label: "X-ray Analysis" },
        ]}
        badge="AI-assisted fracture screening"
        title="X-ray Fracture Detection"
        description="Upload an X-ray image for an initial fracture assessment. After analysis, add injury details and symptoms to review the result more clearly."
        highlights={[
          "Upload X-ray",
          "Initial image analysis",
          "Review result",
        ]}
      />

      <main className="container mx-auto max-w-6xl px-4 py-8 sm:py-10">
        <div className="grid items-start gap-6 lg:grid-cols-[1.6fr_1fr]">
          <div className="min-w-0 space-y-6">
            {/* Progress */}
            <Card className="rounded-2xl border shadow-sm">
              <CardContent className="p-5 sm:p-6">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-secondary">
                      {t("Step {current} of {total}", { current: step, total: 2 })}
                    </p>
                    <p className="mt-1 text-xs text-gray-500">
                      {step === 1
                        ? t("Start by uploading an X-ray image")
                        : t("Add injury details")}
                    </p>
                  </div>

                  <span className="text-sm font-semibold text-primary">
                    {progress}% {t("Complete")}
                  </span>
                </div>

                <div
                  className="h-2 overflow-hidden rounded-full bg-gray-100"
                  role="progressbar"
                  aria-valuenow={progress}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div
                    className="h-full rounded-full bg-primary transition-all duration-300"
                    style={{ width: `${progress}%` }}
                  />
                </div>

                <ol className="mt-5 grid grid-cols-2 gap-3">
                  {STEPS.map((label, index) => {
                    const number = index + 1
                    const done = step > number
                    const current = step === number

                    return (
                      <li
                        key={label}
                        className="flex min-w-0 items-center gap-2"
                      >
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold ${done || current
                              ? "bg-primary text-white"
                              : "bg-gray-100 text-gray-500"
                            }`}
                        >
                          {done ? (
                            <Check className="h-4 w-4" />
                          ) : (
                            number
                          )}
                        </span>

                        <span
                          className={`text-xs sm:text-sm ${current
                              ? "font-bold text-secondary"
                              : "text-gray-500"
                            }`}
                        >
                          {t(label)}
                        </span>
                      </li>
                    )
                  })}
                </ol>
              </CardContent>
            </Card>

            {/* Main form */}
            <Card className="overflow-hidden rounded-2xl border shadow-sm">
              <CardContent className="p-5 sm:p-7">
                <div className="mb-6 flex items-start gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10">
                    {step === 1 ? (
                      <Scan className="h-6 w-6 text-primary" />
                    ) : (
                      <ClipboardList className="h-6 w-6 text-primary" />
                    )}
                  </div>

                  <div className="min-w-0">
                    <h2 className="text-lg font-bold text-secondary">
                      {step === 1
                        ? t("Upload X-ray")
                        : t("Tell us about the injury")}
                    </h2>

                    <p className="mt-1 text-sm leading-6 text-gray-500">
                      {step === 1
                        ? t("Choose a clear X-ray image, then start the preliminary analysis.")
                        : t("This information adds context to the assessment, but it does not replace a medical examination.")}
                    </p>
                  </div>
                </div>

                {step === 1 && (
                  <div className="space-y-5">
                    <XRayPredictor
                      onPredictionComplete={handlePredictionComplete}
                      onImageUpload={handleImageUpload}
                      compact
                    />

                    {prediction && (
                      <div className="flex items-start gap-3 rounded-xl border border-green-200 bg-green-50 p-4">
                        <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-green-700" />
                        <div>
                          <p className="text-sm font-semibold text-green-800">
                            {t("Analysis completed successfully")}
                          </p>
                          <p className="mt-1 text-xs leading-5 text-green-700">
                            {t("You can now continue to the next step and add injury details.")}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {step === 2 && (
                  <div className="space-y-6">
                    <div className="rounded-xl border border-blue-100 bg-blue-50 p-4">
                      <div className="flex items-start gap-2">
                        <InfoIcon />
                        <p className="text-sm leading-6 text-blue-900">
                          {t("Answer the questions you can. This information helps explain the injury circumstances and is not used alone to confirm a fracture.")}
                        </p>
                      </div>
                    </div>

                    <div className="grid gap-5 sm:grid-cols-2">
                      <SelectField
                        id="injury-location"
                        label="Injury location"
                        placeholder="Select location"
                        options={INJURY_LOCATIONS}
                        value={injuryInfo.location}
                        onChange={(value) =>
                          updateField("location", value)
                        }
                      />

                      <SelectField
                        id="pain-level"
                        label="Pain level"
                        placeholder="Select level"
                        options={PAIN_LEVELS}
                        value={injuryInfo.painLevel}
                        onChange={(value) =>
                          updateField("painLevel", value)
                        }
                      />

                      <SelectField
                        id="swelling"
                        label="Is there swelling?"
                        placeholder="Select an answer"
                        options={SWELLING_OPTIONS}
                        value={injuryInfo.swelling}
                        onChange={(value) =>
                          updateField("swelling", value)
                        }
                      />

                      <SelectField
                        id="mechanism"
                        label="Mechanism of injury"
                        placeholder="Select type"
                        options={INJURY_CAUSES}
                        value={injuryInfo.mechanism}
                        onChange={(value) =>
                          updateField("mechanism", value)
                        }
                      />
                    </div>

                    <div className="space-y-2">
                      <label
                        htmlFor="symptoms"
                        className="block text-sm font-semibold text-secondary"
                      >
                        {t("Additional symptoms or details")}
                        <span className="mr-1 font-normal text-gray-400">
                          ({t("Optional")})
                        </span>
                      </label>

                      <textarea
                        id="symptoms"
                        value={injuryInfo.symptoms}
                        onChange={(event) =>
                          updateField("symptoms", event.target.value)
                        }
                        rows={4}
                        maxLength={1000}
                        className={`${inputClass} min-h-28 resize-y`}
                        placeholder={t("For example: bruising, difficulty moving, or pain that increases with movement...")}
                      />

                      <p className="text-xs text-gray-400">
                        {t("Add any other details you would like to include.")}
                      </p>
                    </div>

                    <div className="flex items-start gap-3 rounded-xl border border-gray-200 bg-gray-50 p-4">
                      <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                      <p className="text-xs leading-6 text-gray-600">
                        {t("The information added here helps document the assessment details. If you have severe pain or concerning symptoms, seek medical help immediately instead of waiting for the platform result.")}
                      </p>
                    </div>
                  </div>
                )}

                {formError && (
                  <div
                    role="alert"
                    className="mt-5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm leading-6 text-red-800"
                  >
                    {formError}
                  </div>
                )}

                {/* Navigation */}
                <div className="mt-8 flex items-center justify-between gap-3 border-t border-gray-100 pt-6">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleBack}
                    disabled={step === 1}
                    className="min-w-28"
                  >
                    <ChevronRight className="ml-2 h-4 w-4" />
                    {t("Back")}
                  </Button>

                  <Button
                    type="button"
                    onClick={handleNext}
                    disabled={step === 1 && (!image || !prediction)}
                    className="min-w-36"
                  >
                    {step === 2 ? t("View result") : t("Continue")}
                    <ChevronLeft className="mr-2 h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Sidebar */}
          <aside className="space-y-5">
            <SideCard
              icon={<Sun className="h-5 w-5" />}
              title={t("How to get a clear image")}
            >
              <ul className="space-y-3">
                {IMAGE_TIPS.map((tip) => (
                  <li
                    key={tip}
                    className="flex items-start gap-2.5 text-sm leading-6 text-gray-600"
                  >
                    <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-primary" />
                    <span>{t(tip)}</span>
                  </li>
                ))}
              </ul>

              {image && (
                <div className="mt-5 overflow-hidden rounded-xl border bg-gray-50">
                  <img
                    src={image}
                    alt={t("X-ray preview")}
                    className="max-h-48 w-full object-contain"
                  />
                  <p className="border-t bg-white px-3 py-2 text-center text-xs text-gray-500">
                    {t("Selected X-ray image")}
                  </p>
                </div>
              )}
            </SideCard>

            <SideCard
              icon={<Bone className="h-5 w-5" />}
              title={t("About X-ray assessment")}
            >
              <div className="space-y-3 text-sm leading-7 text-gray-600">
                <p>
                  {t("The tool uses AI to analyze the X-ray and look for indicators that may be associated with a bone fracture.")}
                </p>
                <p>
                  {t("The analysis provides a preliminary assessment to help understand the findings, but it does not replace a radiologist's reading or clinical examination.")}
                </p>
              </div>
            </SideCard>

            <SideCard
              icon={<Lock className="h-5 w-5" />}
              title={t("Your data privacy")}
            >
              <p className="text-sm leading-7 text-gray-600">
                {t("We use the X-ray and information you enter to perform the requested assessment. Avoid uploading images that visibly contain personal data unless it is necessary for the examination.")}
              </p>
            </SideCard>

            <div
              role="note"
              className="rounded-2xl border border-amber-200 bg-amber-50 p-5"
            >
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />

                <div>
                  <h3 className="text-sm font-bold text-amber-900">
                    {t("When should you seek immediate medical help?")}
                  </h3>

                  <p className="mt-2 text-sm leading-6 text-amber-800">
                    {t("If there is severe pain, visible deformity, an open wound, numbness, coldness, or a change in limb color, seek urgent medical care. Do not wait for the AI analysis result.")}
                  </p>
                </div>
              </div>
            </div>
          </aside>
        </div>

        <div className="mx-auto mt-8 max-w-3xl rounded-2xl border border-gray-200 bg-white p-5 text-center">
          <p className="text-xs leading-6 text-gray-500">
            {t("This assessment provides health insights and does not replace professional medical advice.")}
          </p>
        </div>
      </main>
    </div>
  )
}

function InfoIcon() {
  return (
    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-700">
      i
    </span>
  )
}
