// ============================================================================
// FlowControl — Shared presentational primitives used by every view.
// ============================================================================

'use client'

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useT } from '@/lib/client/language'
import { CountUp, Reveal } from './motion'

export type Tone = 'default' | 'success' | 'warning' | 'danger' | 'info'

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
}: {
  title: string
  description?: string
  actions?: React.ReactNode
  /** Small label above the title — section or record reference. */
  eyebrow?: string
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        {eyebrow ? (
          <p className="text-muted-foreground mb-1 text-[11px] font-semibold tracking-[0.08em] uppercase">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="truncate text-[1.375rem] leading-tight font-semibold">{title}</h1>
        {description ? <p className="text-muted-foreground mt-1.5 text-sm">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  )
}

/**
 * A single headline figure.
 *
 * The number itself always stays in ink: colouring eight tiles across a
 * dashboard turns a control panel into a traffic light and nothing stands out
 * any more. Tone is carried by the icon chip and the supporting line, which is
 * enough to find the one tile that matters without shouting.
 */
export function KpiCard({
  label,
  value,
  hint,
  tone = 'default',
  icon,
  delay = 0,
}: {
  label: string
  value: string | number
  hint?: string
  tone?: Tone
  icon?: React.ReactNode
  /** Stagger offset when a row of tiles mounts together. */
  delay?: number
}) {
  const chipClass: Record<Tone, string> = {
    default: 'bg-muted text-muted-foreground',
    success: 'bg-success-surface text-success',
    warning: 'bg-warning-surface text-warning',
    danger: 'bg-destructive-surface text-destructive',
    info: 'bg-info-surface text-info',
  }

  const hintClass: Record<Tone, string> = {
    default: 'text-muted-foreground',
    success: 'text-muted-foreground',
    warning: 'text-warning',
    danger: 'text-destructive',
    info: 'text-muted-foreground',
  }

  // A zero count is not a problem, whatever the tile's tone says.
  const emphasised = tone !== 'default' && value !== 0 && value !== '0'

  return (
    <Reveal delay={delay}>
      <Card className="fc-lift gap-0 py-0">
        <CardContent className="flex items-start justify-between gap-3 p-4">
          <div className="min-w-0">
            <p className="text-muted-foreground truncate text-[11px] font-semibold tracking-[0.07em] uppercase">
              {label}
            </p>
            <p className="fc-num mt-2 text-[1.75rem] leading-none font-semibold tabular-nums">
              {typeof value === 'number' ? <CountUp value={value} /> : value}
            </p>
            {hint ? (
              <p className={cn('mt-1.5 truncate text-xs', emphasised ? hintClass[tone] : 'text-muted-foreground')}>
                {hint}
              </p>
            ) : null}
          </div>
          {icon ? (
            <div
              className={cn(
                'flex size-9 shrink-0 items-center justify-center rounded-lg [&_svg]:size-[18px]',
                emphasised ? chipClass[tone] : chipClass.default,
              )}
              aria-hidden
            >
              {icon}
            </div>
          ) : null}
        </CardContent>
      </Card>
    </Reveal>
  )
}

export function SectionCard({
  title,
  description,
  actions,
  children,
  className,
  contentClassName,
}: {
  title: string
  description?: string
  actions?: React.ReactNode
  children: React.ReactNode
  className?: string
  contentClassName?: string
}) {
  return (
    <Card className={cn('gap-0 py-0', className)}>
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 border-b px-4 py-3.5">
        <div className="min-w-0 space-y-0.5">
          <CardTitle className="text-sm font-semibold">{title}</CardTitle>
          {description ? <CardDescription className="text-xs">{description}</CardDescription> : null}
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
      </CardHeader>
      <CardContent className={cn('px-4 py-4', contentClassName)}>{children}</CardContent>
    </Card>
  )
}

export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string
  description?: string
  action?: React.ReactNode
  icon?: React.ReactNode
}) {
  return (
    <div className="animate-fade-in flex flex-col items-center justify-center rounded-lg border border-dashed px-6 py-10 text-center">
      {icon ? (
        <div
          className="bg-muted text-muted-foreground mb-3 flex size-10 items-center justify-center rounded-full [&_svg]:size-5"
          aria-hidden
        >
          {icon}
        </div>
      ) : null}
      <p className="text-sm font-medium">{title}</p>
      {description ? <p className="text-muted-foreground mt-1 max-w-sm text-xs">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  )
}

export function LoadingState({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-2" role="status" aria-busy>
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-12 w-full" />
      ))}
    </div>
  )
}

export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="space-y-3" role="status" aria-busy>
      <Skeleton className="h-9 w-full" />
      {Array.from({ length: rows }).map((_, i) => (
        // Rows taper off so the block reads as "more below", not as a wall.
        <Skeleton key={i} className="h-11 w-full" style={{ opacity: 1 - i * 0.12 }} />
      ))}
    </div>
  )
}

/** Confirmation dialog for sensitive operations (approvals, cancellations…). */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel,
  destructive,
  loading,
  onConfirm,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  confirmLabel: string
  cancelLabel?: string
  destructive?: boolean
  loading?: boolean
  onConfirm: () => void
  children?: React.ReactNode
}) {
  const t = useT()

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        {children ? <div className="py-1">{children}</div> : null}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
            {cancelLabel ?? t('common.cancel')}
          </Button>
          <Button variant={destructive ? 'destructive' : 'default'} onClick={onConfirm} disabled={loading}>
            {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
