"use client"

import { useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from "react"
import Link from "next/link"
import Image, { type StaticImageData } from "next/image"
import { usePathname } from "next/navigation"

import babyPhoto from "@/components/images/baby products.jpg"
import creamsPhoto from "@/components/images/creams.jpg"
import dropsPhoto from "@/components/images/drops.jpg"
import inhalerPhoto from "@/components/images/inhaler.jpg"
import injectionsPhoto from "@/components/images/injections.jpg"
import skincarePhoto from "@/components/images/skincare products.jpg"
import syrupsPhoto from "@/components/images/syrups medicine.jpg"
import tabletsPhoto from "@/components/images/tablets_fixed.jpg"
import {
  ArrowRight,
  Brain,
  CheckCircle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FlaskConical,
  HeartPulse,
  LockKeyhole,
  Menu,
  PackageCheck,
  ScanLine,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Tag,
  UserRound,
  X,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Logo } from "@/components/logo"
import { LanguageSwitcher, useLanguage } from "@/lib/i18n"
import { AuthStateHandler } from "@/components/auth-state-handler"
import { HomeMediGuide } from "@/components/home-medi-guide"

import { SearchBox } from "@/components/pharmacy/search-box"
import { ProductImage } from "@/components/pharmacy/product-card"
import { Reveal, CountUp, Marquee, MotionStyles } from "@/components/pharmacy/motion"

import {
  fetchCategories,
  fetchDiscounts,
  getKnownPharmacies,
} from "@/lib/pharmacy/api"

import {
  categoryIcon,
  categoryKeyOf,
  categoryNameOf,
  friendlyCategory,
  hue,
  isRealProduct,
  sortCategories,
} from "@/lib/pharmacy/categories"

import {
  useAsync,
  useInView,
  useProductFeed,
} from "@/lib/pharmacy/hooks"

import {
  formatEGP,
  groupProducts,
  productHref,
  savingsPct,
} from "@/lib/pharmacy/marketplace"

import type { ApiCategory, MarketProduct } from "@/lib/pharmacy/types"
import { getRecentlyViewed } from "@/lib/pharmacy/recently-viewed"

const HOME_AR_EG: Record<string, string> = {
  "A connected digital experience.": "تجربة صحية متكاملة في مكان واحد.",
  "A simple flow from your information to an understandable result.": "في خطوات بسيطة، حوّل معلوماتك الصحية لنتيجة سهلة الفهم.",
  "AI Assessment": "تقييم بالذكاء الاصطناعي",
  "AI-assisted health tools": "أدوات صحية بالذكاء الاصطناعي",
  "AI-assisted insights": "معلومات بمساعدة الذكاء الاصطناعي",
  "AI-assisted tools": "أدوات مدعومة بالذكاء الاصطناعي",
  "About": "عن شِفاي",
  "About Us": "اعرف عن شِفاي",
  "Access": "اختار اللي تحتاجه",
  "Access personal dashboard information by signing in to your account. Never share your password.": "سجّل دخولك عشان تشوف بياناتك الشخصية، ومتشاركش كلمة السر مع أي حد.",
  "Account access": "حسابك الشخصي",
  "All rights reserved.": "جميع الحقوق محفوظة.",
  "Are pharmacy prices updated in real time?": "أسعار الصيدليات بتتحدّث لحظة بلحظة؟",
  "Assess": "قيّم صحتك",
  "Assess selected clinical measurements.": "قيّم بعض نتائج تحاليلك ومؤشراتك الصحية.",
  "At {n} pharmacies": "في {n} صيدلية",
  "Available at {n} pharmacies": "متوفر في {n} صيدلية",
  "Browse all categories": "شوف كل الأقسام",
  "Browse available products": "شوف المنتجات المتاحة",
  "Browse healthcare products and compare prices across participating pharmacies.": "اتصفح المنتجات الصحية وقارن أسعارها بين الصيدليات المشاركة.",
  "Browse products": "اتصفح المنتجات",
  "Browse the pharmacy": "اتصفح الصيدلية",
  "CONNECTED CARE": "رعاية صحية متكاملة",
  "Can I compare pharmacy prices?": "أقدر أقارن الأسعار بين الصيدليات؟",
  "Can ShifAI diagnose a medical condition?": "هل شِفاي يقدر يشخّص حالتي؟",
  "Careers": "فرص العمل",
  "Choosing the lowest price saves up to": "لو اخترت أقل سعر، ممكن توفر لحد",
  "Clinical Data": "بيانات وتحاليل طبية",
  "Company": "عن المنصة",
  "Compare": "قارن الأسعار",
  "Compare all {n} pharmacies": "قارن الأسعار في {n} صيدلية",
  "Compare before you choose": "قارن قبل ما تختار",
  "Compare prices and availability across pharmacies.": "قارن الأسعار وتوفّر المنتجات في الصيدليات.",
  "Connect your digital healthcare experience with real pharmacy products and price comparisons.": "كمّل رحلتك الصحية، وشوف المنتجات المتاحة وقارن أسعارها بين الصيدليات.",
  "Contact Us": "تواصل معانا",
  "Deals & Offers": "العروض والخصومات",
  "Describe your symptoms and receive an AI-assisted assessment to help you understand possible health concerns.": "احكيلنا عن أعراضك، وخد تقييم مبدئي بمساعدة الذكاء الاصطناعي عشان تفهم المشاكل الصحية المحتملة بشكل أحسن.",
  "Designed as one platform": "كل خدماتك في مكان واحد",
  "Diabetes Risk": "تقييم خطر الإصابة بالسكري",
  "Different prices.": "بس بأسعار مختلفة.",
  "EGP": "ج.م",
  "Enter symptoms, laboratory values, or upload an X-ray depending on the assessment you choose.": "اكتب أعراضك أو نتائج تحاليلك، أو ارفع صورة الأشعة، على حسب التقييم اللي اخترته.",
  "Enter your laboratory results and explore AI-assisted risk assessments across several health conditions.": "دخّل نتائج تحاليلك واستكشف مؤشرات الخطورة لحالات صحية مختلفة بمساعدة الذكاء الاصطناعي.",
  "Explore": "استكشف",
  "Explore AI-assisted medical image screening.": "استكشف الفحص المبدئي للأشعة بمساعدة الذكاء الاصطناعي.",
  "Explore Pharmacy": "اتصفح الصيدلية",
  "Explore ShifAI": "اكتشف شِفاي",
  "Explore ShifAI's digital health services and choose the assessment that matches what you need.": "اتعرّف على أدوات شِفاي الصحية واختار التقييم المناسب لاحتياجك.",
  "Explore an assessment, compare prices in the online pharmacy, or start discovering what ShifAI can offer.": "ابدأ تقييم صحي، قارن أسعار المنتجات في الصيدلية، أو اكتشف باقي خدمات شِفاي.",
  "Explore assessment": "شوف التقييم",
  "Explore pharmacy": "اكتشف الصيدلية",
  "Explore specialized tools for symptoms, laboratory data and medical images.": "جرّب أدوات متخصصة لتقييم الأعراض ونتائج التحاليل والأشعة.",
  "Explore symptoms and health information.": "افهم أعراضك ومعلوماتك الصحية بشكل أحسن.",
  "Explore symptoms, laboratory information and medical images with AI-assisted tools.": "استكشف أعراضك ونتائج تحاليلك والأشعة بمساعدة الذكاء الاصطناعي.",
  "Explore the full range of ShifAI health assessments.": "شوف كل التقييمات الصحية اللي شِفاي بيقدّمها.",
  "Find what you need": "كل اللي بتدور عليه",
  "Frequently asked questions": "أسئلة بتتكرر كتير",
  "HEALTH ASSESSMENTS": "التقييمات الصحية",
  "HOW IT WORKS": "إزاي شِفاي بيشتغل؟",
  "Health": "صحتك",
  "Health Assessment": "تقييم صحي",
  "Health Assessments": "التقييمات الصحية",
  "Healthcare": "الرعاية الصحية",
  "Healthcare made easier to navigate": "افهم صحتك في ٣ خطوات بسيطة",
  "Healthcare that": "رعاية صحية",
  "Healthcare tools in one place": "أدوات تساعدك تفهم صحتك",
  "Heart Assessment": "تقييم صحة القلب",
  "Home": "الرئيسية",
  "Image Analysis": "تحليل الصور",
  "Important medical information": "معلومة طبية مهمة",
  "Integrated online pharmacy": "صيدلية أونلاين متكاملة",
  "Intelligent healthcare": "رعاية صحية ذكية",
  "Is ShifAI an emergency medical service?": "ينفع أعتمد على شِفاي في الطوارئ؟",
  "Lab Assessments": "تقييم نتائج التحاليل",
  "Laboratory Results": "نتائج التحاليل",
  "Learn more about ShifAI, its health assessment tools and pharmacy services.": "اعرف أكتر عن شِفاي والتقييمات الصحية وخدمات الصيدلية.",
  "Let ShifAI analyze": "سيب شِفاي يساعدك في التحليل",
  "Looking for more health tools?": "بتدور على تقييمات صحية تانية؟",
  "Lowest": "أقل سعر",
  "Main navigation": "القائمة الرئيسية",
  "Medical Disclaimer:": "تنبيه طبي:",
  "Medical Image Analysis": "تحليل الصور الطبية",
  "More than individual tools.": "مش مجرد أدوات منفصلة.",
  "Move between health tools and pharmacy services without leaving the ShifAI experience.": "تنقّل بسهولة بين التقييمات الصحية وخدمات الصيدلية من غير ما تخرج من شِفاي.",
  "NEED TO KNOW": "اللي محتاج تعرفه",
  "No. ShifAI is not an emergency service. If you experience severe or urgent symptoms, seek immediate medical attention instead of relying on an online assessment.": "لأ، شِفاي مش خدمة طوارئ. لو عندك أعراض شديدة أو طارئة، اطلب رعاية طبية فورًا ومتستناش نتيجة تقييم أونلاين.",
  "No. ShifAI provides informational, AI-assisted screening and assessment results. These results are not a medical diagnosis and should not replace advice from a qualified healthcare professional.": "لأ، شِفاي بيقدّم تقييمات وفحوصات مبدئية بمساعدة الذكاء الاصطناعي للتوعية الصحية. النتائج دي مش تشخيص طبي ومش بديل عن استشارة طبيب أو مختص مؤهل.",
  "ONLINE PHARMACY": "الصيدلية الأونلاين",
  "One connected experience": "خدمات صحية متكاملة",
  "Online Pharmacy": "الصيدلية الأونلاين",
  "Open the pharmacy": "ادخل الصيدلية",
  "Open the pharmacy to browse products": "ادخل الصيدلية وشوف المنتجات",
  "Our AI-powered tools process the information and provide an easy-to-understand assessment.": "أدواتنا بتحلل المعلومات بالذكاء الاصطناعي وبتقدّم لك تقييم مبدئي سهل تفهمه.",
  "PHARMACY CATEGORIES": "أقسام الصيدلية",
  "Participating pharmacies may offer different prices for the same product. ShifAI brings the available offers together so you can compare them before choosing.": "ممكن تلاقي نفس المنتج بسعر مختلف من صيدلية للتانية. شِفاي بيجمع لك الأسعار المتاحة عشان تقارن بينها قبل ما تختار.",
  "Partner pharmacies": "الصيدليات المشاركة",
  "Pharmacy": "الصيدلية",
  "Pharmacy Home": "الصفحة الرئيسية للصيدلية",
  "Pharmacy catalogue data": "بيانات منتجات الصيدليات",
  "Pharmacy categories": "أقسام الصيدلية",
  "Pharmacy hot deals": "أحدث عروض الصيدليات",
  "Pharmacy price comparison": "مقارنة أسعار الصيدليات",
  "Pharmacy product information is supplied through the platform's synchronization services. The displayed information reflects the latest data received from participating pharmacies and may not represent their current shelf availability.": "بيانات المنتجات بتتحدّث من خلال المزامنة مع الصيدليات المشاركة. اللي بتشوفه هو آخر بيانات وصلتنا، ومش بالضرورة يعكس التوفّر الفعلي للمنتج دلوقتي.",
  "Price at {n} pharmacies": "الأسعار في {n} صيدلية",
  "Prices differ between pharmacies": "الأسعار بتختلف من صيدلية للتانية",
  "Prices reflect the latest information received from each pharmacy. Confirm current price and availability with the pharmacy.": "الأسعار المعروضة حسب آخر تحديث وصلنا من كل صيدلية. اتأكد من السعر الحالي والتوفّر قبل الشراء.",
  "Privacy Policy": "سياسة الخصوصية",
  "Receive accessible assessment results that help you better understand your health information.": "شوف نتائج واضحة وسهلة الفهم تساعدك تعرف أكتر عن صحتك.",
  "Reduced prices reported by our partner pharmacies.": "شوف آخر الخصومات اللي وصلتنا من الصيدليات المشاركة.",
  "Reduced prices reported by pharmacies": "آخر الخصومات اللي وصلتنا",
  "Responsible AI": "ذكاء اصطناعي مسؤول",
  "Responsible health information": "معلومات صحية بمسؤولية",
  "Responsible healthcare": "رعاية صحية بمسؤولية",
  "Review your results and use the information to have a more informed conversation with a healthcare professional.": "راجع نتائجك واستخدم المعلومات دي عشان تناقش حالتك مع طبيب أو مختص بوعي أكتر.",
  "SEE THE DIFFERENCE": "شوف الفرق بنفسك",
  "SHIFAI ECOSYSTEM": "منظومة شِفاي",
  "START WITH SHIFAI": "ابدأ مع شِفاي",
  "Same product.": "نفس المنتج،",
  "Screening support, not diagnosis.": "تقييم مبدئي، مش تشخيص.",
  "Scroll left": "المنتجات السابقة",
  "Scroll right": "المنتجات التالية",
  "Search healthcare products and medicines, compare prices reported by participating pharmacies, and explore available options in one convenient place.": "دوّر على الأدوية والمنتجات الصحية، وقارن الأسعار اللي وصلتنا من الصيدليات المشاركة، وشوف اختياراتك كلها في مكان واحد.",
  "Search medicines or scan a barcode number…": "دوّر باسم الدوا أو امسح الباركود…",
  "Secure platform": "منصة آمنة",
  "See price": "شوف السعر",
  "Services": "الخدمات",
  "ShifAI brings AI-assisted health assessments and online pharmacy access together in one digital healthcare experience.": "شِفاي بيجمع لك التقييمات الصحية بمساعدة الذكاء الاصطناعي وخدمات الصيدلية الأونلاين في تجربة واحدة.",
  "ShifAI brings AI-assisted health assessments, medical image analysis, laboratory insights, and pharmacy price comparison together in one connected healthcare experience.": "مع شِفاي، تقدر تفهم صحتك بشكل أحسن، من التقييمات بمساعدة الذكاء الاصطناعي وتحليل الأشعة ونتائج التحاليل، لحد مقارنة أسعار الصيدليات — كل ده في مكان واحد.",
  "ShifAI brings health assessments and pharmacy access into one organized platform, making it easier to find relevant digital health services and compare prices for the products you need.": "شِفاي بيجمع التقييمات الصحية وخدمات الصيدلية في منصة واحدة، عشان توصل بسهولة للخدمة اللي محتاجها وتقارن أسعار المنتجات المناسبة ليك.",
  "ShifAI is a digital healthcare platform that brings AI-assisted health assessment tools and online pharmacy services together in one place.": "شِفاي منصة رعاية صحية رقمية بتجمع أدوات التقييم الصحي بمساعدة الذكاء الاصطناعي وخدمات الصيدلية الأونلاين، كلها في مكان واحد.",
  "ShifAI is designed to make health information and digital healthcare services easier to access. AI-generated screening outputs can support awareness, but they should never be used alone to make decisions about diagnosis or treatment.": "شِفاي معمول عشان يسهّل عليك الوصول للمعلومات والخدمات الصحية. نتائج الفحص بالذكاء الاصطناعي ممكن تساعدك تفهم حالتك بشكل مبدئي، لكن متعتمدش عليها لوحدها في قرارات التشخيص أو العلاج.",
  "ShifAI is not an emergency service and does not replace professional medical advice, diagnosis, or treatment. Do not delay seeking medical attention because of an AI result. For severe or urgent symptoms, seek immediate medical care.": "شِفاي مش خدمة طوارئ، ومش بديل عن الاستشارة الطبية أو التشخيص أو العلاج. متأجلش طلب المساعدة الطبية بسبب نتيجة الذكاء الاصطناعي. لو عندك أعراض شديدة أو طارئة، اطلب رعاية طبية فورًا.",
  "ShifAI's digital health tools are intended to provide informational and AI-assisted assessments and are not a substitute for professional medical advice, diagnosis, or treatment.": "أدوات شِفاي الصحية هدفها التوعية وتقديم تقييمات مبدئية بمساعدة الذكاء الاصطناعي، ومش بديل عن الاستشارة الطبية أو التشخيص أو العلاج.",
  "Sign in to access your account.": "سجّل دخولك عشان توصل لحسابك.",
  "Skin Analysis Checker": "تقييم صحة البشرة والجلد",
  "Start Assessment": "ابدأ التقييم",
  "Start with a category and explore products available through our participating pharmacies.": "اختار القسم اللي يناسبك وشوف المنتجات المتاحة عند الصيدليات المشاركة.",
  "Symptom Checker": "تقييم الأعراض",
  "TRUST AND TRANSPARENCY": "الثقة والشفافية",
  "Take the next step toward understanding your health.": "خد أول خطوة عشان تفهم صحتك أكتر.",
  "Technology to inform. Professionals to guide care.": "التكنولوجيا تساعدك تفهم، والمتخصصين يرشدّوك للرعاية المناسبة.",
  "Tell us about your health": "احكيلنا عن صحتك",
  "Understand": "افهم النتيجة",
  "Understand the role and limitations of AI-assisted screening tools.": "اعرف إزاي أدوات الذكاء الاصطناعي ممكن تساعدك، وإيه حدودها.",
  "Understand your next step": "اعرف خطوتك الجاية",
  "Upload an X-ray and use AI-powered image analysis to screen for possible fractures.": "ارفع صورة الأشعة، واستخدم الذكاء الاصطناعي للفحص المبدئي للكسور المحتملة.",
  "View Offers": "شوف العروض",
  "View all assessments": "شوف كل التقييمات",
  "View all offers": "شوف كل العروض",
  "View deals": "شوف العروض",
  "Visit Pharmacy": "ادخل الصيدلية",
  "What are you looking for?": "بتدور على إيه؟",
  "What health assessments are available?": "إيه التقييمات الصحية المتاحة؟",
  "What is ShifAI?": "يعني إيه شِفاي؟",
  "X-ray Analysis": "تحليل الأشعة",
  "Yes. The online pharmacy lets you browse available products and compare prices reported by participating pharmacies. Product availability and prices may change, so confirm details with the pharmacy before purchasing.": "أيوه، تقدر تشوف المنتجات وتقارن الأسعار اللي وصلتنا من الصيدليات المشاركة. السعر والتوفّر ممكن يتغيروا، فالأفضل تتأكد من الصيدلية قبل الشراء.",
  "You can explore symptom checking, X-ray analysis, and laboratory assessments. Additional specialized health assessment tools may also be available through the platform.": "تقدر تستكشف تقييم الأعراض وتحليل الأشعة وتقييم نتائج التحاليل. وممكن كمان تلاقي تقييمات صحية متخصصة تانية على المنصة.",
  "Your healthcare journey,": "رحلتك مع صحتك،",
  "now connected to your pharmacy.": "دلوقتي مرتبطة بصيدليتك.",
  "partner pharmacies": "صيدلية مشاركة",
  "product categories": "قسم منتجات",
  "understands you.": "بتفهمك.",
  "{n} pharmacies connected": "عدد الصيدليات المتصلة: {n}",
  "{n} products on offer": "فيه {n} منتج عليه عرض",
  "Recently checked": "منتجات شوفتها مؤخرًا",
  "Products you have viewed recently.": "ارجع بسهولة للمنتجات اللي فتحتها قبل كده.",
  "Categories are not available right now.": "أقسام الصيدلية مش متاحة دلوقتي.",
  "Account": "حسابي",
  "Your ShifAI account": "حسابك في شِفاي",
  "Sign in or manage your account.": "سجّل دخولك أو تابع حسابك.",
  "Open menu": "افتح القائمة",
  "Close menu": "اقفل القائمة",
  "pharmacy": "صيدلية",
  "pharmacies": "صيدلية"
}


// Egyptian Arabic is scoped to this page; other pages retain their own translations.
function useHomeLanguage() {
  const context = useLanguage()
  const t: typeof context.t = (key, params) => {
    const localized = context.language === "ar" ? HOME_AR_EG[key] : undefined
    if (typeof localized !== "string") return context.t(key, params)

    return localized.replace(/\{(\w+)\}/g, (match, name: string) => {
      const values = params as Record<string, unknown> | undefined
      const value = values?.[name]
      return value == null ? match : String(value)
    })
  }
  return { ...context, t }
}

/* =========================================================
   STATIC CONTENT
   Health tool information is static.
   Pharmacy information comes from the live API.
========================================================= */

const assessmentServicesEn = [
  {
    title: "Skin Analysis Checker",
    description:
      "Describe your symptoms and receive an AI-assisted assessment to help you understand possible health concerns.",
    href: "/skin-checker",
    icon: HeartPulse,
    label: "AI Assessment",
  },
  {
    title: "X-ray Analysis",
    description:
      "Upload an X-ray and use AI-powered image analysis to screen for possible fractures.",
    href: "/x-ray",
    icon: ScanLine,
    label: "Image Analysis",
  },
  {
    title: "Lab Assessments",
    description:
      "Enter your laboratory results and explore AI-assisted risk assessments across several health conditions.",
    href: "/lab-assessments",
    icon: FlaskConical,
    label: "Clinical Data",
  },
]

const stepsEn = [
  {
    number: "01",
    title: "Tell us about your health",
    description:
      "Enter symptoms, laboratory values, or upload an X-ray depending on the assessment you choose.",
    icon: HeartPulse,
  },
  {
    number: "02",
    title: "Let ShifAI analyze",
    description:
      "Our AI-powered tools process the information and provide an easy-to-understand assessment.",
    icon: Brain,
  },
  {
    number: "03",
    title: "Understand your next step",
    description:
      "Review your results and use the information to have a more informed conversation with a healthcare professional.",
    icon: CheckCircle,
  },
]

const faqsEn = [
  {
    question: "What is ShifAI?",
    answer:
      "ShifAI is a digital healthcare platform that brings AI-assisted health assessment tools and online pharmacy services together in one place.",
  },
  {
    question: "Can ShifAI diagnose a medical condition?",
    answer:
      "No. ShifAI provides informational, AI-assisted screening and assessment results. These results are not a medical diagnosis and should not replace advice from a qualified healthcare professional.",
  },
  {
    question: "What health assessments are available?",
    answer:
      "You can explore symptom checking, X-ray analysis, and laboratory assessments. Additional specialized health assessment tools may also be available through the platform.",
  },
  {
    question: "Can I compare pharmacy prices?",
    answer:
      "Yes. The online pharmacy lets you browse available products and compare prices reported by participating pharmacies. Product availability and prices may change, so confirm details with the pharmacy before purchasing.",
  },
  {
    question: "Are pharmacy prices updated in real time?",
    answer:
      "Pharmacy product information is supplied through the platform's synchronization services. The displayed information reflects the latest data received from participating pharmacies and may not represent their current shelf availability.",
  },
  {
    question: "Is ShifAI an emergency medical service?",
    answer:
      "No. ShifAI is not an emergency service. If you experience severe or urgent symptoms, seek immediate medical attention instead of relying on an online assessment.",
  },
]

/* =========================================================
   HEADER
   Desktop: inline navigation + account dropdown.
   Mobile: account dropdown + slide-down menu.
========================================================= */

const NAV_LINKS = [
  { label: "Home", href: "/", icon: HeartPulse },
  { label: "Health Assessments", href: "/health-assessments", icon: FlaskConical },
  { label: "Pharmacy", href: "/pharmacy", icon: ShoppingBag },
  { label: "Services", href: "/services", icon: Sparkles },
  { label: "About", href: "/about", icon: ShieldCheck },
]

function HomeHeader() {
  const { t } = useHomeLanguage()
  const pathname = usePathname()
  const [open, setOpen] = useState<"menu" | "account" | null>(null)
  const header = useRef<HTMLElement>(null)
  const menuButton = useRef<HTMLButtonElement>(null)
  const accountButton = useRef<HTMLButtonElement>(null)

  useEffect(() => setOpen(null), [pathname])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (!header.current?.contains(event.target as Node)) setOpen(null)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return
      setOpen(null)
        ; (open === "menu" ? menuButton : accountButton).current?.focus()
    }
    document.addEventListener("pointerdown", onPointerDown)
    document.addEventListener("keydown", onKeyDown)
    return () => {
      document.removeEventListener("pointerdown", onPointerDown)
      document.removeEventListener("keydown", onKeyDown)
    }
  }, [open])

  // Close after following any link inside a panel.
  const closeOnLink = (event: { target: EventTarget }) => {
    if ((event.target as HTMLElement).closest("a")) setOpen(null)
  }

  return (
    <header ref={header} className="sticky top-0 z-50 border-b border-gray-100 bg-white/95 backdrop-blur-xl">
      <div className="container relative">
        <div className="flex h-16 items-center justify-between gap-2 sm:h-[72px] sm:gap-5">
          <div className="min-w-0 shrink">
            <Logo />
          </div>

          <nav aria-label={t("Main navigation")} className="hidden items-center gap-5 lg:flex xl:gap-7">
            {NAV_LINKS.map((link) => {
              const active = pathname === link.href
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className={`text-sm transition-colors ${active ? "font-bold text-primary" : "font-medium text-gray-500 hover:text-secondary"}`}
                >
                  {t(link.label)}
                </Link>
              )
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <div className="hidden sm:block">
              <LanguageSwitcher />
            </div>

            {/* Account dropdown */}
            <div className="sm:relative">
              <button
                ref={accountButton}
                type="button"
                aria-expanded={open === "account"}
                aria-controls="home-account-panel"
                onClick={() => setOpen(open === "account" ? null : "account")}
                className="flex h-11 items-center gap-2 rounded-full bg-primary p-1.5 text-sm font-bold text-white shadow-lg shadow-primary/25 transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 md:pe-4"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/20">
                  <UserRound className="h-4 w-4" />
                </span>
                <span className="sr-only md:not-sr-only">{t("Account")}</span>
                <ChevronDown className={`hidden h-4 w-4 transition-transform md:block ${open === "account" ? "rotate-180" : ""}`} />
              </button>

              {/* Always mounted, so AuthStateHandler keeps running while hidden. */}
              <div
                id="home-account-panel"
                onClick={closeOnLink}
                className={`absolute inset-x-4 top-full z-50 mt-2 rounded-2xl border border-gray-100 bg-white shadow-2xl transition-all duration-200 motion-reduce:transition-none sm:inset-x-auto sm:end-0 sm:w-72 ${open === "account" ? "visible translate-y-0 opacity-100" : "invisible -translate-y-2 opacity-0"}`}
              >
                <div className="flex items-center gap-3 rounded-t-2xl bg-secondary p-4 text-white">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary">
                    <UserRound className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-sm font-bold">{t("Your ShifAI account")}</p>
                    <p className="mt-0.5 text-xs text-gray-300">{t("Sign in or manage your account.")}</p>
                  </div>
                </div>

                <div className="home-auth p-4">
                  <AuthStateHandler />
                </div>
              </div>
            </div>

            <button
              ref={menuButton}
              type="button"
              aria-label={open === "menu" ? t("Close menu") : t("Open menu")}
              aria-expanded={open === "menu"}
              aria-controls="home-mobile-menu"
              onClick={() => setOpen(open === "menu" ? null : "menu")}
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-gray-200 text-secondary lg:hidden"
            >
              {open === "menu" ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile and tablet menu */}
      <div
        id="home-mobile-menu"
        onClick={closeOnLink}
        className={`absolute inset-x-0 top-full max-h-[calc(100dvh-64px)] overflow-y-auto border-b border-gray-100 bg-white shadow-xl lg:hidden ${open === "menu" ? "block" : "hidden"}`}
      >
        <nav aria-label={t("Main navigation")} className="container grid gap-1 py-3 sm:grid-cols-2">
          {NAV_LINKS.map((link) => {
            const Icon = link.icon
            const active = pathname === link.href
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-[52px] items-center gap-3 rounded-xl px-3 text-sm font-semibold ${active ? "bg-primary/10 text-primary" : "text-secondary hover:bg-gray-50"}`}
              >
                <Icon className="h-5 w-5 text-primary" />
                {t(link.label)}
              </Link>
            )
          })}
        </nav>
        <div className="container flex justify-center border-t border-gray-100 py-4 sm:hidden">
          <LanguageSwitcher />
        </div>
      </div>
    </header>
  )
}

/* =========================================================
   HOME PAGE
========================================================= */

export default function Home() {
  const { language, t } = useHomeLanguage()

  const assessmentServices = assessmentServicesEn.map((item) => ({
    ...item,
    title: t(item.title),
    description: t(item.description),
    label: t(item.label),
  }))
  const steps = stepsEn.map((item) => ({
    ...item,
    title: t(item.title),
    description: t(item.description),
  }))
  const faqs = faqsEn.map((item) => ({
    question: t(item.question),
    answer: t(item.answer),
  }))

  /* ---------- Live pharmacy data ---------- */

  const categories = useAsync(
    (signal) => fetchCategories(undefined, signal),
    "home-categories"
  )

  const discounts = useAsync(
    (signal) => fetchDiscounts({ limit: 66 }, signal),
    "home-discounts"
  )

  const feed = useProductFeed({}, 132)

  const deals = useMemo(
    () =>
      groupProducts(discounts.data?.items ?? [])
        .filter((product) => product.maxDiscount && isRealProduct(product))
        .sort(
          (a, b) =>
            (b.maxDiscount ?? 0) - (a.maxDiscount ?? 0)
        ),
    [discounts.data]
  )

  const sample = useMemo(
    () => feed.groups.filter(isRealProduct),
    [feed.groups]
  )

  const cats = useMemo(
    () => sortCategories(categories.data ?? []),
    [categories.data]
  )

  const [pharmacyCount, setPharmacyCount] = useState(0)
  const [openFaq, setOpenFaq] = useState<number | null>(0)
  const [recentlyViewed, setRecentlyViewed] = useState<MarketProduct[]>([])

  // Reuse the pharmacy's actual product browsing history.
  useEffect(() => {
    const updateHistory = () => setRecentlyViewed(getRecentlyViewed())
    updateHistory()
    window.addEventListener("pharmacy-recently-viewed-updated", updateHistory)
    window.addEventListener("storage", updateHistory)
    return () => {
      window.removeEventListener("pharmacy-recently-viewed-updated", updateHistory)
      window.removeEventListener("storage", updateHistory)
    }
  }, [])

  // Read client-only cache after mount to avoid hydration mismatches.
  useEffect(() => {
    setPharmacyCount(getKnownPharmacies().length)
  }, [feed.items])

  const showcase = useMemo(
    () =>
      sample
        .filter(
          (product) =>
            product.offerCount > 1 && savingsPct(product) >= 1
        )
        .sort((a, b) => savingsPct(b) - savingsPct(a))[0],
    [sample]
  )

  // Sort offers by image availability without changing history recency.
  const spotlight = useMemo(
    () => [...deals].sort(
      (a, b) => Number(Boolean(b.imageUrl)) - Number(Boolean(a.imageUrl))
    ),
    [deals]
  )

  const spotlightLoading = deals.length === 0 && discounts.loading

  const footerPharmacyLinks: [string, string][] = [
    [t("Pharmacy Home"), "/pharmacy"],
    ...cats.slice(0, 3).map(
      (category): [string, string] => [
        t(friendlyCategory(categoryNameOf(category))),
        `/pharmacy/category/${encodeURIComponent(categoryKeyOf(category))}`,
      ]
    ),
    [t("Deals & Offers"), "/pharmacy#deals"],
  ]

  return (
    <div lang={language === "ar" ? "ar-EG" : "en"} dir={language === "ar" ? "rtl" : "ltr"} className="home-page min-h-screen overflow-x-clip bg-white text-secondary">
      <MotionStyles />
      {/* Letter spacing breaks joined Arabic letters. */}
      <style>{`
        .home-page[dir="rtl"] * { letter-spacing: 0 !important; }
        .home-auth > * { display: flex; width: 100%; flex-direction: column; align-items: stretch; gap: 0.5rem; }
        .home-auth > * > a, .home-auth > * > button { width: 100%; justify-content: center; min-height: 44px; }
      `}</style>

      <HomeHeader />

      <main>
        {/* =====================================================
            HERO
        ===================================================== */}

        <section className="relative isolate overflow-hidden bg-secondary">
          <div className="mc-float-slow pointer-events-none absolute -right-44 -top-48 h-[560px] w-[560px] rounded-full bg-primary/[0.12] blur-3xl" />
          <div className="pointer-events-none absolute -bottom-64 -left-40 h-[480px] w-[480px] rounded-full bg-primary/[0.07] blur-3xl" />

          <div className="container relative">
            <div className="grid grid-cols-1 items-center gap-10 py-10 sm:py-16 lg:min-h-[600px] lg:grid-cols-[1.05fr_0.95fr] lg:gap-14 lg:py-20">
              {/* Hero copy */}

              <div className="min-w-0 max-w-[660px]">
                <Reveal>
                  <div className="mb-7 inline-flex items-center gap-2.5 rounded-full border border-primary/20 bg-primary/10 px-4 py-2">
                    <Sparkles className="h-3.5 w-3.5 text-primary" />
                    <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
                      {t("Intelligent healthcare")}
                    </span>
                  </div>
                </Reveal>

                <Reveal delay={80}>
                  <h1 className="text-[clamp(2.125rem,10vw,2.75rem)] font-bold leading-[1.15] tracking-[-0.035em] text-white sm:text-[56px] sm:leading-[1.07] lg:text-[clamp(3.25rem,5vw,4.125rem)]">
                    {t("Healthcare that")}
                    <br />
                    <span className="text-primary">
                      {t("understands you.")}
                    </span>
                  </h1>
                </Reveal>

                <Reveal delay={160}>
                  <p className="mt-7 max-w-[550px] text-base leading-8 text-gray-300 sm:text-[17px]">
                    {t("ShifAI brings AI-assisted health assessments, medical image analysis, laboratory insights, and pharmacy price comparison together in one connected healthcare experience.")}
                  </p>
                </Reveal>

                <Reveal delay={320}>
                  <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3 text-xs font-medium text-gray-400">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-primary" />
                      {t("Secure platform")}
                    </div>

                    <div className="flex items-center gap-2">
                      <Brain className="h-4 w-4 text-primary" />
                      {t("AI-assisted insights")}
                    </div>

                    <div className="flex items-center gap-2">
                      <PackageCheck className="h-4 w-4 text-primary" />
                      {t("Pharmacy price comparison")}
                    </div>
                  </div>
                </Reveal>
              </div>

              <Reveal delay={180} y={32} className="min-w-0">
                <HomeMediGuide />
              </Reveal>
            </div>
          </div>
        </section>

        {/* =====================================================
            LIVE CATEGORY TICKER
        ===================================================== */}

        {cats.length > 0 && (
          <section
            className="border-b border-gray-100 bg-white py-4"
            aria-label={t("Pharmacy categories")}
          >
            <div className="container flex items-center gap-4">
              <span className="hidden shrink-0 text-[10px] font-bold uppercase tracking-[0.16em] text-gray-400 sm:block">
                {t("Explore pharmacy")}
              </span>

              <div className="min-w-0 flex-1">
                <div dir="ltr">
                  <Marquee>
                    {cats.map((category) => {
                      const raw = categoryNameOf(category)
                      const Icon = categoryIcon(raw)

                      return (
                        <Link
                          key={categoryKeyOf(category)}
                          dir={language === "ar" ? "rtl" : "ltr"}
                          href={`/pharmacy/category/${encodeURIComponent(categoryKeyOf(category))}`}
                          className="flex shrink-0 items-center gap-2 rounded-full border border-gray-200 bg-white px-4 py-2 text-xs font-semibold text-secondary transition-colors hover:border-primary hover:text-primary"
                        >
                          <Icon className="h-3.5 w-3.5 text-primary" />
                          {t(friendlyCategory(raw))}
                        </Link>
                      )
                    })}
                  </Marquee>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* =====================================================
            PLATFORM INTRO
        ===================================================== */}

        <section className="border-b border-gray-100 bg-white">
          <div className="container py-10">
            <div className="grid gap-8 md:grid-cols-3 md:divide-x rtl:md:divide-x-reverse md:divide-gray-100">
              <Reveal>
                <PlatformPoint
                  number="01"
                  title={t("Assess")}
                  description={t("Explore symptoms, laboratory information and medical images with AI-assisted tools.")}
                />
              </Reveal>

              <Reveal delay={100}>
                <PlatformPoint
                  number="02"
                  title={t("Understand")}
                  description={t("Receive accessible assessment results that help you better understand your health information.")}
                />
              </Reveal>

              <Reveal delay={200}>
                <PlatformPoint
                  number="03"
                  title={t("Access")}
                  description={t("Connect your digital healthcare experience with real pharmacy products and price comparisons.")}
                />
              </Reveal>
            </div>
          </div>
        </section>

        {/* =====================================================
            HEALTH ASSESSMENTS
        ===================================================== */}

        <section
          id="assessments"
          className="scroll-mt-24 bg-white py-14 md:py-24"
        >
          <div className="container">
            <Reveal>
              <SectionHeading
                eyebrow={t("HEALTH ASSESSMENTS")}
                title={t("Healthcare tools in one place")}
                description={t("Explore ShifAI's digital health services and choose the assessment that matches what you need.")}
              />
            </Reveal>

            <div className="mt-12 grid gap-5 lg:grid-cols-3">
              {assessmentServices.map((service, index) => {
                const Icon = service.icon

                return (
                  <Reveal
                    key={service.title}
                    delay={index * 110}
                    className="h-full"
                  >
                    <Link
                      href={service.href}
                      className="group block h-full"
                    >
                      <article className="relative h-full overflow-hidden rounded-2xl border border-gray-200 bg-white p-7 transition-all duration-300 hover:-translate-y-1.5 hover:border-primary/40 hover:shadow-xl">
                        <div className="pointer-events-none absolute -right-5 -top-5 h-32 w-32 rounded-full bg-primary/[0.045] blur-2xl transition-all group-hover:bg-primary/[0.12]" />

                        <div className="relative">
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex h-13 w-13 items-center justify-center rounded-xl bg-primary/10 p-3 transition-transform duration-300 group-hover:scale-110">
                              <Icon className="h-7 w-7 text-primary" />
                            </div>

                            <span className="rounded-full bg-gray-50 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-500">
                              {service.label}
                            </span>
                          </div>

                          <h3 className="mt-7 text-xl font-bold text-secondary">
                            {service.title}
                          </h3>

                          <p className="mt-3 text-sm leading-7 text-gray-600">
                            {service.description}
                          </p>

                          <div className="mt-7 flex items-center text-sm font-bold text-primary">
                            {t("Explore assessment")}
                            <ArrowRight className="rtl:rotate-180 ms-2 h-4 w-4 transition-transform group-hover:translate-x-1 rtl:group-hover:-translate-x-1" />
                          </div>
                        </div>
                      </article>
                    </Link>
                  </Reveal>
                )
              })}
            </div>

            <Reveal delay={250}>
              <div className="mt-8 flex flex-col items-center justify-between gap-4 rounded-2xl border border-gray-100 bg-gray-50 p-6 sm:flex-row">
                <div>
                  <h3 className="font-bold text-secondary">
                    {t("Looking for more health tools?")}
                  </h3>
                  <p className="mt-1 text-sm text-gray-500">
                    {t("Explore the full range of ShifAI health assessments.")}
                  </p>
                </div>

                <Button asChild variant="outline" className="border-gray-300 bg-white text-secondary hover:border-primary hover:text-primary">
                  <Link href="/health-assessments">
                    {t("View all assessments")}
                    <ArrowRight className="ms-2 h-4 w-4 rtl:rotate-180" />
                  </Link>
                </Button>
              </div>
            </Reveal>
          </div>
        </section>

        {/* =====================================================
            PHARMACY FEATURE — LIVE DATA
        ===================================================== */}

        <section
          id="pharmacy"
          className="overflow-hidden bg-[#f6faf8] py-14 md:py-24"
        >
          <div className="container">
            <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:gap-14">
              <div>
                <Reveal>
                  <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-primary/15 bg-primary/10 px-4 py-2 text-xs font-bold tracking-wide text-primary">
                    <ShoppingBag className="h-4 w-4" />
                    {t("ONLINE PHARMACY")}
                  </div>
                </Reveal>

                <Reveal delay={80}>
                  <h2 className="max-w-xl text-3xl font-bold leading-tight tracking-tight text-secondary sm:text-4xl md:text-5xl">
                    {t("Your healthcare journey,")}
                    <span className="block text-primary">
                      {t("now connected to your pharmacy.")}
                    </span>
                  </h2>
                </Reveal>

                <Reveal delay={160}>
                  <p className="mt-6 max-w-xl text-base leading-8 text-gray-600">
                    {t("Search healthcare products and medicines, compare prices reported by participating pharmacies, and explore available options in one convenient place.")}
                  </p>
                </Reveal>

                <Reveal delay={240}>
                  <div className="mt-8 max-w-xl">
                    <SearchBox
                      large
                      placeholder={t("Search medicines or scan a barcode number…")}
                    />
                  </div>
                </Reveal>

                {(pharmacyCount > 0 || cats.length > 0) && (
                  <Reveal delay={300}>
                    <div className="mt-8 flex flex-wrap gap-10">
                      {pharmacyCount > 0 && (
                        <div>
                          <p className="text-3xl font-bold text-secondary">
                            <CountUp to={pharmacyCount} />
                          </p>
                          <p className="mt-1 text-xs text-gray-500">
                            {t("partner pharmacies")}
                          </p>
                        </div>
                      )}

                      {cats.length > 0 && (
                        <div>
                          <p className="text-3xl font-bold text-secondary">
                            <CountUp to={cats.length} />
                          </p>
                          <p className="mt-1 text-xs text-gray-500">
                            {t("product categories")}
                          </p>
                        </div>
                      )}
                    </div>
                  </Reveal>
                )}

                <Reveal delay={360}>
                  <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                    <Button
                      asChild
                      size="lg"
                      className="w-full bg-primary text-white shadow-lg shadow-primary/15 transition-transform hover:-translate-y-0.5 hover:bg-primary/90 sm:w-auto"
                    >
                      <Link href="/pharmacy">
                        {t("Explore Pharmacy")}
                        <ArrowRight className="ms-2 h-4 w-4 rtl:rotate-180" />
                      </Link>
                    </Button>

                    <Button
                      asChild
                      size="lg"
                      variant="outline"
                      className="w-full border-gray-300 bg-white text-secondary transition-transform hover:-translate-y-0.5 hover:border-primary hover:text-primary sm:w-auto"
                    >
                      <Link href="/pharmacy#deals">
                        {t("View Offers")}
                        <Tag className="ms-2 h-4 w-4 rtl:rotate-180" />
                      </Link>
                    </Button>
                  </div>
                </Reveal>
              </div>

              {/* Live pharmacy panel */}

              <Reveal delay={150} y={32}>
                <div className="relative">
                  <div className="pointer-events-none absolute -inset-5 rounded-[40px] bg-primary/[0.06] blur-2xl" />

                  <div className="relative rounded-[28px] border border-gray-200 bg-white p-5 shadow-2xl md:p-7">
                    <div className="flex items-center justify-between border-b border-gray-100 pb-5">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-gray-400">
                          {t("Pharmacy")}
                        </p>
                        <h3 className="mt-1 text-xl font-bold text-secondary">
                          {t("What are you looking for?")}
                        </h3>
                      </div>

                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10">
                        <ShoppingBag className="h-5 w-5 text-primary" />
                      </div>
                    </div>

                    <div className="mt-5 grid grid-cols-2 gap-3">
                      {categories.loading ? (
                        Array.from({ length: 4 }, (_, index) => (
                          <div
                            key={index}
                            className="h-[166px] animate-pulse rounded-xl bg-gray-100"
                          />
                        ))
                      ) : cats.length > 0 ? (
                        cats.slice(0, 4).map((category) => {
                          const raw = categoryNameOf(category)

                          return (
                            <Link
                              key={categoryKeyOf(category)}
                              href={`/pharmacy/category/${encodeURIComponent(categoryKeyOf(category))}`}
                              className="group relative overflow-hidden rounded-xl border border-gray-100 bg-gray-50 p-3 transition-all hover:-translate-y-0.5 hover:border-primary/20 hover:bg-primary/[0.03] sm:p-4"
                            >
                              <HomeCategoryPhoto category={category} compact />
                              <ChevronRight className="absolute end-4 top-4 h-4 w-4 rtl:rotate-180 text-gray-400 transition-transform group-hover:translate-x-1 rtl:group-hover:-translate-x-1 group-hover:text-primary" />

                              <p className="mt-3 text-sm font-bold text-secondary">
                                {t(friendlyCategory(raw))}
                              </p>

                              <p className="mt-1 text-[11px] leading-5 text-gray-500">
                                {typeof category.pharmacy_count === "number" &&
                                  category.pharmacy_count > 0
                                  ? t("At {n} pharmacies", { n: category.pharmacy_count })
                                  : t("Browse products")}
                              </p>
                            </Link>
                          )
                        })
                      ) : (
                        <Link
                          href="/pharmacy"
                          className="col-span-2 rounded-xl border border-dashed border-gray-200 p-6 text-center text-sm font-semibold text-primary"
                        >
                          {t("Open the pharmacy to browse products")}
                        </Link>
                      )}
                    </div>

                    <div className="mt-5 flex items-center justify-between gap-3 rounded-xl bg-secondary px-4 py-4 text-white">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10">
                          <Tag className="h-4 w-4 text-primary" />
                        </div>

                        <div className="min-w-0">
                          <p className="text-xs font-bold">
                            {deals.length > 0
                              ? t("{n} products on offer", { n: deals.length })
                              : t("Prices differ between pharmacies")}
                          </p>

                          <p className="mt-1 text-[10px] text-gray-400">
                            {deals.length > 0
                              ? t("Reduced prices reported by pharmacies")
                              : t("Compare before you choose")}
                          </p>
                        </div>
                      </div>

                      <Link
                        href={deals.length > 0 ? "/pharmacy#deals" : "/pharmacy"}
                        className="shrink-0 text-xs font-bold text-primary hover:underline"
                      >
                        {deals.length > 0 ? t("View deals") : t("Compare")}
                      </Link>
                    </div>
                  </div>

                  <div className="mc-float pointer-events-none absolute -bottom-5 -start-5 hidden rounded-2xl border border-gray-100 bg-white p-4 shadow-xl sm:block">
                    <div className="flex items-center gap-3">
                      <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-green-50">
                        <Store className="h-5 w-5 text-primary" />
                        <span className="absolute -right-0.5 -top-0.5 flex h-2.5 w-2.5">
                          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" />
                          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-green-500" />
                        </span>
                      </div>

                      <div>
                        <p className="text-xs font-bold text-secondary">
                          {pharmacyCount > 0
                            ? t("{n} pharmacies connected", { n: pharmacyCount })
                            : t("Partner pharmacies")}
                        </p>
                        <p className="mt-0.5 text-[10px] text-gray-500">
                          {t("Pharmacy catalogue data")}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </Reveal>
            </div>
          </div>
        </section>

        {/* =====================================================
            PRICE COMPARISON SHOWCASE
        ===================================================== */}

        {showcase && <PriceShowcase product={showcase} />}

        {/* =====================================================
            LIVE CATEGORIES
        ===================================================== */}

        <section className="bg-white py-14 md:py-24">
          <div className="container">
            <Reveal>
              <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
                <div>
                  <p className="text-xs font-bold tracking-[0.16em] text-primary">
                    {t("PHARMACY CATEGORIES")}
                  </p>

                  <h2 className="mt-3 text-3xl font-bold tracking-tight text-secondary md:text-4xl">
                    {t("Find what you need")}
                  </h2>

                  <p className="mt-3 max-w-xl text-sm leading-7 text-gray-600">
                    {t("Start with a category and explore products available through our participating pharmacies.")}
                  </p>
                </div>

                <Link
                  href="/pharmacy#categories"
                  className="group inline-flex items-center gap-2 text-sm font-bold text-primary"
                >
                  {t("Browse all categories")}
                  <ArrowRight className="rtl:rotate-180 h-4 w-4 transition-transform group-hover:translate-x-1 rtl:group-hover:-translate-x-1" />
                </Link>
              </div>
            </Reveal>

            <div className="mt-10 grid grid-cols-2 gap-4 lg:grid-cols-4">
              {categories.loading ? (
                Array.from({ length: 8 }, (_, index) => (
                  <div
                    key={index}
                    className="h-[250px] animate-pulse rounded-2xl bg-gray-100"
                  />
                ))
              ) : (
                cats.slice(0, 8).map((category, index) => {
                  const raw = categoryNameOf(category)

                  return (
                    <Reveal
                      key={categoryKeyOf(category)}
                      delay={(index % 4) * 80}
                      className="h-full"
                    >
                      <Link
                        href={`/pharmacy/category/${encodeURIComponent(categoryKeyOf(category))}`}
                        className="group block h-full"
                      >
                        <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white p-3 transition-all duration-300 hover:-translate-y-1.5 hover:border-primary/30 hover:shadow-lg sm:p-4">
                          <HomeCategoryPhoto category={category} />

                          <div className="flex flex-1 flex-col px-1 pb-2 pt-4 sm:px-2">
                            <h3 className="font-bold leading-snug text-secondary">
                              {t(friendlyCategory(raw))}
                            </h3>

                            <p className="mt-2 text-xs leading-5 text-gray-500 sm:text-sm">
                              {typeof category.pharmacy_count === "number" &&
                                category.pharmacy_count > 0
                                ? t("Available at {n} pharmacies", { n: category.pharmacy_count })
                                : t("Browse available products")}
                            </p>

                            <div className="mt-auto flex items-center pt-4 text-xs font-bold text-primary">
                              {t("Explore")}
                              <ArrowRight className="rtl:rotate-180 ms-1.5 h-3.5 w-3.5 transition-transform group-hover:translate-x-1 rtl:group-hover:-translate-x-1" />
                            </div>
                          </div>
                        </div>
                      </Link>
                    </Reveal>
                  )
                })
              )}
            </div>

            {!categories.loading && cats.length === 0 && (
              <p className="mt-10 rounded-2xl border border-dashed border-gray-200 p-8 text-center text-sm text-gray-500">
                {t("Categories are not available right now.")}{" "}
                <Link
                  href="/pharmacy"
                  className="font-bold text-primary"
                >
                  {t("Open the pharmacy")}
                </Link>
              </p>
            )}
          </div>
        </section>

        {/* =====================================================
            LIVE DEALS AND RECENTLY VIEWED PRODUCTS
        ===================================================== */}

        {(spotlightLoading || spotlight.length > 0 || recentlyViewed.length > 0) && (
          <section className="bg-gray-50 py-16 md:py-20">
            <div className="container space-y-12">
              <HomeProductRow
                title={t("Pharmacy hot deals")}
                subtitle={t("Reduced prices reported by our partner pharmacies.")}
                href="/pharmacy#deals"
                hrefLabel={t("View all offers")}
                products={spotlight}
                loading={spotlightLoading}
              />

              <HomeProductRow
                title={t("Recently checked")}
                subtitle={t("Products you have viewed recently.")}
                href="/pharmacy"
                hrefLabel={t("Browse the pharmacy")}
                products={recentlyViewed}
                loading={false}
              />
            </div>
          </section>
        )}

        {/* =====================================================
            CONNECTED HEALTHCARE
        ===================================================== */}

        <section className="bg-white py-14 md:py-24">
          <div className="container">
            <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-2 lg:gap-14">
              {/* Visual */}

              <Reveal className="relative order-2 lg:order-1">
                <div className="pointer-events-none absolute -inset-6 rounded-[40px] bg-primary/[0.05] blur-2xl" />

                <div className="relative rounded-[28px] border border-gray-200 bg-white p-6 shadow-xl md:p-8">
                  <div className="flex items-center justify-between border-b border-gray-100 pb-5">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-gray-400">
                        {t("SHIFAI ECOSYSTEM")}
                      </p>
                      <h3 className="mt-1 text-lg font-bold text-secondary">
                        {t("One connected experience")}
                      </h3>
                    </div>

                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
                      <HeartPulse className="h-5 w-5 text-primary" />
                    </div>
                  </div>

                  <div className="relative mt-7">
                    <div className="pointer-events-none absolute start-6 top-8 h-[calc(100%-64px)] w-px bg-primary/15" />

                    <ConnectedItem
                      icon={HeartPulse}
                      title={t("Health Assessment")}
                      description={t("Explore symptoms and health information.")}
                      active
                    />

                    <ConnectedItem
                      icon={FlaskConical}
                      title={t("Laboratory Results")}
                      description={t("Assess selected clinical measurements.")}
                    />

                    <ConnectedItem
                      icon={ScanLine}
                      title={t("Medical Image Analysis")}
                      description={t("Explore AI-assisted medical image screening.")}
                    />

                    <ConnectedItem
                      icon={ShoppingBag}
                      title={t("Online Pharmacy")}
                      description={t("Compare prices and availability across pharmacies.")}
                    />
                  </div>

                  <div className="mt-5 rounded-2xl bg-gray-50 p-4">
                    <div className="flex items-start gap-3">
                      <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" />

                      <div>
                        <p className="text-sm font-bold text-secondary">
                          {t("Designed as one platform")}
                        </p>

                        <p className="mt-1 text-xs leading-5 text-gray-500">
                          {t("Move between health tools and pharmacy services without leaving the ShifAI experience.")}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </Reveal>

              {/* Copy */}

              <div className="order-1 lg:order-2">
                <Reveal>
                  <p className="text-xs font-bold tracking-[0.16em] text-primary">
                    {t("CONNECTED CARE")}
                  </p>

                  <h2 className="mt-4 max-w-xl text-3xl font-bold leading-tight tracking-tight text-secondary sm:text-4xl md:text-5xl">
                    {t("More than individual tools.")}
                    <span className="block text-primary">
                      {t("A connected digital experience.")}
                    </span>
                  </h2>

                  <p className="mt-6 max-w-xl text-base leading-8 text-gray-600">
                    {t("ShifAI brings health assessments and pharmacy access into one organized platform, making it easier to find relevant digital health services and compare prices for the products you need.")}
                  </p>
                </Reveal>

                <div className="mt-8 space-y-5">
                  <Reveal delay={80}>
                    <BenefitRow
                      icon={Brain}
                      title={t("AI-assisted health tools")}
                      description={t("Explore specialized tools for symptoms, laboratory data and medical images.")}
                    />
                  </Reveal>

                  <Reveal delay={160}>
                    <BenefitRow
                      icon={ShoppingBag}
                      title={t("Integrated online pharmacy")}
                      description={t("Browse healthcare products and compare prices across participating pharmacies.")}
                    />
                  </Reveal>

                  <Reveal delay={240}>
                    <BenefitRow
                      icon={ShieldCheck}
                      title={t("Responsible health information")}
                      description={t("Understand the role and limitations of AI-assisted screening tools.")}
                    />
                  </Reveal>
                </div>

                <Reveal delay={300}>
                  <div className="mt-8">
                    <Button
                      asChild
                      variant="outline"
                      className="border-gray-300 text-secondary transition-transform hover:-translate-y-0.5 hover:border-primary hover:text-primary"
                    >
                      <Link href="/services">
                        {t("Explore ShifAI")}
                        <ArrowRight className="ms-2 h-4 w-4 rtl:rotate-180" />
                      </Link>
                    </Button>
                  </div>
                </Reveal>
              </div>
            </div>
          </div>
        </section>

        {/* =====================================================
            HOW IT WORKS
        ===================================================== */}

        <section className="bg-secondary py-20 text-white md:py-24">
          <div className="container">
            <Reveal>
              <SectionHeading
                dark
                eyebrow={t("HOW IT WORKS")}
                title={t("Healthcare made easier to navigate")}
                description={t("A simple flow from your information to an understandable result.")}
              />
            </Reveal>

            <div className="mt-14 grid gap-6 md:grid-cols-3">
              {steps.map((step, index) => {
                const Icon = step.icon

                return (
                  <Reveal
                    key={step.number}
                    delay={index * 120}
                    className="relative h-full"
                  >
                    {index < steps.length - 1 && (
                      <div className="pointer-events-none absolute start-[calc(100%-20px)] top-9 hidden h-px w-[40px] bg-white/10 md:block lg:w-[70px]" />
                    )}

                    <div className="h-full rounded-2xl border border-white/10 bg-white/[0.04] p-7 transition-all duration-300 hover:-translate-y-1 hover:bg-white/[0.07]">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold tracking-widest text-primary">
                          {step.number}
                        </span>

                        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10">
                          <Icon className="h-5 w-5 text-primary" />
                        </div>
                      </div>

                      <h3 className="mt-8 text-xl font-bold">
                        {step.title}
                      </h3>

                      <p className="mt-3 text-sm leading-7 text-gray-400">
                        {step.description}
                      </p>
                    </div>
                  </Reveal>
                )
              })}
            </div>
          </div>
        </section>

        {/* =====================================================
            FINAL CTA
        ===================================================== */}

        <section className="bg-white py-14 md:py-24">
          <div className="container">
            <Reveal>
              <div className="relative overflow-hidden rounded-[28px] bg-primary px-5 py-10 sm:px-7 sm:py-12 text-white shadow-2xl shadow-primary/20 md:px-12 md:py-16">
                <div className="mc-float-slow pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-white/10 blur-2xl" />
                <div className="pointer-events-none absolute -bottom-32 -left-20 h-64 w-64 rounded-full bg-secondary/20 blur-2xl" />

                <div className="relative grid items-center gap-10 lg:grid-cols-[1fr_auto]">
                  <div className="max-w-2xl">
                    <p className="text-xs font-bold tracking-[0.18em] text-white/70">
                      {t("START WITH SHIFAI")}
                    </p>

                    <h2 className="mt-4 text-3xl font-bold leading-tight md:text-4xl">
                      {t("Take the next step toward understanding your health.")}
                    </h2>

                    <p className="mt-4 max-w-xl leading-7 text-white/80">
                      {t("Explore an assessment, compare prices in the online pharmacy, or start discovering what ShifAI can offer.")}
                    </p>
                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row lg:flex-col">
                    <Button
                      asChild
                      size="lg"
                      className="w-full bg-white text-primary transition-transform hover:-translate-y-0.5 hover:bg-gray-100 sm:w-auto lg:w-full"
                    >
                      <Link href="/health-assessments">
                        {t("Start Assessment")}
                        <ArrowRight className="ms-2 h-4 w-4 rtl:rotate-180" />
                      </Link>
                    </Button>

                    <Button
                      asChild
                      size="lg"
                      variant="outline"
                      className="w-full border-white/30 bg-transparent text-white transition-transform hover:-translate-y-0.5 hover:bg-white hover:text-primary sm:w-auto"
                    >
                      <Link href="/pharmacy">
                        <ShoppingBag className="me-2 h-4 w-4" />
                        {t("Visit Pharmacy")}
                      </Link>
                    </Button>
                  </div>
                </div>
              </div>
            </Reveal>
          </div>
        </section>

        {/* =====================================================
            TRUST, SAFETY AND FAQ
        ===================================================== */}

        <section className="border-y border-gray-100 bg-[#f7f9fc] py-16 sm:py-20 lg:py-24">
          <div className="container grid grid-cols-1 gap-12 lg:grid-cols-[0.82fr_1.18fr] lg:gap-16">
            {/* Trust information */}

            <div>
              <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-primary">
                {t("TRUST AND TRANSPARENCY")}
              </p>

              <h2 className="text-3xl font-bold leading-tight tracking-tight text-secondary sm:text-4xl">
                {t("Technology to inform. Professionals to guide care.")}
              </h2>

              <p className="mt-5 text-sm leading-8 text-gray-600">
                {t("ShifAI is designed to make health information and digital healthcare services easier to access. AI-generated screening outputs can support awareness, but they should never be used alone to make decisions about diagnosis or treatment.")}
              </p>

              <div className="mt-7 rounded-2xl border border-amber-200 bg-amber-50 p-5">
                <div className="flex gap-3">
                  <ShieldCheck className="mt-0.5 h-6 w-6 shrink-0 text-amber-700" />

                  <div>
                    <h3 className="font-bold text-secondary">
                      {t("Important medical information")}
                    </h3>

                    <p className="mt-2 text-sm leading-7 text-gray-600">
                      {t("ShifAI is not an emergency service and does not replace professional medical advice, diagnosis, or treatment. Do not delay seeking medical attention because of an AI result. For severe or urgent symptoms, seek immediate medical care.")}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-5 flex items-center gap-3 rounded-2xl border border-gray-200 bg-white p-4">
                <LockKeyhole className="h-5 w-5 shrink-0 text-primary" />

                <p className="text-xs leading-6 text-gray-600">
                  {t("Access personal dashboard information by signing in to your account. Never share your password.")}
                </p>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-gray-200 bg-white p-4">
                  <ShieldCheck className="h-5 w-5 text-primary" />
                  <p className="mt-3 text-xs font-bold text-secondary">
                    {t("Responsible AI")}
                  </p>
                  <p className="mt-1 text-[11px] leading-5 text-gray-500">
                    {t("Screening support, not diagnosis.")}
                  </p>
                </div>

                <div className="rounded-xl border border-gray-200 bg-white p-4">
                  <LockKeyhole className="h-5 w-5 text-primary" />
                  <p className="mt-3 text-xs font-bold text-secondary">
                    {t("Account access")}
                  </p>
                  <p className="mt-1 text-[11px] leading-5 text-gray-500">
                    {t("Sign in to access your account.")}
                  </p>
                </div>
              </div>
            </div>

            {/* FAQ */}

            <div>
              <div className="mb-6">
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">
                  {t("NEED TO KNOW")}
                </p>

                <h2 className="mt-2 text-2xl font-bold text-secondary sm:text-3xl">
                  {t("Frequently asked questions")}
                </h2>

                <p className="mt-3 text-sm leading-7 text-gray-600">
                  {t("Learn more about ShifAI, its health assessment tools and pharmacy services.")}
                </p>
              </div>

              <div className="space-y-3">
                {faqs.map((faq, index) => {
                  const isOpen = openFaq === index

                  return (
                    <div
                      key={faq.question}
                      className={`overflow-hidden rounded-2xl border bg-white transition-all ${isOpen
                        ? "border-primary/30 shadow-sm"
                        : "border-gray-200"
                        }`}
                    >
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        aria-controls={`faq-answer-${index}`}
                        onClick={() =>
                          setOpenFaq(isOpen ? null : index)
                        }
                        className="flex w-full items-center justify-between gap-5 px-5 py-5 text-start"
                      >
                        <span className="text-sm font-bold leading-6 text-secondary sm:text-base">
                          {faq.question}
                        </span>

                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition ${isOpen
                            ? "bg-primary text-white"
                            : "bg-gray-100 text-gray-500"
                            }`}
                        >
                          <ChevronDown
                            className={`h-4 w-4 transition-transform ${isOpen ? "rotate-180" : ""
                              }`}
                          />
                        </span>
                      </button>

                      {isOpen && (
                        <div
                          id={`faq-answer-${index}`}
                          className="border-t border-gray-100 px-5 pb-5 pt-4 text-sm leading-7 text-gray-600"
                        >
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
      </main>

      {/* =====================================================
          FOOTER
      ===================================================== */}

      <footer className="bg-secondary text-white">
        <div className="container py-14">
          <div className="grid grid-cols-2 gap-x-5 gap-y-10 lg:grid-cols-[1.5fr_repeat(3,1fr)]">
            <div className="col-span-2 max-w-sm lg:col-span-1">
              <Logo />

              <p className="mt-5 text-sm leading-7 text-gray-400">
                {t("ShifAI brings AI-assisted health assessments and online pharmacy access together in one digital healthcare experience.")}
              </p>

              <div className="mt-6 flex flex-wrap gap-3">
                <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-gray-300">
                  <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                  {t("Responsible healthcare")}
                </div>

                <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-gray-300">
                  <Sparkles className="h-3.5 w-3.5 text-primary" />
                  {t("AI-assisted tools")}
                </div>
              </div>
            </div>

            <FooterColumn
              title={t("Health")}
              links={[
                [t("Health Assessments"), "/health-assessments"],
                [t("Symptom Checker"), "/symptom-checker"],
                [t("X-ray Analysis"), "/x-ray"],
                [t("Lab Assessments"), "/lab-assessments"],
                [t("Heart Assessment"), "/heart-assessment"],
                [t("Diabetes Risk"), "/diabetes-prediction"],
              ]}
            />

            <FooterColumn
              title={t("Pharmacy")}
              links={footerPharmacyLinks}
              icon={<ShoppingBag className="h-4 w-4 text-primary" />}
            />

            <FooterColumn
              title={t("Company")}
              links={[
                [t("About Us"), "/about"],
                [t("Services"), "/services"],
                [t("Contact Us"), "/contact"],
                [t("Careers"), "/careers"],
                [t("Privacy Policy"), "/privacy"],
              ]}
            />
          </div>

          <div className="mt-12 flex flex-col gap-5 border-t border-white/10 pt-7 md:flex-row md:items-center md:justify-between">
            <p className="text-xs text-gray-500">
              © {new Date().getFullYear()} ShifAI. {t("All rights reserved.")}
            </p>

            <div className="max-w-2xl text-start text-[11px] leading-5 text-gray-500 md:text-end">
              <strong className="text-gray-400">
                {t("Medical Disclaimer:")}
              </strong>{" "}
              {t("ShifAI's digital health tools are intended to provide informational and AI-assisted assessments and are not a substitute for professional medical advice, diagnosis, or treatment.")}
            </div>
          </div>
        </div>
      </footer>
    </div>
  )
}

/* =========================================================
   CATEGORY PHOTOS
   Use the dedicated category images in components/images.
   JFIF files should be copied to .jpg before compiling.
========================================================= */

const CATEGORY_PHOTOS: Array<{
  pattern: RegExp
  image: StaticImageData
}> = [
    // Put care categories first so that baby skincare remains baby care.
    { pattern: /\b(baby|babies|infant|newborn|mother and child|diaper|diapers|nappies|pediatric care)\b|اطفال|رضع|مواليد|حفاض/, image: babyPhoto },
    { pattern: /\b(skin\s*care|skincare|beauty|dermocosmetics|cosmetics|facial care)\b|العنايه بالبشره|العناية بالبشرة|البشره|البشرة|مستحضرات التجميل/, image: skincarePhoto },
    { pattern: /\b(cream|creams|ointment|ointments|topical|gel|gels|lotion|lotions)\b|كريم|مراهم|مرهم|دهان/, image: creamsPhoto },
    { pattern: /\b(drop|drops|eyedrop|eyedrops|eardrop|eardrops)\b|قطره|قطرة|قطرات|نقط/, image: dropsPhoto },
    { pattern: /\b(inhaler|inhalers|inhalation|inhalations|nebulizer|nebuliser)\b|بخاخ|استنشاق/, image: inhalerPhoto },
    { pattern: /\b(injection|injections|injectable|injectables|ampoule|ampoules|ampule|ampules|amp|vial|vials|syringe|syringes)\b|حقن|امبول|امبولات|فيال/, image: injectionsPhoto },
    { pattern: /\b(syrup|syrups|suspension|suspensions|oral liquid|oral liquids|elixir)\b|شراب|معلق/, image: syrupsPhoto },
    { pattern: /\b(tablet|tablets|capsule|capsules|pill|pills|tab|tabs|cap|caps|caplet|caplets|oral solid|oral solids)\b|اقراص|قرص|كبسول|حبوب/, image: tabletsPhoto },
  ]

function categoryPhotoOf(category: ApiCategory): StaticImageData | undefined {
  // The API may return a category key, a display name, or a friendly label.
  // Match all of them without depending on one particular spelling.
  const raw = categoryNameOf(category)
  const label = [
    categoryKeyOf(category),
    raw,
    friendlyCategory(raw),
  ]
    .join(" ")
    .toLowerCase()
    .replace(/[_/.-]+/g, " ")
    .replace(/[أإآ]/g, "ا")
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/\s+/g, " ")
    .trim()

  return CATEGORY_PHOTOS.find(({ pattern }) => pattern.test(label))?.image
}

function HomeCategoryPhoto({
  category,
  compact = false,
}: {
  category: ApiCategory
  compact?: boolean
}) {
  const raw = categoryNameOf(category)
  const Icon = categoryIcon(raw)
  const categoryHue = hue(raw)
  const photo = categoryPhotoOf(category)

  return (
    <div
      aria-hidden="true"
      className={`relative isolate flex w-full items-center justify-center overflow-hidden rounded-xl ${compact ? "h-20 sm:h-24" : "h-32 sm:h-40 lg:h-44"}`}
      style={{ background: photo ? "#fff" : `hsl(${categoryHue} 45% 96%)` }}
    >
      {photo ? (
        <div className="relative h-full w-full overflow-hidden transition-transform duration-300 group-hover:scale-105 motion-reduce:transform-none">
          <Image
            src={photo}
            alt=""
            fill
            sizes={compact
              ? "(max-width: 640px) 42vw, 180px"
              : "(max-width: 640px) 42vw, (max-width: 1024px) 40vw, 260px"}
            className="object-contain p-2 sm:p-3"
          />
        </div>
      ) : (
        <div
          className={`flex items-center justify-center rounded-2xl ${compact ? "h-12 w-12" : "h-16 w-16"}`}
          style={{
            background: `hsl(${categoryHue} 60% 91%)`,
            color: `hsl(${categoryHue} 45% 34%)`,
          }}
        >
          <Icon className={compact ? "h-6 w-6" : "h-8 w-8"} />
        </div>
      )}
    </div>
  )
}

/* =========================================================
   PRODUCT SCROLL
   Every card has the same fixed width and height.
========================================================= */

const CARD_SIZE = "h-[320px] w-[min(68vw,220px)] shrink-0 snap-start rounded-2xl sm:h-[330px] sm:w-[220px]"

function HomeProductRow({
  title,
  subtitle,
  href,
  hrefLabel,
  products,
  loading,
}: {
  title: string
  subtitle: string
  href: string
  hrefLabel: string
  products: MarketProduct[]
  loading: boolean
}) {
  const { language, t } = useHomeLanguage()
  const track = useRef<HTMLDivElement>(null)

  const scroll = (direction: number) =>
    track.current?.scrollBy({
      left: (language === "ar" ? -direction : direction) * track.current.clientWidth * 0.8,
      behavior: "smooth",
    })

  if (!loading && products.length === 0) return null

  return (
    <div>
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-secondary md:text-3xl">
            {title}
          </h2>
          <p className="mt-2 text-sm text-gray-600">{subtitle}</p>
        </div>

        <div className="flex items-center justify-between gap-3 sm:shrink-0">
          <Link
            href={href}
            className="inline-flex items-center gap-2 text-sm font-bold text-primary"
          >
            {hrefLabel}
            <ArrowRight className="h-4 w-4 rtl:rotate-180" />
          </Link>

          <button
            type="button"
            aria-label={t("Scroll left")}
            onClick={() => scroll(-1)}
            className="hidden h-9 w-9 items-center sm:flex justify-center rounded-full border border-gray-200 bg-white text-secondary hover:border-primary hover:text-primary"
          >
            <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
          </button>

          <button
            type="button"
            aria-label={t("Scroll right")}
            onClick={() => scroll(1)}
            className="hidden h-9 w-9 items-center sm:flex justify-center rounded-full border border-gray-200 bg-white text-secondary hover:border-primary hover:text-primary"
          >
            <ChevronRight className="h-4 w-4 rtl:rotate-180" />
          </button>
        </div>
      </div>

      <div ref={track} className="flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain py-2 sm:gap-4">
        {loading
          ? Array.from({ length: 6 }, (_, index) => (
            <div
              key={index}
              className={`${CARD_SIZE} animate-pulse bg-gray-200`}
            />
          ))
          : products.map((product) => (
            <HomeProductCard key={productHref(product)} product={product} />
          ))}
      </div>
    </div>
  )
}

function HomeProductCard({ product }: { product: MarketProduct }) {
  const { t } = useHomeLanguage()
  const price = product.bestOffer?.price ?? product.minPrice

  return (
    <Link
      href={productHref(product)}
      className={`${CARD_SIZE} flex flex-col overflow-hidden border border-gray-200 bg-white transition-all hover:border-primary/40 hover:shadow-lg`}
    >
      <div className="relative h-44 shrink-0 overflow-hidden border-b border-gray-100 p-3">
        <ProductImage
          src={product.imageUrl}
          name={product.name}
          category={product.category}
          isMedicine={product.isMedicine}
          isFridge={product.isFridge}
          className="h-full w-full rounded-xl"
        />

        {product.maxDiscount ? (
          <span className="absolute start-3 top-3 rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-bold text-emerald-700">
            -{Math.round(product.maxDiscount)}%
          </span>
        ) : null}
      </div>

      <div className="flex min-h-0 flex-1 flex-col p-4">
        <p className="truncate text-[10px] font-bold uppercase tracking-wider text-primary">
          {product.category
            ? t(friendlyCategory(product.category))
            : t("Healthcare")}
        </p>

        <h3
          dir="auto"
          title={product.name}
          className="mt-1 line-clamp-2 h-10 text-sm font-bold leading-5 text-secondary"
        >
          {product.name}
        </h3>

        <div className="mt-auto flex items-end justify-between gap-2">
          <p className="truncate text-base font-bold text-secondary">
            {price != null ? `${formatEGP(price)} ${t("EGP")}` : t("See price")}
          </p>

          <p className="shrink-0 text-[10px] text-gray-500">
            {product.offerCount}{" "}
            {t(product.offerCount === 1 ? "pharmacy" : "pharmacies")}
          </p>
        </div>
      </div>
    </Link>
  )
}

/* =========================================================
   PRICE SHOWCASE
   Built from a real product's real pharmacy offers.
========================================================= */

function PriceShowcase({ product }: { product: MarketProduct }) {
  const { t } = useHomeLanguage()
  const [ref, seen] = useInView<HTMLDivElement>("0px")

  const offers = useMemo(
    () =>
      product.offers
        .filter((offer) => offer.price != null)
        .sort(
          (a, b) =>
            (a.price as number) - (b.price as number)
        ),
    [product]
  )

  const shown = offers.slice(0, 5)
  const max = product.maxPrice ?? 0
  const min = product.minPrice ?? 0
  const save = max - min
  const pct = max > 0 ? Math.round((save / max) * 100) : 0

  if (shown.length < 2 || max <= 0) return null

  return (
    <section className="bg-white py-14 md:py-24">
      <div className="container">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[0.85fr_1.15fr] lg:gap-12">
          <Reveal>
            <p className="text-xs font-bold tracking-[0.16em] text-primary">
              {t("SEE THE DIFFERENCE")}
            </p>

            <h2 className="mt-4 text-3xl font-bold leading-tight tracking-tight text-secondary md:text-4xl">
              {t("Same product.")}{" "}
              <span className="text-primary">{t("Different prices.")}</span>
            </h2>

            <p className="mt-5 max-w-md leading-8 text-gray-600">
              {t("Participating pharmacies may offer different prices for the same product. ShifAI brings the available offers together so you can compare them before choosing.")}
            </p>

            <Button
              asChild
              size="lg"
              className="mt-7 h-auto min-h-11 w-full whitespace-normal py-2 text-center bg-primary text-white shadow-lg shadow-primary/15 transition-transform hover:-translate-y-0.5 hover:bg-primary/90 sm:w-auto"
            >
              <Link href={productHref(product)}>
                {t("Compare all {n} pharmacies", { n: product.offerCount })}
                <ArrowRight className="ms-2 h-4 w-4 rtl:rotate-180" />
              </Link>
            </Button>
          </Reveal>

          <Reveal delay={120} y={32}>
            <div
              ref={ref}
              className="rounded-[28px] border border-gray-200 bg-white p-6 shadow-xl md:p-8"
            >
              <div className="flex items-center gap-4 border-b border-gray-100 pb-5">
                <ProductImage
                  src={product.imageUrl}
                  name={product.name}
                  category={product.category}
                  isMedicine={product.isMedicine}
                  isFridge={product.isFridge}
                  className="h-16 w-16 shrink-0 rounded-2xl"
                />

                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-primary">
                    {product.category
                      ? t(friendlyCategory(product.category))
                      : t("Healthcare")}
                  </p>

                  <h3 className="mt-1 truncate text-lg font-bold text-secondary">
                    {product.name}
                  </h3>

                  <p className="text-xs text-gray-500">
                    {t("Price at {n} pharmacies", { n: product.offerCount })}
                  </p>
                </div>
              </div>

              <ul className="mt-6 space-y-4">
                {shown.map((offer, index) => {
                  const price = offer.price as number

                  return (
                    <li key={`${offer.pharmacyId}-${offer.productId}`}>
                      <div className="flex items-center justify-between gap-3 text-sm">
                        <span className="flex min-w-0 items-center gap-2 font-semibold text-secondary">
                          <Store className="h-4 w-4 shrink-0 text-gray-400" />

                          <span className="truncate">
                            {offer.pharmacyName}
                          </span>

                          {index === 0 && (
                            <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                              {t("Lowest")}
                            </span>
                          )}
                        </span>

                        <span
                          className={`shrink-0 font-bold ${index === 0
                            ? "text-primary"
                            : "text-secondary"
                            }`}
                        >
                          {formatEGP(price)} {t("EGP")}
                        </span>
                      </div>

                      <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-gray-100">
                        <div
                          className={`h-full rounded-full ${index === 0 ? "bg-primary" : "bg-gray-300"
                            }`}
                          style={{
                            width: seen
                              ? `${Math.max(6, (price / max) * 100)}%`
                              : "0%",
                            transition: `width 900ms cubic-bezier(.2,.7,.2,1) ${index * 120}ms`,
                          }}
                        />
                      </div>
                    </li>
                  )
                })}
              </ul>

              <div className="mt-6 flex items-center gap-3 rounded-2xl bg-emerald-50 p-4">
                <Tag className="h-5 w-5 shrink-0 text-emerald-600" />

                <p className="text-sm font-semibold text-emerald-800">
                  {t("Choosing the lowest price saves up to")}{" "}
                  {formatEGP(save)} {t("EGP")}
                  {pct >= 1 ? ` (${pct}%)` : ""}.
                </p>
              </div>

              <p className="mt-3 text-[11px] leading-5 text-gray-400">
                {t("Prices reflect the latest information received from each pharmacy. Confirm current price and availability with the pharmacy.")}
              </p>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  )
}

/* =========================================================
   REUSABLE COMPONENTS
========================================================= */

function SectionHeading({
  eyebrow,
  title,
  description,
  dark = false,
}: {
  eyebrow: string
  title: string
  description: string
  dark?: boolean
}) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="text-xs font-bold tracking-[0.18em] text-primary">
        {eyebrow}
      </p>

      <h2
        className={`mt-4 text-3xl font-bold tracking-tight md:text-4xl ${dark ? "text-white" : "text-secondary"
          }`}
      >
        {title}
      </h2>

      <p
        className={`mt-4 leading-7 ${dark ? "text-gray-400" : "text-gray-600"
          }`}
      >
        {description}
      </p>
    </div>
  )
}

function PlatformPoint({
  number,
  title,
  description,
}: {
  number: string
  title: string
  description: string
}) {
  return (
    <div className="flex gap-4 md:px-5">
      <span className="pt-0.5 text-xs font-bold tracking-widest text-primary">
        {number}
      </span>

      <div>
        <h3 className="font-bold text-secondary">{title}</h3>

        <p className="mt-1 text-sm leading-6 text-gray-500">
          {description}
        </p>
      </div>
    </div>
  )
}

function BenefitRow({
  icon: Icon,
  title,
  description,
}: {
  icon: ComponentType<{ className?: string }>
  title: string
  description: string
}) {
  return (
    <div className="flex gap-4">
      <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl bg-primary/10">
        <Icon className="h-5 w-5 text-primary" />
      </div>

      <div>
        <h3 className="font-bold text-secondary">{title}</h3>

        <p className="mt-1 text-sm leading-6 text-gray-600">
          {description}
        </p>
      </div>
    </div>
  )
}

function ConnectedItem({
  icon: Icon,
  title,
  description,
  active = false,
}: {
  icon: ComponentType<{ className?: string }>
  title: string
  description: string
  active?: boolean
}) {
  return (
    <div className="relative mb-5 flex gap-4 last:mb-0">
      <div
        className={`relative z-10 flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl border ${active
          ? "border-primary/20 bg-primary/10"
          : "border-gray-200 bg-white"
          }`}
      >
        <Icon
          className={`h-5 w-5 ${active ? "text-primary" : "text-gray-400"
            }`}
        />
      </div>

      <div className="pt-1">
        <h4 className="text-sm font-bold text-secondary">{title}</h4>

        <p className="mt-1 text-xs leading-5 text-gray-500">
          {description}
        </p>
      </div>
    </div>
  )
}

function FooterColumn({
  title,
  links,
  icon,
}: {
  title: string
  links: [string, string][]
  icon?: ReactNode
}) {
  return (
    <div>
      <h3 className="flex items-center gap-2 text-sm font-bold text-white">
        {icon}
        {title}
      </h3>

      <ul className="mt-5 space-y-3">
        {links.map(([label, href]) => (
          <li key={label}>
            <Link
              href={href}
              className="text-sm text-gray-400 transition-colors hover:text-white"
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}