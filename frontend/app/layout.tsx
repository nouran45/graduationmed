import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import AiMediCompanion from '@/components/patient-dashboard/ai-medi-companion'
import { LanguageProvider } from '@/lib/i18n'
import './globals.css'

export const metadata: Metadata = {
    title: 'MediScan- AI symptom Checker',
    description: 'Professional medical diagnosis assistant',
}

export default async function RootLayout({
    children,
}: Readonly<{
    children: React.ReactNode
}>) {
    // Same cookie name as lib/i18n ("language"), so the first paint
    // already has the right lang and direction (no LTR flash for Arabic users).
    const isArabic = (await cookies()).get('language')?.value === 'ar'

    return (
        <html
            lang={isArabic ? 'ar' : 'en'}
            dir={isArabic ? 'rtl' : 'ltr'}
            suppressHydrationWarning
        >
            <body suppressHydrationWarning>
                <LanguageProvider initialLanguage={isArabic ? 'ar' : 'en'}>
                    {children}
                    <AiMediCompanion />
                </LanguageProvider>
            </body>
        </html>
    )
}