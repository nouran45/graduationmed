"use client"

import { AlertTriangle, CheckCircle2, Lock, Sun } from "lucide-react"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ImageUpload } from "@/components/image-upload"
import { SiteHeader } from "@/components/site-header"
import { PageHero } from "@/components/page-hero"

const PHOTO_TIPS = [
  "Use natural or bright, even lighting",
  "Keep the area in sharp focus, 10–20 cm away",
  "Include a small amount of surrounding skin",
  "Avoid filters, heavy shadows, and flash glare",
  "Remove creams or makeup from the area if possible",
]

export default function SkinCheckerPage() {
  return (
    <div className="min-h-screen bg-muted/40">
      <SiteHeader activeHref="/skin-checker" />

      <PageHero
        crumbs={[{ label: "Home", href: "/" }, { label: "Skin Assessment" }]}
        badge="AI-assisted dermatology screening"
        title="Skin Condition Assessment"
        description="Upload a clear photo for a preliminary screening. Every image is validated for quality and integrity before analysis, so the result you receive is based on reliable input."
        highlights={["Upload a photo", "Automated screening", "Review your result"]}
      />

      <main className="container mx-auto max-w-6xl px-4 py-10">
        <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
          {/* Upload */}
          <Card className="overflow-hidden rounded-2xl border shadow-sm">
            <CardHeader className="border-b bg-muted/30">
              <CardTitle className="text-lg text-secondary">Upload your photo</CardTitle>
              <CardDescription>
                Accepted formats: JPG and PNG. Your image is used only to generate this assessment.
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
                  <h2 className="font-semibold text-secondary">For the best results</h2>
                </div>

                <ul className="mt-4 space-y-2.5">
                  {PHOTO_TIPS.map((tip) => (
                    <li key={tip} className="flex gap-2.5 text-sm leading-5 text-gray-600">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                      {tip}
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
                  <h2 className="font-semibold text-secondary">Your privacy</h2>
                </div>
                <p className="mt-3 text-sm leading-6 text-gray-600">
                  Images are transmitted securely and stored privately in your account. They are never
                  shared publicly.
                </p>
              </CardContent>
            </Card>

            <div role="note" className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
              <div className="flex gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                <div>
                  <p className="text-sm font-semibold text-amber-900">When to seek urgent care</p>
                  <p className="mt-1 text-sm leading-5 text-amber-800">
                    If a skin change is bleeding, spreading quickly, very painful, or accompanied by
                    fever or difficulty breathing, contact a healthcare professional or emergency
                    services immediately instead of using this tool.
                  </p>
                </div>
              </div>
            </div>
          </aside>
        </div>

        <p className="mx-auto mt-10 max-w-3xl text-center text-xs leading-5 text-gray-500">
          <strong className="font-semibold text-gray-600">Medical disclaimer:</strong> This tool
          provides a preliminary screening for informational purposes only. It is not a substitute for
          professional medical advice, diagnosis, or treatment. Always consult a qualified healthcare
          professional about any concerns with your skin.
        </p>
      </main>
    </div>
  )
}