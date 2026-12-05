// ============================================================================
// FlowControl — Locale store
//
// The active locale lives outside React.
//
// Two things need it, and they need it differently: components want to
// re-render when it changes, while the formatting helpers in format.ts are
// plain functions called from hundreds of places and cannot take a hook.
// A tiny external store serves both — `useSyncExternalStore` subscribes the
// component tree, and `getLocale()` answers the helpers — with no effect, no
// cascading render, and no copy of the value to keep in step.
// ============================================================================

import { DEFAULT_LOCALE, isLocale, type Locale } from './i18n'

const STORAGE_KEY = 'flowcontrol-language'

let current: Locale | null = null
const listeners = new Set<() => void>()

/**
 * Reads the stored preference once, then serves it from memory.
 *
 * Lazily, because on the server there is no localStorage and no single
 * visitor's preference to read.
 */
export function getLocale(): Locale {
  if (current !== null) return current

  if (typeof window === 'undefined') return DEFAULT_LOCALE

  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    current = isLocale(stored) ? stored : DEFAULT_LOCALE
  } catch {
    // Private browsing with storage disabled.
    current = DEFAULT_LOCALE
  }

  return current
}

/**
 * The value React must render during server rendering and hydration.
 *
 * Always the default: the server cannot know the preference, and returning a
 * stored value here would make the hydrated markup disagree with the HTML.
 * React re-renders with the real value immediately after hydration.
 */
export function getServerLocale(): Locale {
  return DEFAULT_LOCALE
}

export function setLocale(next: Locale): void {
  if (next === current) return
  current = next
  try {
    window.localStorage.setItem(STORAGE_KEY, next)
  } catch {
    // The choice simply will not outlive the tab.
  }
  for (const listener of listeners) listener()
}

export function subscribeToLocale(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
