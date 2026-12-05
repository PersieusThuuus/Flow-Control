// ============================================================================
// FlowControl — Formatting and status metadata
//
// Everything a view needs to turn raw API values into something readable:
// amounts, dates, durations, and the label/colour pairs for statuses, roles
// and control exceptions.
//
// These are plain functions and objects, called from hundreds of places, so
// they read the active locale from a module variable that LanguageProvider
// keeps up to date instead of taking it as an argument everywhere. The status
// maps expose `label` as a getter for the same reason: call sites keep reading
// `META[status].label` and get the current language without being rewritten.
// ============================================================================

import type { DocumentStatus, InstanceStatus, Severity, ApprovalAction, RoleKey } from '@/types/flowcontrol'
import type { badgeVariant } from '@/components/flowcontrol/status-badge'
import { INTL_LOCALE, translate, type TranslationKey } from './i18n'
import { getLocale } from './locale-store'

function intl(): string {
  return INTL_LOCALE[getLocale()]
}

// ----------------------------------------------------------------- numbers --

/**
 * Amounts are whole units: MAD centimes never appear on a purchase order and
 * the extra two digits only make a column of figures harder to scan.
 */
export function formatAmount(amount: number, currency = 'MAD'): string {
  try {
    return new Intl.NumberFormat(intl(), {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
      currencyDisplay: 'code',
    }).format(amount)
  } catch {
    // Unknown or malformed currency code: still show the figure.
    return `${new Intl.NumberFormat(intl(), { maximumFractionDigits: 0 }).format(amount)} ${currency}`
  }
}

export function formatCount(value: number): string {
  return new Intl.NumberFormat(intl()).format(value)
}

export function formatBytes(bytes: number): string {
  const n = (value: number, digits = 1) =>
    new Intl.NumberFormat(intl(), { maximumFractionDigits: digits }).format(value)
  if (bytes < 1024) return `${n(bytes, 0)} o`
  if (bytes < 1024 * 1024) return `${n(bytes / 1024)} ko`
  return `${n(bytes / (1024 * 1024))} Mo`
}

export function formatPercent(rate: number | null | undefined): string {
  if (rate === null || rate === undefined) return '—'
  return new Intl.NumberFormat(intl(), {
    style: 'percent',
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(rate)
}

// ------------------------------------------------------------------- dates --

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString(intl(), {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function formatDateOnly(iso: string | null | undefined): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString(intl(), { day: '2-digit', month: 'short', year: 'numeric' })
}

/** Relative time, falling back to an absolute date past a month. */
export function timeAgo(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'

  const minutes = Math.floor((Date.now() - date.getTime()) / 60000)
  if (minutes < 1) return translate(getLocale(), 'time.justNow')
  if (minutes < 60) return translate(getLocale(), 'time.minutes', { count: minutes })

  const hours = Math.floor(minutes / 60)
  if (hours < 24) return translate(getLocale(), 'time.hours', { count: hours })

  const days = Math.floor(hours / 24)
  if (days < 30) return translate(getLocale(), 'time.days', { count: days })

  return formatDateOnly(iso)
}

/**
 * Durations are reported in the unit a reader can judge: minutes for a stage
 * that cleared immediately, days for one that sat for a week.
 */
export function formatHours(hours: number | null | undefined): string {
  if (hours === null || hours === undefined || !Number.isFinite(hours)) return '—'
  const n = (value: number, digits: number) =>
    new Intl.NumberFormat(intl(), { maximumFractionDigits: digits }).format(value)
  if (hours < 1) return `${n(hours * 60, 0)} min`
  if (hours < 48) return `${n(hours, 1)} h`
  return `${n(hours / 24, 1)} j`
}

/** Truncates a hash for display while keeping a verifiable prefix. */
export function shortHash(hash: string): string {
  return hash.length > 16 ? `${hash.slice(0, 12)}…${hash.slice(-4)}` : hash
}

// --------------------------------------------------------- status metadata --

/**
 * Attaches a live `label` to a metadata record. The getter resolves against
 * the active locale at read time, which is what lets `META[x].label` stay
 * correct after a language switch without every view subscribing to context.
 */
function labelled<M extends Record<string, unknown>>(
  key: TranslationKey,
  rest: M,
): M & { label: string } {
  return Object.defineProperty({ ...rest }, 'label', {
    enumerable: true,
    get: () => translate(getLocale(), key),
  }) as M & { label: string }
}

type StatusMeta = { label: string; variant: badgeVariant; dot: string }
type SimpleMeta = { label: string; variant: badgeVariant }

export const DOCUMENT_STATUS_META: Record<DocumentStatus, StatusMeta> = {
  DRAFT: labelled('status.doc.DRAFT', { variant: 'secondary' as badgeVariant, dot: 'bg-muted-foreground' }),
  IN_REVIEW: labelled('status.doc.IN_REVIEW', { variant: 'warning' as badgeVariant, dot: 'bg-warning' }),
  APPROVED: labelled('status.doc.APPROVED', { variant: 'success' as badgeVariant, dot: 'bg-success' }),
  REJECTED: labelled('status.doc.REJECTED', { variant: 'destructive' as badgeVariant, dot: 'bg-destructive' }),
  RETURNED: labelled('status.doc.RETURNED', { variant: 'warning' as badgeVariant, dot: 'bg-warning' }),
  CANCELLED: labelled('status.doc.CANCELLED', { variant: 'outline' as badgeVariant, dot: 'bg-muted-foreground' }),
}

export const INSTANCE_STATUS_META: Record<InstanceStatus, SimpleMeta> = {
  IN_PROGRESS: labelled('status.instance.IN_PROGRESS', { variant: 'warning' as badgeVariant }),
  APPROVED: labelled('status.instance.APPROVED', { variant: 'success' as badgeVariant }),
  REJECTED: labelled('status.instance.REJECTED', { variant: 'destructive' as badgeVariant }),
  RETURNED_FOR_CORRECTION: labelled('status.instance.RETURNED_FOR_CORRECTION', { variant: 'warning' as badgeVariant }),
  CANCELLED: labelled('status.instance.CANCELLED', { variant: 'outline' as badgeVariant }),
  SUSPENDED: labelled('status.instance.SUSPENDED', { variant: 'secondary' as badgeVariant }),
}

export const SEVERITY_META: Record<Severity, SimpleMeta> = {
  LOW: labelled('severity.LOW', { variant: 'secondary' as badgeVariant }),
  MEDIUM: labelled('severity.MEDIUM', { variant: 'warning' as badgeVariant }),
  HIGH: labelled('severity.HIGH', { variant: 'destructive' as badgeVariant }),
  CRITICAL: labelled('severity.CRITICAL', { variant: 'destructive' as badgeVariant }),
}

export const ACTION_META: Record<ApprovalAction, SimpleMeta> = {
  APPROVE: labelled('action.APPROVE', { variant: 'success' as badgeVariant }),
  REJECT: labelled('action.REJECT', { variant: 'destructive' as badgeVariant }),
  RETURN_FOR_CORRECTION: labelled('action.RETURN_FOR_CORRECTION', { variant: 'warning' as badgeVariant }),
  COMMENT: labelled('action.COMMENT', { variant: 'secondary' as badgeVariant }),
}

const ROLE_KEYS: RoleKey[] = [
  'SUPER_ADMIN',
  'PURCHASING',
  'DEPT_MANAGER',
  'FIN_CONTROLLER',
  'ACCOUNTANT',
  'TREASURY',
  'GENERAL_DIRECTOR',
  'INTERNAL_AUDITOR',
]

/** Role display names, resolved against the active locale on read. */
export const ROLE_LABELS: Record<RoleKey, string> = Object.defineProperties(
  {} as Record<RoleKey, string>,
  Object.fromEntries(
    ROLE_KEYS.map((role) => [
      role,
      { enumerable: true, get: () => translate(getLocale(), `role.${role}` as TranslationKey) },
    ]),
  ),
)

const EXCEPTION_TYPES = [
  'SOD_SELF_APPROVAL',
  'SOD_ROLE_PAIR',
  'SOD_MULTI_STAGE',
  'THRESHOLD_BREACH',
  'OVERDUE_STAGE',
  'REPEATED_RETURN',
  'REPEATED_REJECTION',
  'FAST_TRACK_SEQUENCE',
  'MISSING_EVIDENCE',
  'UNAUTHORIZED_ACCESS',
] as const

export const EXCEPTION_TYPE_LABELS: Record<string, string> = Object.defineProperties(
  {} as Record<string, string>,
  Object.fromEntries(
    EXCEPTION_TYPES.map((type) => [
      type,
      { enumerable: true, get: () => translate(getLocale(), `exception.${type}` as TranslationKey) },
    ]),
  ),
)

/** Unknown types are shown verbatim: a new server-side code must stay visible. */
export function exceptionLabel(type: string): string {
  return EXCEPTION_TYPE_LABELS[type] ?? type
}

export function roleLabel(role: RoleKey): string {
  return ROLE_LABELS[role] ?? role
}
