
"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"


import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  ShieldCheck,
  Stethoscope,
  HeartPulse,
  Sun,
  ArrowRight,
  Droplets,
  CalendarCheck,
  Info,
  Hospital,
  Activity,
  ClipboardCheck,
  Sparkles,
} from "lucide-react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Logo } from "@/components/logo"
import { useLanguage } from "@/lib/i18n"

type ConditionDetails = {
  description: string
  symptoms: string[]
  causes: string
  riskFactors: string[]
  treatment: string
  dailyCare: string[]
  prevention: string[]
  whenToSeekHelp: string
  link: string
  category: string
}

type Prediction = {
  disease: string
  confidence: number
  hideConfidence?: boolean
  description?: string
  symptoms?: string[]
  causes?: string
  treatment?: string
  link?: string
  status?: "passed" | "review" | "blocked"
  protectionMessage?: string
  message?: string
  raw?: Record<string, unknown>
  category?: string
  riskFactors?: string[]
  dailyCare?: string[]
  prevention?: string[]
  whenToSeekHelp?: string
}

const CONDITION_DETAILS: Record<string, ConditionDetails> = {
  acne: {
    category: "Inflammatory skin condition",
    description:
      "Acne is one of the most common skin problems. It occurs when hair follicles become clogged with natural oils (sebum) and dead skin cells. It may appear on the face, chest, shoulders, or back. Its severity ranges from blackheads and whiteheads and mild pimples to deep, painful bumps.",
    symptoms: [
      "Blackheads and whiteheads.",
      "Red or inflamed pimples.",
      "Small pimples containing pus.",
      "Deep or painful lumps under the skin.",
      "Increased skin oiliness and possible scars or marks.",
    ],
    causes:
      "Acne is associated with increased oil production, clogged hair follicles, inflammation, and activity of bacteria normally present on the skin. Hormonal changes may also increase oil production.",
    riskFactors: [
      "Puberty and hormonal changes.",
      "A family history of acne.",
      "Use of certain medicines.",
      "Use of skincare products containing oils or pore-clogging ingredients.",
      "Repeated friction or pressure from helmets, masks, or clothing.",
    ],
    treatment:
      "Treatment depends on severity. A dermatologist may recommend benzoyl peroxide, topical retinoids, azelaic acid, other topical treatments, or oral medicines. Moderate and severe cases may need a treatment plan supervised by a doctor.",
    dailyCare: [
      "Wash your face gently twice daily and after sweating.",
      "Use a suitable moisturizer labeled non-comedogenic.",
      "Choose skincare products and sunscreen suitable for acne-prone skin.",
      "Avoid squeezing pimples or picking at them, as this may worsen inflammation or leave scars.",
      "Introduce acne-treatment products gradually to reduce irritation.",
      "Follow the prescribed treatment; improvement may take several weeks.",
    ],
    prevention: [
      "Maintain a gentle, regular daily skincare routine.",
      "Remove makeup before bed.",
      "Clean items that touch your face regularly, such as your phone screen.",
      "Avoid harsh scrubs and overwashing your face.",
    ],
    whenToSeekHelp:
      "Consult a dermatologist if pimples are severe, painful, leaving scars, spreading, or not improving with appropriate care. Consult a doctor before starting prescription treatments.",
    link: "https://www.mayoclinic.org/diseases-conditions/acne/symptoms-causes/syc-20368047",
  },

  rosacea: {
    category: "Chronic inflammatory skin condition",
    description:
      "Rosacea is a chronic inflammatory skin condition that usually affects the middle of the face. It may cause persistent redness, sudden flushing, small visible blood vessels, or acne-like pimples. Symptoms vary between people and may come and go.",
    symptoms: [
      "Frequent facial redness.",
      "Persistent redness, especially on the cheeks and nose.",
      "Small, visible blood vessels.",
      "Acne-like pimples.",
      "A burning or stinging sensation.",
      "Dry or irritated eyes in some people.",
    ],
    causes:
      "A single confirmed cause of rosacea has not been identified. It may be associated with genetic factors, skin inflammation, blood-vessel sensitivity, and disruption of the skin's natural protective barrier.",
    riskFactors: [
      "A family history of rosacea.",
      "Sun exposure.",
      "Heat and sudden temperature changes.",
      "Hot drinks or spicy foods in some people.",
      "Some dietary or environmental factors that vary from person to person.",
      "Use of irritating skincare products.",
    ],
    treatment:
      "There is no single definitive cure for rosacea, but symptoms can be managed. A dermatologist may prescribe topical or oral medicines or recommend laser and light therapy for some symptoms.",
    dailyCare: [
      "Use a gentle, fragrance-free cleanser and moisturizer.",
      "Apply broad-spectrum sunscreen with SPF 30 or higher every morning.",
      "Avoid rubbing the skin or using strong exfoliants.",
      "Use lukewarm water instead of very hot water.",
      "Keep notes to identify factors that worsen your symptoms.",
      "Follow the treatment plan set by your dermatologist.",
    ],
    prevention: [
      "Protect your face from direct sun exposure.",
      "Avoid factors you have noticed worsen your symptoms.",
      "Choose products designed for sensitive skin.",
      "Avoid changing skincare products frequently without need.",
    ],
    whenToSeekHelp:
      "Consult a dermatologist if facial redness persists or irritation episodes recur. Seek prompt medical evaluation if eye pain, blurred vision, severe light sensitivity, or noticeable eye irritation occurs.",
    link: "https://www.mayoclinic.org/diseases-conditions/rosacea/symptoms-causes/syc-20353815",
  },

  eczema: {
    category: "Inflammatory skin condition",
    description:
      "Eczema, especially atopic dermatitis, is a skin condition that causes dryness, itching, and inflammation. Symptoms may occur in episodes that worsen and improve. It can affect different areas of the body and is not contagious.",
    symptoms: [
      "Dry, sensitive skin.",
      "Severe or frequent itching.",
      "Red, dark, or inflamed patches.",
      "Rough or cracked skin.",
      "Thicker skin from repeated scratching.",
      "Areas with discharge or fluid in some cases.",
    ],
    causes:
      "Eczema is associated with weakness of the skin's natural protective barrier and increased inflammatory response. Genetic and environmental factors may contribute.",
    riskFactors: [
      "A personal or family history of eczema.",
      "Asthma or certain allergies.",
      "Use of scented soaps and cleansers.",
      "Dry weather and low humidity.",
      "Sweating, heat, and fabrics that irritate the skin.",
    ],
    treatment:
      "Treatment may include regular moisturizing, topical anti-inflammatory medicines prescribed by a doctor, and other treatments for more severe cases. Persistent rash or rash with signs of infection should be evaluated by a specialist.",
    dailyCare: [
      "Use a fragrance-free moisturizer regularly, especially after bathing.",
      "Keep baths short and use lukewarm water.",
      "Use gentle, fragrance-free cleansers.",
      "Avoid scratching as much as possible and keep nails short.",
      "Wear soft, cotton clothing that allows the skin to breathe.",
      "Follow the treatment plan set by your doctor.",
    ],
    prevention: [
      "Identify factors that worsen symptoms and avoid them when possible.",
      "Continue moisturizing even when symptoms improve.",
      "Use gentle laundry detergents suitable for sensitive skin.",
      "Avoid overheating and heavy sweating if they worsen symptoms.",
    ],
    whenToSeekHelp:
      "See a dermatologist if symptoms persist, are severe, affect sleep, or do not improve with appropriate care. Seek prompt medical care if redness spreads quickly, pain increases, pus appears, fever develops, or any sign of infection occurs.",
    link: "https://www.nhs.uk/conditions/atopic-eczema/",
  },

  psoriasis: {
    category: "Chronic immune-related skin condition",
    description:
      "Psoriasis is a chronic inflammatory condition in which skin cells renew faster than normal, causing them to build up and form raised, thick patches covered with scales. It is not contagious and may have periods when symptoms improve and then recur.",
    symptoms: [
      "Raised, well-defined skin patches.",
      "White or silvery scales in some skin tones.",
      "Dry or cracked skin.",
      "Itching, burning, or pain in affected areas.",
      "Changes in fingernails or toenails.",
      "Joint pain or swelling in some cases.",
    ],
    causes:
      "Psoriasis is associated with dysregulation of the immune system, which speeds up skin-cell renewal. Genetic and environmental factors may influence flare-ups or their severity.",
    riskFactors: [
      "A family history of psoriasis.",
      "Certain infections.",
      "Skin injuries or wounds.",
      "Stress.",
      "Smoking.",
      "Use of certain medicines.",
    ],
    treatment:
      "Treatment depends on the extent and severity of the condition. It may include topical treatments, light therapy, or medicines that affect the immune system, including biologic treatments selected by a specialist.",
    dailyCare: [
      "Moisturize your skin regularly to reduce dryness and cracking.",
      "Avoid forcibly removing scales or scratching affected areas.",
      "Use gentle skin cleansers.",
      "Follow the prescribed treatment even when symptoms improve.",
      "Tell your doctor if you have joint pain, stiffness, or swelling.",
    ],
    prevention: [
      "Identify factors that trigger your flare-ups.",
      "Try to avoid skin injuries when possible.",
      "Maintain regular skin moisturizing.",
      "Avoid smoking and discuss lifestyle improvements with your doctor.",
    ],
    whenToSeekHelp:
      "Consult a dermatologist when psoriasis is suspected. Seek medical evaluation if joint pain or swelling, widespread severe redness, or rapid worsening of the rash occurs.",
    link: "https://www.nhs.uk/conditions/psoriasis/",
  },

  melanoma: {
    category: "Skin lesion that may be malignant",
    description:
      "Melanoma, or melanoma skin cancer, is a type of skin cancer that begins in cells responsible for producing melanin pigment. It may arise within an existing mole or appear as a new, unusual spot. Early medical evaluation is important because melanoma can spread to other parts of the body if it is not diagnosed and treated.",
    symptoms: [
      "A new mole or change to an existing mole.",
      "Asymmetry: one side of the mole differs from the other.",
      "Irregular or poorly defined borders.",
      "More than one color within the same spot.",
      "Increasing size or changing shape over time.",
      "Itching, bleeding, or a sore that does not heal.",
    ],
    causes:
      "Melanoma occurs when changes in pigment-producing cells cause abnormal growth. Exposure to ultraviolet radiation from sunlight or tanning devices is an important risk factor, although melanoma can also occur in areas with little sun exposure.",
    riskFactors: [
      "Intense sun exposure or sunburn.",
      "Use of indoor tanning devices.",
      "A personal or family history of melanoma.",
      "Many moles or unusual-looking moles.",
      "Certain inherited factors.",
      "A weakened immune system.",
    ],
    treatment:
      "A specialist must determine treatment after clinical examination, and a skin biopsy may be needed to confirm the diagnosis. Depending on the diagnosis and stage, treatment may include surgical removal or other specialized therapies.",
    dailyCare: [
      "Arrange an in-person medical evaluation as soon as possible with a dermatologist or hospital.",
      "Do not attempt to remove, burn, freeze, or treat the spot yourself.",
      "Do not rely on the AI result to confirm or rule out melanoma.",
      "Keep a clear image of the area to monitor changes while arranging examination.",
      "Protect the area from excessive sun exposure.",
      "Follow your doctor's instructions for examination, follow-up, and treatment.",
    ],
    prevention: [
      "Use broad-spectrum sunscreen with SPF 30 or higher.",
      "Reapply sunscreen as directed, especially after swimming or sweating.",
      "Wear sun-protective clothing and seek shade.",
      "Avoid indoor tanning devices.",
      "Know the appearance of your existing moles and watch for any new or changing mole.",
    ],
    whenToSeekHelp:
      "Important medical warning: the AI result does not confirm cancer, but suspected melanoma requires prompt in-person medical evaluation. Please go to a dermatologist or a hospital with dermatology services as soon as possible. Do not wait for pain to appear or delay examination for another AI analysis.",
    link: "https://www.cancer.org/cancer/types/melanoma-skin-cancer.html",
  },

  "basal cell carcinoma": {
    category: "Skin lesion that may be malignant",
    description:
      "Basal cell carcinoma is a common type of skin cancer that begins in basal cells in the outer skin layer. It usually appears in sun-exposed areas. It often grows slowly but may damage nearby tissue if left untreated.",
    symptoms: [
      "A shiny, translucent, pearl-like bump.",
      "A pink or red patch.",
      "A sore that heals and returns.",
      "A lesion that bleeds easily.",
      "A scaly area that does not heal.",
      "A skin growth that gradually increases in size.",
    ],
    causes:
      "Basal cell carcinoma is mainly associated with repeated ultraviolet exposure, which can damage the genetic material in skin cells.",
    riskFactors: [
      "Long periods of sun exposure.",
      "Repeated sunburn.",
      "A previous history of skin cancer.",
      "Fair skin or skin that burns easily.",
      "Use of indoor tanning devices.",
      "A weakened immune system.",
    ],
    treatment:
      "A dermatologist should confirm the diagnosis. Treatment often includes surgical removal, and the doctor may choose other methods based on the lesion's location, size, and characteristics.",
    dailyCare: [
      "Arrange a prompt medical examination with a dermatologist or hospital.",
      "Do not cut, squeeze, or use home remedies on the lesion.",
      "Protect the area from excessive sun exposure.",
      "Note any change in lesion size or shape while awaiting examination.",
      "Follow the doctor's examination, treatment, and follow-up plan.",
    ],
    prevention: [
      "Use broad-spectrum sunscreen with SPF 30 or higher.",
      "Wear protective clothing and seek shade.",
      "Avoid indoor tanning devices.",
      "Examine your skin regularly for sores that do not heal.",
    ],
    whenToSeekHelp:
      "Important medical warning: suspected basal cell carcinoma requires prompt in-person evaluation. Arrange a near-term appointment with a dermatologist or go to a hospital, and do not try to treat the lesion yourself.",
    link: "https://www.cancer.org/cancer/types/basal-and-squamous-cell-skin-cancer.html",
  },

  "squamous cell carcinoma": {
    category: "Skin lesion that may be malignant",
    description:
      "Squamous cell carcinoma is a type of skin cancer that arises in squamous cells in the outer skin layer. It may appear as a rough, scaly patch, a firm bump, or a sore that does not heal. It can spread in some cases, so timely evaluation and treatment are important.",
    symptoms: [
      "A rough, scaly, or crusted patch.",
      "A firm red bump.",
      "A sore that does not heal.",
      "A lesion that bleeds or becomes painful.",
      "A wart-like skin growth.",
      "A change in an existing skin lesion, especially in sun-exposed areas.",
    ],
    causes:
      "Long-term ultraviolet exposure is one of the main factors associated with this cancer. It may also occur in areas with chronic skin damage or in some old scars.",
    riskFactors: [
      "Long periods of sun exposure.",
      "Use of indoor tanning devices.",
      "A previous history of skin cancer.",
      "Chronic wounds or scars.",
      "A weakened immune system.",
      "Certain previous radiation exposure.",
    ],
    treatment:
      "A specialist should confirm the diagnosis, and a skin biopsy may be needed. Treatment often includes surgical removal, with other treatments possible depending on the lesion and examination findings.",
    dailyCare: [
      "Arrange a prompt medical evaluation with a dermatologist or hospital.",
      "Do not try to remove or treat the lesion at home.",
      "Avoid unnecessary sun exposure.",
      "Note any change in size, shape, or bleeding.",
      "Follow your doctor's treatment and follow-up instructions.",
    ],
    prevention: [
      "Use broad-spectrum sunscreen with SPF 30 or higher.",
      "Wear clothing that protects the skin from the sun.",
      "Avoid indoor tanning devices.",
      "Examine your skin for persistent patches or sores that do not heal.",
    ],
    whenToSeekHelp:
      "Important medical warning: suspected squamous cell carcinoma requires prompt in-person evaluation with a dermatologist or hospital. Do not delay examination or rely on the AI result as a confirmed diagnosis.",
    link: "https://www.cancer.org/cancer/types/basal-and-squamous-cell-skin-cancer.html",
  },

  "actinic keratosis": {
    category: "Sun-damage-related skin lesion",
    description:
      "Actinic keratosis is a rough, scaly skin growth caused by repeated, long-term ultraviolet exposure. Some of these lesions can develop into squamous cell carcinoma, so they should be evaluated by a specialist.",
    symptoms: [
      "A rough texture like sandpaper.",
      "Dry, scaly patches.",
      "Pink, red, brown, or skin-colored patches.",
      "An area that looks relatively normal but feels rough.",
      "Pain or irritation in some cases.",
    ],
    causes:
      "Repeated ultraviolet exposure damages skin cells over time. These lesions often appear on the face, scalp, ears, forearms, and backs of the hands.",
    riskFactors: [
      "Long periods of sun exposure.",
      "A previous history of sunburn.",
      "Use of indoor tanning devices.",
      "Advancing age.",
      "Fair skin or skin that burns easily.",
      "A weakened immune system.",
    ],
    treatment:
      "A dermatologist may recommend observation, cryotherapy, prescription creams, or other skin procedures, depending on the number and appearance of lesions and examination findings.",
    dailyCare: [
      "Arrange an appointment with a dermatologist to evaluate the lesion.",
      "Use broad-spectrum sunscreen with SPF 30 or higher.",
      "Wear protective clothing and a hat outdoors during the day.",
      "Avoid scratching rough areas or forcibly removing scales.",
      "Watch for rapid growth, bleeding, pain, or ulceration.",
    ],
    prevention: [
      "Reduce excessive ultraviolet exposure.",
      "Avoid indoor tanning devices.",
      "Use sunscreen regularly.",
      "Examine your skin regularly.",
    ],
    whenToSeekHelp:
      "Arrange an appointment with a dermatologist to evaluate the lesion. Seek prompt examination if it grows, starts bleeding, becomes painful, or changes noticeably.",
    link: "https://www.aad.org/public/diseases/skin-cancer/actinic-keratosis",
  },

  "benign keratosis": {
    category: "Usually benign skin growth",
    description:
      "Benign keratosis is a general term that may include non-cancerous skin growths, such as seborrheic keratosis. These growths may appear as raised, waxy, or rough patches that seem stuck onto the skin. A photograph-based analysis alone cannot confirm that any skin growth is benign.",
    symptoms: [
      "A skin growth slightly raised above the skin surface.",
      "A waxy, rough, or scaly surface.",
      "Brown, tan, black, or skin-colored.",
      "An appearance that may look pasted onto the skin.",
      "Mild irritation sometimes from friction.",
    ],
    causes:
      "Some forms of benign keratosis are associated with aging and inherited factors. The cause varies by type of skin growth.",
    riskFactors: [
      "Advancing age.",
      "A family history of certain skin growths.",
      "Inherited predisposition.",
      "Some types become more common over time.",
    ],
    treatment:
      "Many confirmed benign lesions do not require treatment. A dermatologist may recommend removal if the lesion causes irritation or pain, or examination if its appearance is unclear.",
    dailyCare: [
      "Avoid scratching or trying to remove the growth yourself.",
      "Reduce friction if the area is irritated.",
      "Watch for changes in color, size, shape, or bleeding.",
      "Consult a dermatologist to determine the nature of any new or changing growth.",
    ],
    prevention: [
      "Avoid unnecessary skin irritation.",
      "Protect your skin from excessive ultraviolet exposure.",
      "Monitor new or changing skin growths.",
    ],
    whenToSeekHelp:
      "Any new, changing, bleeding, or unusual-looking skin growth should be examined by a dermatologist. A benign AI result does not rule out skin cancer.",
    link: "https://www.aad.org/public/diseases/a-z",
  },

  "melanocytic nevus": {
    category: "Pigmented mole usually benign",
    description:
      "A melanocytic nevus is a cluster of cells that produce skin pigment, commonly called a mole. It may be flat or raised and brown, black, or skin-colored. Most moles are benign, but any change should be evaluated.",
    symptoms: [
      "A flat or raised pigmented spot.",
      "A relatively stable appearance in most cases.",
      "Brown, black, pink, or skin-colored.",
      "A round or oval shape in many cases.",
      "Hair may grow from some moles.",
    ],
    causes:
      "Moles form when pigment-producing cells grow in clusters. Genetic factors and ultraviolet exposure may influence their appearance.",
    riskFactors: [
      "A family history of many moles.",
      "Sun exposure.",
      "A previous history of sunburn.",
      "Many moles or moles with an unusual appearance.",
    ],
    treatment:
      "Most ordinary moles do not require treatment. A dermatologist may recommend observation, dermoscopy examination, or a biopsy if the mole is unusual or has changed.",
    dailyCare: [
      "Monitor your moles and watch for changes.",
      "Avoid scratching or trying to remove a mole yourself.",
      "Use sunscreen and protective clothing.",
      "Arrange a dermatologist appointment for any suspicious or changing mole.",
    ],
    prevention: [
      "Reduce excessive sun exposure.",
      "Avoid indoor tanning devices.",
      "Use broad-spectrum sunscreen.",
      "Know the normal appearance of your skin and moles.",
    ],
    whenToSeekHelp:
      "See a dermatologist if a mole changes in size, shape, color, or sensation, or begins bleeding. Watch for the ABCDE warning signs: asymmetry, irregular borders, changing colors, increasing diameter, and evolution or change over time.",
    link: "https://www.aad.org/public/diseases/skin-cancer/find/at-risk/abcdes",
  },

  dermatofibroma: {
    category: "Usually benign skin nodule",
    description:
      "A dermatofibroma is a small, firm skin nodule that is usually harmless. It commonly appears on the legs and may look like a small, firm bump under the skin.",
    symptoms: [
      "A small, firm bump.",
      "Brown, reddish, or skin-colored.",
      "Usually appears on the legs.",
      "May cause mild itching or tenderness when touched.",
      "May show a slight dimple in the center when gently pressed from the sides.",
    ],
    causes:
      "The exact cause is not always known. Some growths may appear after minor skin injury or an insect bite.",
    riskFactors: [
      "A previous minor skin injury.",
      "Insect bites in some cases.",
      "Individual predisposition to these skin nodules.",
    ],
    treatment:
      "Most confirmed dermatofibromas do not need treatment. A dermatologist may recommend removal or biopsy if the nodule is painful, changing, or unclear in diagnosis.",
    dailyCare: [
      "Avoid repeatedly touching or squeezing the bump.",
      "Protect it from friction and irritation.",
      "Watch for changes in shape or size.",
      "Consult a dermatologist to determine the nature of any unusual or changing growth.",
    ],
    prevention: [
      "Avoid unnecessary irritation or injury to the area.",
      "Keep the skin clean and moisturized.",
      "Seek medical evaluation for unexplained changes.",
    ],
    whenToSeekHelp:
      "Consult a dermatologist if the bump grows, changes color, starts bleeding, becomes painful, or does not resemble a stable, usual skin growth.",
    link: "https://www.aad.org/public/diseases/a-z",
  },

  angioma: {
    category: "Usually benign vascular growth",
    description:
      "An angioma is a growth made of small blood vessels. Examples include cherry angiomas, which often appear as small red or purple spots. Most are harmless, but any unclear or changing lesion should be examined.",
    symptoms: [
      "Small red, purple, or reddish-brown spots.",
      "May be flat or slightly raised.",
      "Usually smooth on the surface.",
      "May bleed if injured.",
    ],
    causes:
      "Cherry angiomas form because of increased growth of small blood vessels. Their appearance is often associated with aging and individual predisposition.",
    riskFactors: [
      "Advancing age.",
      "A family predisposition.",
      "Individual skin characteristics.",
    ],
    treatment:
      "Most confirmed angiomas do not require treatment. A dermatologist can evaluate lesions that bleed, change, or cause concern and may recommend removal in some cases.",
    dailyCare: [
      "Avoid scratching or manipulating the spot.",
      "Protect it from repeated friction.",
      "Monitor for unusual changes.",
      "Show unclear or changing lesions to a dermatologist.",
    ],
    prevention: [
      "Avoid unnecessary irritation to the area.",
      "Use sun protection as part of your skincare routine.",
      "Seek medical evaluation if the spot changes unexpectedly.",
    ],
    whenToSeekHelp:
      "Consult a dermatologist if the red or purple spot grows, changes shape, bleeds repeatedly, or cannot be identified clearly.",
    link: "https://www.aad.org/public/diseases/a-z",
  },

  normal: {
    category: "No concerning skin condition could be identified",
    description:
      "The AI model classified the uploaded image as normal or apparently healthy skin. This result does not guarantee that the skin is disease-free, because some skin conditions can be difficult to detect from a photograph alone.",
    symptoms: [
      "The model did not identify an abnormal skin change.",
      "The image did not show clear patterns matching the disease categories on which the model was trained.",
    ],
    causes:
      "A normal result means the model did not identify a disease category it was trained on as the most prominent result in the uploaded image.",
    riskFactors: [
      "The image may not show the entire lesion.",
      "Lighting, focus, and image quality can affect the result.",
      "Some skin conditions require clinical examination or dermoscopy.",
    ],
    treatment:
      "Treatment cannot be recommended based on this result alone. Continue normal skin care and consult a doctor if you notice a persistent or changing lesion.",
    dailyCare: [
      "Clean your skin gently and use a suitable moisturizer regularly.",
      "Use broad-spectrum sunscreen with SPF 30 or higher.",
      "Avoid harsh or irritating skincare products when unnecessary.",
      "Monitor moles and any new skin changes.",
    ],
    prevention: [
      "Protect your skin from excessive sun exposure.",
      "Avoid indoor tanning devices.",
      "Maintain a gentle, regular skincare routine.",
      "Examine your skin regularly.",
    ],
    whenToSeekHelp:
      "Seek medical advice if you notice a new or changing mole, a sore that does not heal, unexplained bleeding, persistent itching, or any concerning skin change, even if the AI result is normal.",
    link: "https://www.aad.org/public/diseases/a-z",
  },
}

const CANCER_TERMS = [
  "melanoma",
  "basal cell carcinoma",
  "squamous cell carcinoma",
  "skin cancer",
  "malignant",
  "carcinoma",
]

const DISEASE_NAMES: Record<string, string> = {
  acne: "Acne",
  rosacea: "Rosacea",
  eczema: "Eczema",
  psoriasis: "Psoriasis",
  melanoma: "Melanoma",
  "basal cell carcinoma": "Basal cell carcinoma",
  "squamous cell carcinoma": "Squamous cell carcinoma",
  "actinic keratosis": "Actinic keratosis",
  "benign keratosis": "Benign keratosis",
  "melanocytic nevus": "Melanocytic nevus",
  dermatofibroma: "Dermatofibroma",
  angioma: "Angioma",
  normal: "Normal skin",
  healthy: "Healthy skin",
}

function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value

  if (typeof value === "string") {
    const parsed = Number(value.replace("%", ""))
    if (Number.isFinite(parsed)) return parsed
  }

  return null
}

function normaliseConfidence(value: unknown): number {
  const numeric = asNumber(value)

  if (numeric === null) return 0
  if (numeric > 1) return Math.max(0, Math.min(100, numeric)) / 100

  return Math.max(0, Math.min(1, numeric))
}

function pickString(
  data: Record<string, unknown>,
  keys: string[],
  fallback: string
) {
  for (const key of keys) {
    const value = data[key]

    if (typeof value === "string" && value.trim()) return value.trim()
    if (typeof value === "number" && Number.isFinite(value)) return String(value)
  }

  return fallback
}

function displayDiseaseName(
  name: string,
  t: (text: string) => string,
): string {
  const normalised = name.toLowerCase().replace(/[_-]/g, " ").trim()

  if (DISEASE_NAMES[normalised]) {
    return t(DISEASE_NAMES[normalised])
  }

  return name
}

function isPotentialCancer(name: string): boolean {
  const normalised = name.toLowerCase().replace(/[_-]/g, " ")
  return CANCER_TERMS.some((term) => normalised.includes(term))
}

function findDetails(
  name: string,
  t: (text: string) => string,
): ConditionDetails {
  const normalised = name.toLowerCase().replace(/[_-]/g, " ").trim()

  const match = Object.keys(CONDITION_DETAILS).find((key) => {
    return (
      normalised === key ||
      normalised.includes(key) ||
      key.includes(normalised)
    )
  })

  if (match) return CONDITION_DETAILS[match]

  return {
    category: "Skin condition requiring medical evaluation",
    description: `The AI model identified "${displayDiseaseName(name, t)}" in the uploaded image. This classification is based on visual patterns and is not a confirmed medical diagnosis. A qualified clinician can evaluate the result using symptoms, medical history, and clinical examination.`,
    symptoms: [
      "Signs and symptoms vary by skin condition.",
      "Changes in size, shape, color, or texture may be important.",
      "Symptoms cannot be determined reliably from the image alone.",
    ],
    causes:
      "Skin changes can have many causes, including inflammation, infection, irritation, allergy, benign growths, and other skin diseases.",
    riskFactors: [
      "Medical history and previous skin conditions.",
      "Sun exposure.",
      "Family history.",
      "Medicines and existing health conditions.",
    ],
    treatment:
      "Treatment depends on a confirmed medical diagnosis. Do not start prescription medicines or attempt to remove the lesion based only on the AI result.",
    dailyCare: [
      "Keep the area clean and avoid unnecessary irritation.",
      "Do not scratch, squeeze, cut, or attempt to remove the lesion.",
      "Avoid applying strong or unknown products to the area.",
      "Watch for changes in the lesion's shape or size.",
      "Arrange a dermatologist appointment if the lesion persists or concerns you.",
    ],
    prevention: [
      "Use sun protection.",
      "Avoid unnecessary skin irritation.",
      "Maintain a gentle skincare routine.",
      "Monitor any new or changing skin lesions.",
    ],
    whenToSeekHelp:
      "Consult a dermatologist for an accurate evaluation, especially if the lesion changes, bleeds, hurts, or does not heal.",
    link: "https://www.aad.org/public/diseases/a-z",
  }
}

function rawToPrediction(
  raw: any,
  t: (text: string) => string,
): Prediction {
  const nested =
    (raw?.result && typeof raw.result === "object" ? raw.result : null) ||
    (raw?.prediction && typeof raw.prediction === "object" ? raw.prediction : null) ||
    (raw?.output && typeof raw.output === "object" ? raw.output : null)

  const source = {
    ...(raw ?? {}),
    ...(nested ?? {}),
  } as Record<string, unknown>

  const disease = pickString(
    source,
    [
      "disease",
      "diagnosis",
      "diagnosis_name",
      "predicted_class",
      "class_name",
      "label_name",
      "condition",
      "result",
      "prediction",
    ],
    "Skin analysis completed"
  )

  const confidence = normaliseConfidence(
    source.confidence ??
    source.confidence_score ??
    source.probability ??
    source.score ??
    source.max_probability ??
    source.prediction_probability
  )

  const statusText = pickString(
    source,
    ["status", "decision", "input_status", "defense_status", "safety_status"],
    "passed"
  ).toLowerCase()

  const blocked = Boolean(
    source.attack_detected ||
    source.is_attack ||
    source.adversarial_detected ||
    source.rejected ||
    statusText.includes("attack") ||
    statusText.includes("blocked") ||
    statusText.includes("rejected") ||
    statusText.includes("unsafe")
  )

  const routeText = pickString(
    source,
    ["route", "pipeline", "model_route", "selected_model", "analysis_path"],
    ""
  ).toLowerCase()

  const hideConfidence = Boolean(
    source.hide_confidence ||
    source.hideConfidence ||
    source.routed_through_attack_retrieval ||
    source.dense_attack_retrieval ||
    routeText.includes("dense") ||
    routeText.includes("retrieval") ||
    routeText.includes("protected")
  )

  const details = findDetails(disease, t)

  return {
    disease,
    hideConfidence,
    confidence,
    status: blocked
      ? "blocked"
      : confidence > 0 && confidence < 0.5
        ? "review"
        : "passed",
    protectionMessage:
      typeof source.protectionMessage === "string"
        ? source.protectionMessage
        : blocked
          ? "A problem was detected in the image by the protected image screening system. Please upload a clear, original photo of the skin area."
          : "The image passed upload and protection checks and was processed by the skin-analysis system.",
    message: pickString(source, ["message", "detail", "notes", "explanation"], ""),
    raw,
    ...details,
  }
}

function expandPredictions(
  raw: any,
  t: (text: string) => string,
): Prediction[] {
  if (!raw) return []

  const source = Array.isArray(raw) ? raw : [raw]
  const output: Prediction[] = []

  for (const item of source) {
    const candidates = item?.predictions || item?.top_predictions || item?.results

    if (Array.isArray(candidates) && candidates.length > 0) {
      output.push(
        ...candidates.map((candidate: any) =>
          rawToPrediction({ ...item, ...candidate }, t)
        )
      )
      continue
    }

    const probs =
      item?.all_probabilities || item?.probabilities || item?.class_probabilities

    if (probs && typeof probs === "object" && !Array.isArray(probs)) {
      const entries = Object.entries(probs as Record<string, unknown>)
        .map(([disease, confidence]) => ({ disease, confidence }))
        .sort(
          (a, b) =>
            normaliseConfidence(b.confidence) - normaliseConfidence(a.confidence)
        )
        .slice(0, 3)

      if (entries.length > 0) {
        output.push(
          ...entries.map((entry) => rawToPrediction({ ...item, ...entry }, t))
        )
        continue
      }
    }

    output.push(rawToPrediction(item, t))
  }

  return output
}

function SectionTitle({
  icon: Icon,
  title,
}: {
  icon: React.ElementType
  title: string
}) {
  return (
    <div className="mb-3 flex items-center gap-2">
      <div className="rounded-lg bg-primary/10 p-2 text-primary">
        <Icon className="h-4 w-4" />
      </div>
      <h3 className="font-semibold text-secondary">{title}</h3>
    </div>
  )
}

export default function ResultsPage() {
  const { t } = useLanguage()
  const router = useRouter()

  const [predictions, setPredictions] = useState<Prediction[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search)

      const fromQuery = params.get("predictions")
      const fromSession = sessionStorage.getItem("skinAnalysisResults")
      const fromLocal =
        localStorage.getItem("predictions") ||
        localStorage.getItem("skinAnalysisLastResult")

      const selected = fromQuery || fromSession || fromLocal

      if (!selected) {
        setError(t("No analysis result was found. Please upload a skin image first."))
        return
      }

      const parsed = JSON.parse(selected)
      const enhanced = expandPredictions(parsed, t)

      if (enhanced.length === 0) {
        setError(t("No valid analysis result was found. Please try again with a clear image."))
        return
      }

      setPredictions(enhanced)
    } catch (err) {
      console.error("Failed to load skin analysis result:", err)
      setError(t("Failed to load the analysis result. Please try again."))
    } finally {
      setIsLoading(false)
    }
  }, [router, t])

  const topPrediction = useMemo(() => predictions[0], [predictions])

  const cancerWarning = useMemo(
    () => predictions.some((prediction) => isPotentialCancer(prediction.disease)),
    [predictions]
  )

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted">
        <div className="text-center">
          <div className="mx-auto mb-4 h-12 w-12 animate-spin rounded-full border-b-2 border-primary" />
          <p className="text-secondary">{t("Preparing your skin health report...")}</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted p-4">
        <Alert variant="destructive" className="max-w-md">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>{t("Result unavailable")}</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
          <Button onClick={() => router.push("/skin-checker")} className="mt-4">
            {t("Start a new skin analysis")}
          </Button>
        </Alert>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-muted">
      <header className="sticky top-0 z-50 border-b border-gray-200 bg-white">
        <div className="container py-4">
          <div className="flex items-center justify-between gap-3">
            <Logo />

            <Link
              href="/skin-checker"
              className="flex items-center gap-2 text-sm text-secondary transition-colors hover:text-primary"
            >
              <ArrowRight className="h-4 w-4" />
              <span>{t("New skin analysis")}</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="container max-w-5xl py-8">
        {/* مقدمة التقرير */}
        <div className="mb-8">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1.5 text-sm font-medium text-primary">
            <Sparkles className="h-4 w-4" />
            {t("AI-assisted preliminary skin screening")}
          </div>

          <h1 className="text-3xl font-bold text-secondary md:text-4xl">
            {t("Your skin health report")}
          </h1>

          <p className="mt-3 max-w-3xl leading-7 text-gray-600">
            {t("The image you uploaded was analyzed by a protected AI-assisted skin screening system. This report explains the model's result, provides general information about the possible condition, and helps you understand appropriate next steps.")}
          </p>
        </div>

        {/* التنبيه الطبي */}
        <Alert className="mb-6 border-amber-300 bg-amber-50 text-amber-900">
          <Info className="h-4 w-4" />
          <AlertTitle>{t("Important: this result is not a medical diagnosis")}</AlertTitle>
          <AlertDescription className="leading-6">
            {t("AI helps recognize patterns visible in images, but it cannot confirm or rule out a skin disease. A qualified doctor should interpret the result in the context of clinical examination and medical history. Do not start or stop medicine based only on this report.")}
          </AlertDescription>
        </Alert>

        {/* تحذير الحالات المحتمل أن تكون سرطانية */}
        {cancerWarning && (
          <Alert className="mb-8 border-red-400 bg-red-50 text-red-900">
            <Hospital className="h-5 w-5" />
            <AlertTitle className="text-lg font-bold">
              {t("Important warning: please go to a dermatologist or hospital as soon as possible")}
            </AlertTitle>
            <AlertDescription className="mt-2 space-y-3 leading-6">
              <p>
                {t("One AI result suggests a possible malignant skin lesion, such as melanoma or skin cancer. This does not necessarily mean you have cancer, but it means the result requires specialist medical evaluation without unnecessary delay.")}
              </p>
              <p className="font-semibold">
                {t("Please arrange an in-person appointment with a dermatologist or go to a hospital with dermatology services as soon as possible. Do not wait for another AI analysis or attempt to treat or remove the lesion yourself.")}
              </p>
              <p className="text-sm">
                {t("A doctor may examine the skin with a dermoscope and may recommend a biopsy if needed. Only a medical examination can determine the diagnosis.")}
              </p>
            </AlertDescription>
          </Alert>
        )}

        {/* النتيجة الأساسية */}
        {topPrediction && (
          <>
            <Card className="mb-6 overflow-hidden border-0 shadow-md">
              <CardHeader className="bg-white p-6">
                <div className="flex flex-col justify-between gap-5 md:flex-row md:items-start">
                  <div>
                    <p className="mb-2 text-sm font-medium uppercase tracking-wide text-primary">
                      {t("Primary AI analysis result")}
                    </p>
                    <CardTitle className="text-2xl text-secondary md:text-3xl">
                      {displayDiseaseName(topPrediction.disease, t)}
                    </CardTitle>
                    <CardDescription className="mt-2 text-sm">
                      {t(topPrediction.category ?? "")}
                    </CardDescription>
                  </div>

                  {!topPrediction.hideConfidence ? (
                    <div className="min-w-32 rounded-2xl bg-primary/10 px-5 py-3 text-center">
                      <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                        {t("Model confidence")}
                      </p>
                      <p className="mt-1 text-3xl font-bold text-primary">
                        {Math.round(topPrediction.confidence * 100)}%
                      </p>
                      <p className="mt-1 text-xs text-gray-500">
                        {t("Does not confirm a diagnosis")}
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-2xl bg-primary/10 px-5 py-3 text-center">
                      <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                        {t("Verification status")}
                      </p>
                      <p className="mt-1 font-bold text-primary">
                        {t("Protected review applied (skin)")}
                      </p>
                    </div>
                  )}
                </div>
              </CardHeader>

              <CardContent className="space-y-6 p-6">
                {/* حالة فحص الصورة */}
                <div
                  className={`flex gap-3 rounded-xl border p-4 ${topPrediction.status === "blocked"
                      ? "border-amber-200 bg-amber-50 text-amber-900"
                      : "border-green-200 bg-green-50 text-green-900"
                    }`}
                >
                  {topPrediction.status === "blocked" ? (
                    <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
                  ) : (
                    <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" />
                  )}

                  <div>
                    <p className="font-semibold">{t("Image check and protection system")}</p>
                    <p className="mt-1 text-sm leading-6">
                      {t(topPrediction.protectionMessage ?? "")}
                    </p>
                  </div>
                </div>

                {/* شرح الحالة */}
                <section>
                  <SectionTitle icon={Info} title={t("What is this condition?")} />
                  <p className="leading-7 text-gray-600">
                    {t(topPrediction.description ?? "")}
                  </p>
                </section>

                {/* الأعراض */}
                <section>
                  <SectionTitle icon={Activity} title={t("Common signs and symptoms")} />
                  <p className="mb-3 text-sm text-gray-500">
                    {t("These are general signs that may be associated with this condition and do not necessarily mean you have all or any of them.")}
                  </p>

                  <div className="grid gap-3 sm:grid-cols-2">
                    {(topPrediction.symptoms ?? []).map((symptom) => (
                      <div
                        key={symptom}
                        className="flex items-start gap-2 rounded-xl bg-muted/60 p-3"
                      >
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                        <span className="text-sm text-gray-700">{t(symptom)}</span>
                      </div>
                    ))}
                  </div>
                </section>

                {/* الأسباب وعوامل الخطورة */}
                <section className="grid gap-5 md:grid-cols-2">
                  <div className="rounded-xl border bg-white p-5">
                    <SectionTitle icon={HeartPulse} title={t("Possible causes")} />
                    <p className="text-sm leading-7 text-gray-600">
                      {t(topPrediction.causes ?? "")}
                    </p>
                  </div>

                  <div className="rounded-xl border bg-white p-5">
                    <SectionTitle icon={Activity} title={t("Risk factors")} />
                    <ul className="space-y-2">
                      {(topPrediction.riskFactors ?? []).map((factor) => (
                        <li
                          key={factor}
                          className="flex items-start gap-2 text-sm leading-6 text-gray-600"
                        >
                          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                          {t(factor)}
                        </li>
                      ))}
                    </ul>
                  </div>
                </section>

                {/* العلاج */}
                <section className="rounded-xl border border-blue-200 bg-blue-50/60 p-5">
                  <SectionTitle icon={Stethoscope} title={t("Treatment and medical care")} />
                  <p className="text-sm leading-7 text-gray-700">
                    {t(topPrediction.treatment ?? "")}
                  </p>
                </section>

                {/* العناية اليومية */}
                <section>
                  <SectionTitle icon={ClipboardCheck} title={t("Practical steps for skin care")} />
                  <p className="mb-4 text-sm text-gray-500">
                    {t("These are general guidance that may help with skin care. If your doctor's instructions differ, follow the plan your doctor sets for you.")}
                  </p>

                  <div className="space-y-3">
                    {(topPrediction.dailyCare ?? []).map((item, index) => (
                      <div
                        key={item}
                        className="flex items-start gap-3 rounded-xl border bg-white p-4"
                      >
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
                          {index + 1}
                        </div>
                        <p className="text-sm leading-6 text-gray-700">{t(item)}</p>
                      </div>
                    ))}
                  </div>
                </section>

                {/* الوقاية */}
                <section className="rounded-xl border bg-white p-5">
                  <SectionTitle icon={Sun} title={t("Prevention and healthy habits for skin care")} />
                  <ul className="grid gap-3 sm:grid-cols-2">
                    {(topPrediction.prevention ?? []).map((item) => (
                      <li key={item} className="flex items-start gap-2 text-sm leading-6 text-gray-600">
                        <CheckCircle2 className="mt-1 h-4 w-4 shrink-0 text-primary" />
                        {t(item)}
                      </li>
                    ))}
                  </ul>
                </section>

                {/* متى يجب زيارة الطبيب */}
                <section
                  className={`rounded-xl border p-5 ${isPotentialCancer(topPrediction.disease)
                      ? "border-red-300 bg-red-50"
                      : "border-amber-200 bg-amber-50"
                    }`}
                >
                  <div className="mb-3 flex items-center gap-2">
                    <AlertCircle
                      className={`h-5 w-5 ${isPotentialCancer(topPrediction.disease)
                          ? "text-red-700"
                          : "text-amber-700"
                        }`}
                    />
                    <h3 className="font-semibold text-secondary">
                      {t("When should you seek medical help?")}
                    </h3>
                  </div>
                  <p className="text-sm leading-7 text-gray-700">
                    {t(topPrediction.whenToSeekHelp ?? "")}
                  </p>
                </section>

                {/* قائمة العناية العامة */}
                <section className="rounded-xl bg-muted/60 p-5">
                  <SectionTitle icon={Droplets} title={t("Daily checklist for healthy skin")} />
                  <div className="grid gap-3 sm:grid-cols-2">
                    {[
                      "Use gentle skincare products suitable for your skin type.",
                      "Use broad-spectrum sunscreen during daylight exposure.",
                      "Avoid squeezing pimples or scratching skin lesions.",
                      "Do not use prescription creams or medicines without a doctor's advice.",
                      "Monitor any new or changing spots or moles.",
                      "Keep notes about persistent skin symptoms.",
                    ].map((item) => (
                      <div key={item} className="flex items-start gap-2 text-sm text-gray-600">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                        {t(item)}
                      </div>
                    ))}
                  </div>
                </section>

                {/* رسالة النموذج */}
                {topPrediction.message && (
                  <div className="rounded-xl border bg-white p-4 text-sm text-gray-600">
                    <span className="font-semibold text-secondary">
                      {t("Additional information from the analysis")}:{" "}
                    </span>
                    {t(topPrediction.message)}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* النتائج الأخرى */}
            {predictions.length > 1 && (
              <section className="mb-8">
                <div className="mb-4">
                  <h2 className="text-xl font-bold text-secondary">
                    {t("Other possible results")}
                  </h2>
                  <p className="mt-1 text-sm text-gray-500">
                    {t("These are additional model classifications, not confirmed medical diagnoses or separately confirmed diseases.")}
                  </p>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  {predictions.slice(1).map((prediction, index) => (
                    <Card
                      key={`${prediction.disease}-${index}`}
                      className="border-0 shadow-sm"
                    >
                      <CardHeader>
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <CardTitle className="text-lg text-secondary">
                              {displayDiseaseName(prediction.disease, t)}
                            </CardTitle>
                            <CardDescription className="mt-1">
                              {t(prediction.category ?? "")}
                            </CardDescription>
                          </div>

                          {isPotentialCancer(prediction.disease) && (
                            <span className="rounded-full bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-800">
                              {t("Requires prompt medical evaluation")}
                            </span>
                          )}
                        </div>
                      </CardHeader>

                      <CardContent className="space-y-3">
                        {!prediction.hideConfidence && (
                          <p className="text-sm font-medium text-primary">
                            {t("Model confidence")}: {Math.round(prediction.confidence * 100)}%
                          </p>
                        )}

                        <p className="text-sm leading-6 text-gray-600">
                          {t(prediction.description ?? "")}
                        </p>

                        {isPotentialCancer(prediction.disease) && (
                          <p className="rounded-lg bg-red-50 p-3 text-sm leading-6 text-red-800">
                            {t("This result requires prompt in-person evaluation by a dermatologist or hospital. It does not confirm cancer.")}
                          </p>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </section>
            )}

            {/* الخطوات التالية */}
            <Card className="mb-8 border-0 shadow-sm">
              <CardHeader>
                <CardTitle className="text-xl text-secondary">
                  {t("What should you do after the result?")}
                </CardTitle>
                <CardDescription>
                  {t("A simple plan to help you take appropriate steps after the skin screening.")}
                </CardDescription>
              </CardHeader>

              <CardContent>
                <div className="space-y-4">
                  <div className="flex gap-3">
                    <div className="rounded-full bg-primary/10 p-2 text-primary">
                      <CalendarCheck className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-secondary">
                        {t("1. Get the appropriate medical evaluation")}
                      </h3>
                      <p className="mt-1 text-sm leading-6 text-gray-600">
                        {t("If the result suggests a possible malignant skin lesion, go to a dermatologist or hospital as soon as possible. If you have persistent or concerning skin symptoms, arrange an appropriate medical appointment for evaluation.")}
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-3">
                    <div className="rounded-full bg-primary/10 p-2 text-primary">
                      <ClipboardCheck className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-secondary">
                        {t("2. Share important information with your doctor")}
                      </h3>
                      <p className="mt-1 text-sm leading-6 text-gray-600">
                        {t("Tell the doctor when the skin change appeared, whether it changed over time, and whether it causes itching, pain, or bleeding. You can show the doctor the original image and examination report.")}
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-3">
                    <div className="rounded-full bg-primary/10 p-2 text-primary">
                      <ShieldCheck className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-secondary">
                        {t("3. Follow a suitable care plan for your condition")}
                      </h3>
                      <p className="mt-1 text-sm leading-6 text-gray-600">
                        {t("Use the treatments your doctor recommends and follow the follow-up appointments and additional examinations they set.")}
                      </p>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* الأزرار النهائية */}
            <div className="mb-8 flex flex-col justify-between gap-3 sm:flex-row">
              <Link href="/skin-checker">
                <Button
                  variant="outline"
                  className="w-full border-secondary text-secondary hover:bg-secondary hover:text-white sm:w-auto"
                >
                  <ArrowRight className="ml-2 h-4 w-4" />
                  {t("New skin analysis")}
                </Button>
              </Link>

              <Link
                href={topPrediction.link || "https://www.aad.org/public/diseases/a-z"}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Button className="w-full bg-primary text-white hover:bg-primary/90 sm:w-auto">
                  {t("Read reliable medical information")}
                  <ExternalLink className="mr-2 h-4 w-4" />
                </Button>
              </Link>
            </div>

            {/* التنبيه الختامي */}
            <div className="rounded-xl border bg-white p-5 text-center">
              <ShieldCheck className="mx-auto mb-2 h-6 w-6 text-primary" />
              <h3 className="font-semibold text-secondary">
                {t("Your health and safety come first")}
              </h3>
              <p className="mx-auto mt-2 max-w-2xl text-sm leading-6 text-gray-500">
                {t("This assessment provides health insights and does not replace professional medical advice.")}
              </p>
            </div>
          </>
        )}
      </main>
    </div>
  )
}
