"use client"

import Image from "next/image"
import Link from "next/link"
import { motion, useReducedMotion } from "framer-motion"
import { createContext, useContext, useEffect, useRef, useState } from "react"
import type { PointerEvent, ReactNode } from "react"
import { useLanguage } from "@/lib/i18n"

type DragItem = { pointerId: number; name: string; add: () => Promise<boolean>; x: number; y: number }
type Preview = { name: string; x: number; y: number; over: boolean }
const CartDropContext = createContext<{
    start: (event: PointerEvent<HTMLElement>, name: string, add: DragItem["add"]) => boolean
    move: (event: PointerEvent<HTMLElement>) => void
    end: (event: PointerEvent<HTMLElement>) => void
    cancel: (event: PointerEvent<HTMLElement>) => void
} | null>(null)

export function useCartDrop() {
    return useContext(CartDropContext)
}

export function FloatingCart({ count, children }: { count: number; children: ReactNode }) {
    const { t } = useLanguage()
    const reducedMotion = useReducedMotion()
    const item = useRef<DragItem | null>(null)
    const target = useRef<HTMLAnchorElement>(null)
    const saving = useRef(false)
    const [preview, setPreview] = useState<Preview | null>(null)
    const [feedback, setFeedback] = useState<"adding" | "added" | "failed" | null>(null)

    const [jumpId, setJumpId] = useState(0)
    const [jumping, setJumping] = useState(false)

    useEffect(() => {
        let timer: number | undefined
        function jump() {
            window.clearTimeout(timer)
            setJumpId((id) => id + 1)
            setJumping(true)
            timer = window.setTimeout(() => setJumping(false), 480)
        }

        window.addEventListener("pharmacy-item-added", jump)
        return () => {
            window.removeEventListener("pharmacy-item-added", jump)
            window.clearTimeout(timer)
        }
    }, [])

    function isOver(event: PointerEvent<HTMLElement>) {
        const box = target.current?.getBoundingClientRect()
        return !!box && event.clientX >= box.left && event.clientX <= box.right &&
            event.clientY >= box.top && event.clientY <= box.bottom
    }

    function moved(event: PointerEvent<HTMLElement>, drag: DragItem) {
        return Math.hypot(event.clientX - drag.x, event.clientY - drag.y) >= 6
    }

    function start(event: PointerEvent<HTMLElement>, name: string, add: DragItem["add"]) {
        if (!event.isPrimary || event.button !== 0 || saving.current || item.current) return false
        event.currentTarget.setPointerCapture(event.pointerId)
        item.current = { pointerId: event.pointerId, name, add, x: event.clientX, y: event.clientY }
        setFeedback(null)
        return true
    }

    function move(event: PointerEvent<HTMLElement>) {
        const drag = item.current
        if (!drag || drag.pointerId !== event.pointerId || (!preview && !moved(event, drag))) return
        setPreview({ name: drag.name, x: event.clientX, y: event.clientY, over: isOver(event) })
    }

    function cancel(event: PointerEvent<HTMLElement>) {
        if (item.current?.pointerId !== event.pointerId) return
        item.current = null
        setPreview(null)
    }

    async function end(event: PointerEvent<HTMLElement>) {
        const drag = item.current
        if (!drag || drag.pointerId !== event.pointerId) return
        const dropped = (preview || moved(event, drag)) && isOver(event)
        cancel(event)
        if (!dropped) return

        saving.current = true
        setFeedback("adding")
        try {
            setFeedback(await drag.add() ? "added" : "failed")
        } catch {
            setFeedback("failed")
        } finally {
            saving.current = false
        }
    }

    return (
        <CartDropContext.Provider value={{ start, move, end, cancel }}>
            {children}
            <div className="pointer-events-none fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-50 flex max-w-[calc(100vw-2rem)] flex-col items-end gap-2">
                <p role="status" className={feedback ? "rounded-lg border bg-white px-3 py-2 text-sm shadow-sm" : "sr-only"}>
                    {feedback === "adding" && t("Adding…")}
                    {feedback === "added" && t("Added to cart")}
                    {feedback === "failed" && t("Could not add this product.")}
                </p>
                <Link
                    ref={target}
                    href="/pharmacy/cart"
                    aria-label={t("Shopping cart, {n} items", { n: count })}
                    className="pointer-events-auto relative block w-28 rounded-lg bg-transparent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary sm:w-40"
                >
                    <motion.span
                        key={jumpId}
                        className="block"
                        initial={{ y: 0, scale: 1 }}
                        animate={
                            reducedMotion ? { y: 0, scale: 1 }
                                : preview?.over ? { y: 0, scale: 1.07 }
                                    : jumping ? { y: [0, -20, 0, -5, 0], scale: [1, 1.03, 1, 1, 1] }
                                        : preview ? { y: 0, scale: 1 }
                                            : { y: [0, -3, 0], scale: 1 }
                        }
                        transition={
                            reducedMotion ? { duration: 0 }
                                : preview ? { duration: 0.2 }
                                    : jumping ? { duration: 0.46, ease: "easeOut" }
                                        : { duration: 4.5, repeat: Infinity, ease: "easeInOut" }
                        }
                    >
                        <Image
                            src="/images/medi/medi-with-cart.png"
                            alt=""
                            width={1402}
                            height={1122}
                            sizes="(min-width: 640px) 160px, 112px"
                            draggable={false}
                            className={`h-auto w-full object-contain ${preview?.over
                                ? "[filter:drop-shadow(0_0_9px_rgba(0,133,82,0.8))]"
                                : "[filter:drop-shadow(0_5px_8px_rgba(15,23,42,0.3))]"}`}
                        />
                    </motion.span>
                    {preview && (
                        <span className="absolute -top-6 right-0 whitespace-nowrap rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-white">
                            {t("Drop to add")}
                        </span>
                    )}
                </Link>
            </div>
            {preview && (
                <div
                    aria-hidden="true"
                    className="pointer-events-none fixed z-[60] max-w-48 -translate-x-1/2 -translate-y-full truncate rounded-lg border border-primary bg-white px-3 py-2 text-sm font-semibold text-secondary shadow-lg"
                    style={{ left: preview.x, top: preview.y - 10 }}
                >
                    {preview.name}
                </div>
            )}
        </CartDropContext.Provider>
    )
}
