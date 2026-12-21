
import type { ReactNode } from "react"

export interface FeatureCardProps {
  title: string
  description: string
  icon: ReactNode
  step?: number
}

export function FeatureCard({ title, description, icon, step }: FeatureCardProps) {
  return (
    <div dir="rtl" className="flex h-full flex-col items-center space-y-4 rounded-2xl border border-gray-100 bg-white p-6 text-center shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-md">
      {step !== undefined && (
        <div className="mb-1 flex h-9 w-9 items-center justify-center rounded-full bg-primary text-sm font-bold text-white">
          {step}
        </div>
      )}

      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        {icon}
      </div>

      <h3 className="text-lg font-bold leading-7 text-secondary">{title}</h3>
      <p className="text-sm leading-6 text-gray-600">{description}</p>
    </div>
  )
}
