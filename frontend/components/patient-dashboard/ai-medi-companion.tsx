"use client"

import Image from "next/image"
import { usePathname } from "next/navigation"
import { motion, useReducedMotion } from "framer-motion"

const poses: Record<string, { image: string; gesture?: "scratch" }> = {
    "symptom-checker": { image: "ai-symptom", gesture: "scratch" },
    "x-ray": { image: "ai-xray" },
    "diabetes-prediction": { image: "ai-diabetes" },
    "kidney-prediction": { image: "ai-kidney" },
    "heart-assessment": { image: "ai-heart" },
    "skin-checker": { image: "thinking" },
    "anemia-prediction": { image: "caring" },
    "health-chat": { image: "welcome" },
}

export default function AiMediCompanion() {
    const pathname = usePathname()
    const reducedMotion = useReducedMotion()
    const route = pathname?.split("/")[1] ?? ""
    const pose = Object.prototype.hasOwnProperty.call(poses, route) ? poses[route] : undefined
    if (!pose) return null

    const scratching = pose.gesture === "scratch"
    return (
        <motion.aside
            key={route}
            aria-hidden="true"
            className="pointer-events-none fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-30 h-20 w-20 select-none sm:h-32 sm:w-32 lg:h-40 lg:w-40"
            initial={false}
            animate={reducedMotion
                ? { y: 0, rotate: 0 }
                : { y: [0, -3, 0], rotate: scratching ? [0, -2.5, 1.5, 0] : 0 }}
            transition={reducedMotion
                ? { duration: 0 }
                : { duration: 4.5, repeat: Infinity, ease: "easeInOut" }}
        >
            <Image
                src={`/images/medi/${pose.image}.png`}
                alt=""
                fill
                sizes="(min-width: 1024px) 160px, (min-width: 640px) 128px, 80px"
                draggable={false}
                className="object-contain object-right-bottom [filter:drop-shadow(0_4px_6px_rgba(15,23,42,0.2))]"
            />
        </motion.aside>
    )
}
