'use client'

// ============================================================================
// FlowControl — Command palette (Ctrl/⌘ + K)
//
// One keyboard entry point to every screen and every request the signed-in
// user is allowed to see. The request search goes through GET /api/documents,
// so visibility is filtered server-side; this never widens what a role can
// reach, it only makes what they already have faster to get to.
//
// The stateful part lives in PaletteBody, which Radix mounts when the dialog
// opens and discards when it closes. That is what resets the query between
// uses: a palette that reopens on last session's search is a palette you have
// to clear before you can use it.
// ============================================================================

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { useTheme } from 'next-themes'
import { ArrowRight, CornerDownLeft, Languages, Loader2, Moon, Search, Sun } from 'lucide-react'
import { api, qs } from '@/lib/client/api'
import { useI18n } from '@/lib/client/language'
import { DOCUMENT_STATUS_META, formatAmount } from '@/lib/client/format'
import { useFlowControlStore, type ViewKey } from '@/lib/client/store'
import type { DocumentSummaryDTO, RoleKey } from '@/types/flowcontrol'
import type { TranslationKey } from '@/lib/client/i18n'
import { navItemsFor } from './navigation'
import { StatusBadge } from './status-badge'
import { cn } from '@/lib/utils'

/** Strips accents, so typing "delegations" finds "Délégations". */
function fold(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
}

type Entry =
  | { kind: 'nav'; id: string; label: string; icon: React.ComponentType<{ className?: string }>; view: ViewKey }
  | { kind: 'doc'; id: string; label: string; reference: string; amount: string; document: DocumentSummaryDTO }
  | { kind: 'pref'; id: string; label: string; icon: React.ComponentType<{ className?: string }>; run: () => void }

type Group = { labelKey: TranslationKey; entries: Entry[] }

export function CommandPalette({
  open,
  onOpenChange,
  role,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  role: RoleKey
}) {
  const { t } = useI18n()

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="animate-fade-in fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px]" />
        <DialogPrimitive.Content
          className="animate-scale-in bg-popover fixed top-[10vh] left-1/2 z-50 w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-xl border shadow-2xl"
          aria-label={t('cmd.placeholder')}
        >
          <DialogPrimitive.Title className="sr-only">{t('common.search')}</DialogPrimitive.Title>
          <PaletteBody role={role} onClose={() => onOpenChange(false)} />
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

function PaletteBody({ role, onClose }: { role: RoleKey; onClose: () => void }) {
  const { t, locale, setLocale } = useI18n()
  const { setTheme, theme } = useTheme()
  const navigate = useFlowControlStore((s) => s.navigate)
  const openDocument = useFlowControlStore((s) => s.openDocument)

  const [query, setQuery] = useState('')
  const [documents, setDocuments] = useState<DocumentSummaryDTO[]>([])
  const [searching, setSearching] = useState(false)
  const [cursor, setCursor] = useState(0)

  const listRef = useRef<HTMLDivElement>(null)

  // Debounced request search. Two characters is the floor: one letter matches
  // most of the ledger and tells the reader nothing.
  useEffect(() => {
    const term = query.trim()
    if (term.length < 2) return

    const controller = new AbortController()
    const timer = setTimeout(() => {
      // Set inside the timer, not in the effect body, so fast typing does not
      // flash a spinner for every keystroke.
      setSearching(true)
      api
        .get<{ items: DocumentSummaryDTO[] }>(`/api/documents${qs({ q: term, pageSize: 6 })}`)
        .then((data) => {
          if (!controller.signal.aborted) setDocuments(data.items ?? [])
        })
        .catch(() => {
          if (!controller.signal.aborted) setDocuments([])
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearching(false)
        })
    }, 220)

    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [query])

  const groups = useMemo<Group[]>(() => {
    const needle = fold(query)
    const result: Group[] = []

    const navEntries: Entry[] = navItemsFor(role)
      .map((item) => ({
        kind: 'nav' as const,
        id: `nav:${item.key}`,
        label: t(item.labelKey),
        icon: item.icon,
        view: item.key,
      }))
      .filter((entry) => !needle || fold(entry.label).includes(needle))
    if (navEntries.length) result.push({ labelKey: 'cmd.group.navigation', entries: navEntries })

    // Only shown while the query still matches what was fetched for it.
    if (needle.length >= 2 && documents.length) {
      result.push({
        labelKey: 'cmd.group.requests',
        entries: documents.map((doc) => ({
          kind: 'doc' as const,
          id: `doc:${doc.id}`,
          label: doc.title,
          reference: doc.reference,
          amount: formatAmount(doc.amount, doc.currency),
          document: doc,
        })),
      })
    }

    const prefEntries: Entry[] = [
      {
        kind: 'pref' as const,
        id: 'pref:theme',
        label: theme === 'dark' ? t('common.theme.light') : t('common.theme.dark'),
        icon: theme === 'dark' ? Sun : Moon,
        run: () => setTheme(theme === 'dark' ? 'light' : 'dark'),
      },
      {
        kind: 'pref' as const,
        id: 'pref:locale',
        label: locale === 'fr' ? 'English' : 'Français',
        icon: Languages,
        run: () => setLocale(locale === 'fr' ? 'en' : 'fr'),
      },
    ].filter((entry) => !needle || fold(entry.label).includes(needle))
    if (prefEntries.length) result.push({ labelKey: 'cmd.group.preferences', entries: prefEntries })

    return result
  }, [query, role, documents, t, theme, setTheme, locale, setLocale])

  const flat = useMemo(() => groups.flatMap((group) => group.entries), [groups])

  // Derived rather than corrected in an effect: results change under the
  // cursor on every keystroke, and clamping here keeps it in range without a
  // second render pass.
  const active = flat.length === 0 ? -1 : Math.min(cursor, flat.length - 1)

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>('[data-active="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [active, flat.length])

  const select = useCallback(
    (entry: Entry) => {
      if (entry.kind === 'nav') navigate(entry.view)
      else if (entry.kind === 'doc') openDocument(entry.document.id)
      else entry.run()
      onClose()
    },
    [navigate, openDocument, onClose],
  )

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (flat.length === 0) return

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setCursor((active + 1) % flat.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setCursor((active - 1 + flat.length) % flat.length)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const entry = flat[active]
      if (entry) select(entry)
    } else if (event.key === 'Home') {
      event.preventDefault()
      setCursor(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      setCursor(flat.length - 1)
    }
  }

  let index = -1

  return (
    <div onKeyDown={onKeyDown}>
      <div className="flex items-center gap-2.5 border-b px-3.5">
        <Search className="text-muted-foreground size-4 shrink-0" aria-hidden />
        <input
          autoFocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('cmd.placeholder')}
          aria-label={t('cmd.placeholder')}
          className="placeholder:text-muted-foreground h-12 w-full bg-transparent text-sm outline-none"
        />
        {searching ? <Loader2 className="text-muted-foreground size-4 shrink-0 animate-spin" aria-hidden /> : null}
      </div>

      <div ref={listRef} className="fc-scroll max-h-[min(24rem,60vh)] overflow-y-auto p-1.5" role="listbox">
        {flat.length === 0 ? (
          <p className="text-muted-foreground px-3 py-8 text-center text-sm">
            {searching ? t('cmd.searching') : t('cmd.empty')}
          </p>
        ) : (
          groups.map((group) => (
            <div key={group.labelKey} className="mb-1 last:mb-0">
              <p className="text-muted-foreground px-2.5 pt-2 pb-1 text-[10px] font-semibold tracking-[0.08em] uppercase">
                {t(group.labelKey)}
              </p>
              {group.entries.map((entry) => {
                index += 1
                const position = index
                const isActive = position === active
                return (
                  <button
                    key={entry.id}
                    type="button"
                    role="option"
                    aria-selected={isActive}
                    data-active={isActive}
                    onMouseMove={() => setCursor(position)}
                    onClick={() => select(entry)}
                    className={cn(
                      'flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors',
                      isActive ? 'bg-accent text-accent-foreground' : 'text-foreground',
                    )}
                  >
                    {entry.kind === 'doc' ? (
                      <>
                        <span className="fc-mono text-muted-foreground shrink-0 text-[11px]">{entry.reference}</span>
                        <span className="min-w-0 flex-1 truncate">{entry.label}</span>
                        <span className="fc-num text-muted-foreground shrink-0 text-xs">{entry.amount}</span>
                        <StatusBadge
                          variant={DOCUMENT_STATUS_META[entry.document.status].variant}
                          className="shrink-0 text-[10px]"
                        >
                          {DOCUMENT_STATUS_META[entry.document.status].label}
                        </StatusBadge>
                      </>
                    ) : (
                      <>
                        <entry.icon className="text-muted-foreground size-4 shrink-0" />
                        <span className="min-w-0 flex-1 truncate">{entry.label}</span>
                        {isActive ? (
                          <ArrowRight className="text-muted-foreground size-3.5 shrink-0" aria-hidden />
                        ) : null}
                      </>
                    )}
                  </button>
                )
              })}
            </div>
          ))
        )}
      </div>

      <div className="text-muted-foreground flex items-center gap-4 border-t px-3.5 py-2 text-[11px]">
        <span className="flex items-center gap-1.5">
          <Key>↑</Key>
          <Key>↓</Key>
          {t('cmd.hint.navigate')}
        </span>
        <span className="flex items-center gap-1.5">
          <Key>
            <CornerDownLeft className="size-3" />
          </Key>
          {t('cmd.hint.select')}
        </span>
        <span className="ml-auto flex items-center gap-1.5">
          <Key>Esc</Key>
          {t('cmd.hint.close')}
        </span>
      </div>
    </div>
  )
}

function Key({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="bg-muted text-muted-foreground inline-flex h-[18px] min-w-[18px] items-center justify-center rounded border px-1 font-sans text-[10px] font-medium">
      {children}
    </kbd>
  )
}
