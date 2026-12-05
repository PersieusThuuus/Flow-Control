'use client'

// ============================================================================
// FlowControl — Locale provider
//
// Subscribes the component tree to the locale store and hands components a `t`
// bound to the active locale. The value itself lives in locale-store.ts, which
// is also what the formatting helpers read, so dates, amounts and status
// labels can never lag a language switch.
// ============================================================================

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from 'react'
import { translate, type Locale, type TranslateVars, type TranslationKey } from './i18n'
import { getLocale, getServerLocale, setLocale as persistLocale, subscribeToLocale } from './locale-store'

export type Translate = (key: TranslationKey, vars?: TranslateVars) => string

type LanguageContextValue = {
  locale: Locale
  setLocale: (locale: Locale) => void
  t: Translate
}

const LanguageContext = createContext<LanguageContextValue | null>(null)

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const locale = useSyncExternalStore(subscribeToLocale, getLocale, getServerLocale)

  // Mirrored onto the document so assistive technology announces the right
  // language and the browser stops offering to translate the page.
  useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])

  const t = useCallback<Translate>((key, vars) => translate(locale, key, vars), [locale])

  const value = useMemo<LanguageContextValue>(
    () => ({ locale, setLocale: persistLocale, t }),
    [locale, t],
  )

  return (
    <LanguageContext.Provider value={value}>
      {/* Keyed on the locale so a language switch remounts the tree.
          Several status labels resolve their text through the formatting
          helpers rather than through this context, and a component that does
          not read the context would otherwise keep the previous language
          until its next data fetch. */}
      <LocaleBoundary key={locale}>{children}</LocaleBoundary>
    </LanguageContext.Provider>
  )
}

function LocaleBoundary({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}

export function useI18n(): LanguageContextValue {
  const context = useContext(LanguageContext)
  if (!context) throw new Error('useI18n must be used inside LanguageProvider')
  return context
}

/** Shorthand for components that only need to translate. */
export function useT(): Translate {
  return useI18n().t
}
