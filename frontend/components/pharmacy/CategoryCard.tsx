"use client"

import Link from "next/link"
import {
    ArrowRight,
    Baby,
    Droplets,
    HeartPulse,
    Pill,
    Sparkles,
    Stethoscope,
    Thermometer,
    Package,
} from "lucide-react"
import { useLanguage } from "@/lib/i18n"

const icons = [
    { match: ["baby", "milk", "infant"], icon: Baby },
    { match: ["drop", "solution", "spray"], icon: Droplets },
    { match: ["heart", "cardio"], icon: HeartPulse },
    { match: ["cosmetic", "make up", "perfum", "beauty"], icon: Sparkles },
    { match: ["tool", "device", "equipment"], icon: Stethoscope },
    { match: ["temperature", "thermometer"], icon: Thermometer },
    { match: ["tablet", "capsule", "medicine", "injection"], icon: Pill },
]

type CategoryCardProps = {
    name: string
    slug: string
    description?: string
    icon?: string
    imageUrl?: string
    productCount?: number
    pharmacyCount?: number
}

export default function CategoryCard({
    name,
    slug,
    description,
    imageUrl,
    productCount,
    pharmacyCount,
}: CategoryCardProps) {
    const { t } = useLanguage()

    const normalizedName = name.toLowerCase()

    const Icon =
        icons.find((entry) =>
            entry.match.some((word) => normalizedName.includes(word))
        )?.icon ?? Package

    return (
        <Link
            href={`/pharmacy/category/${encodeURIComponent(slug)}`}
            className="group block overflow-hidden rounded-2xl border border-gray-100 bg-white transition-all duration-300 hover:-translate-y-1 hover:border-primary/20 hover:shadow-lg"
        >
            <div className="flex h-28 items-center justify-center overflow-hidden bg-primary/5">
                {imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                        src={imageUrl}
                        alt=""
                        loading="lazy"
                        className="h-full w-full object-contain p-2 transition-transform duration-500 group-hover:scale-110"
                    />
                ) : (
                    <Icon className="h-10 w-10 text-primary transition-transform duration-500 group-hover:scale-110" />
                )}
            </div>

            <div className="p-4">
                <div className="flex items-center justify-between gap-2">
                    <h3 className="truncate text-sm font-bold text-secondary">
                        {t(name)}
                    </h3>

                    <ArrowRight className="h-4 w-4 shrink-0 text-gray-300 transition-transform group-hover:translate-x-1 group-hover:text-primary" />
                </div>

                {description && (
                    <p className="mt-1.5 text-xs leading-5 text-gray-400">
                        {t(description)}
                    </p>
                )}

                {(typeof productCount === "number" ||
                    typeof pharmacyCount === "number") && (
                        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-gray-400">
                            {typeof productCount === "number" && (
                                <span>
                                    {t("{n} products", {
                                        n: productCount.toLocaleString("en-EG"),
                                    })}
                                </span>
                            )}

                            {typeof pharmacyCount === "number" && (
                                <span>
                                    {t("{n} pharmacies", {
                                        n: pharmacyCount.toLocaleString("en-EG"),
                                    })}
                                </span>
                            )}
                        </div>
                    )}
            </div>
        </Link>
    )
}