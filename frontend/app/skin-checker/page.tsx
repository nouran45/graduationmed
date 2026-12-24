
"use client"

import { AlertTriangle, CheckCircle2, Lock, Sun } from "lucide-react"

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { ImageUpload } from "@/components/image-upload"
import { SiteHeader } from "@/components/site-header"
import { PageHero } from "@/components/page-hero"
import { useLanguage } from "@/lib/i18n"

const PHOTO_TIPS = [
  "Choose a place with natural or bright, clear lighting.",
  "Make sure the area is clearly visible and photograph it from about 10–20 cm away.",
  "Include a small amount of the surrounding skin in the photo.",
  "Avoid filters, strong shadows, and flash glare.",
  "If possible, remove creams or makeup from the area before taking the photo.",
]

export default function SkinCheckerPage() {
  const { t } = useLanguage()

  return (
    <div className="min-h-screen bg-muted/40">
      <SiteHeader activeHref="/skin-checker" />

      <PageHero
        crumbs={[
          { label: t("Home"), href: "/" },
          { label: t("Skin assessment") },
        ]}
        badge={t("AI-assisted skin assessment")}
        title={t("Check your skin")}
        description={t("Upload a clear photo of the area you want to assess. We will check its quality and suitability for analysis before providing a preliminary assessment based on the image.")}
        highlights={[
          t("Upload your photo easily"),
          t("Automatic image quality check"),
          t("View your assessment results"),
        ]}
      />

      <main className="container mx-auto max-w-6xl px-4 py-10">
        <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
          {/* Upload */}
          <Card className="overflow-hidden rounded-2xl border shadow-sm">
            <CardHeader className="border-b bg-muted/30">
              <CardTitle className="text-lg text-secondary">
                {t("Upload a skin photo")}
              </CardTitle>

              <CardDescription>
                {t("Upload a JPG or PNG image. We will use it for the requested assessment while protecting your privacy.")}
              </CardDescription>
            </CardHeader>

            <CardContent className="p-6">
              <ImageUpload />
            </CardContent>
          </Card>

          {/* Guidance */}
          <aside className="space-y-6">
            <Card className="rounded-2xl border shadow-sm">
              <CardContent className="p-6">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10">
                    <Sun className="h-5 w-5 text-primary" />
                  </div>

                  <h2 className="font-semibold text-secondary">
                    {t("How to get the best result")}
                  </h2>
                </div>

                <ul className="mt-4 space-y-2.5">
                  {PHOTO_TIPS.map((tip) => (
                    <li
                      key={tip}
                      className="flex gap-2.5 text-sm leading-6 text-gray-600"
                    >
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                      {t(tip)}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>

            <Card className="rounded-2xl border shadow-sm">
              <CardContent className="p-6">
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10">
                    <Lock className="h-5 w-5 text-primary" />
                  </div>

                  <h2 className="font-semibold text-secondary">
                    {t("Your privacy and data security")}
                  </h2>
                </div>

                <p className="mt-3 text-sm leading-6 text-gray-600">
                  {t("We protect the privacy of your photos and data. Images are transmitted securely and stored privately in your account; they are not publicly available or published.")}
                </p>
              </CardContent>
            </Card>

            {/* Medical Warning */}
            <div
              role="note"
              aria-label={t("Urgent medical warning")}
              className="rounded-2xl border border-amber-200 bg-amber-50 p-5"
            >
              <div className="flex gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />

                <div>
                  <p className="text-sm font-semibold text-amber-900">
                    {t("When should you seek medical help immediately?")}
                  </p>

                  <p className="mt-1 text-sm leading-6 text-amber-800">
                    {t("If you notice bleeding, rapidly spreading skin changes, severe pain, or accompanying symptoms such as fever, seek medical help immediately. If you have difficulty breathing, go to emergency care at once. Do not rely on an online assessment in these situations.")}
                  </p>
                </div>
              </div>
            </div>
          </aside>
        </div>

        {/* Medical disclaimer */}
        <p className="mx-auto mt-10 max-w-3xl text-center text-xs leading-6 text-gray-500">
          {t("For informational purposes only; not a diagnosis or a substitute for professional medical advice.")}
        </p>
      </main>
    </div>
  )
}
