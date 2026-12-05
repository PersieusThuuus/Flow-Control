// ============================================================================
// FlowControl — Root layout
//
// Typefaces are self-hosted under src/fonts and loaded through next/font/local,
// which inlines the @font-face rules, preloads the files and reserves the right
// metrics so headings do not reflow on first paint. Nothing is fetched from a
// third-party CDN at runtime.
// ============================================================================

import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import { ThemeProvider } from 'next-themes'
import './globals.css'
import { Toaster } from '@/components/ui/sonner'
import { LanguageProvider } from '@/lib/client/language'

// Google's "latin" subset already covers every French glyph, œ and € included.
const inter = localFont({
  src: '../fonts/inter-latin-wght-normal.woff2',
  weight: '100 900',
  style: 'normal',
  variable: '--font-inter',
  display: 'swap',
  fallback: ['ui-sans-serif', 'system-ui', 'Segoe UI', 'Helvetica Neue', 'Arial', 'sans-serif'],
})

// Supplier and employee names are not always French: this covers the Central
// and Eastern European letters that the latin subset leaves out.
const interExtended = localFont({
  src: '../fonts/inter-latin-ext-wght-normal.woff2',
  weight: '100 900',
  style: 'normal',
  variable: '--font-inter-ext',
  display: 'swap',
  preload: false,
  declarations: [
    {
      prop: 'unicode-range',
      value: 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF',
    },
  ],
})

// Reserved for references, SHA-256 hashes and SQL fragments, where character
// width has to be constant to be checkable by eye.
const jetbrainsMono = localFont({
  src: '../fonts/jetbrains-mono-latin-wght-normal.woff2',
  weight: '100 800',
  style: 'normal',
  variable: '--font-jetbrains-mono',
  display: 'swap',
  fallback: ['ui-monospace', 'SFMono-Regular', 'Consolas', 'monospace'],
})

export const metadata: Metadata = {
  title: {
    default: 'FlowControl — Engagements de dépense et contrôle interne',
    template: '%s · FlowControl',
  },
  description:
    "Circuit d'approbation des bons de commande, factures fournisseurs, notes de frais et contrats, avec séparation des tâches, plafonds par rôle et piste d'audit chaînée.",
  applicationName: 'FlowControl',
  icons: { icon: '/logo.svg' },
  robots: { index: false, follow: false },
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f4f6f8' },
    { media: '(prefers-color-scheme: dark)', color: '#0a0d12' },
  ],
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="fr"
      suppressHydrationWarning
      className={`${inter.variable} ${interExtended.variable} ${jetbrainsMono.variable}`}
    >
      <body className="bg-background text-foreground antialiased">
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false} disableTransitionOnChange>
          <LanguageProvider>{children}</LanguageProvider>
          <Toaster richColors position="top-right" closeButton />
        </ThemeProvider>
      </body>
    </html>
  )
}
