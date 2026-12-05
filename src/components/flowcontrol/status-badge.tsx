// ============================================================================
// FlowControl — Semantic status badge
//
// Maps workflow and document states to a consistent set of colours.
//
// Tinted rather than filled: a table of forty rows carrying solid saturated
// badges is unreadable, and nothing in it can stand out because everything
// already shouts. A soft surface with coloured text keeps the status legible
// at a glance while leaving the amounts as the strongest ink on the row.
// ============================================================================

import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

export type badgeVariant = 'default' | 'secondary' | 'destructive' | 'outline' | 'success' | 'warning' | 'info'

const variantClasses: Record<badgeVariant, string> = {
  default: 'bg-primary text-primary-foreground ring-transparent',
  secondary: 'bg-muted text-muted-foreground ring-border',
  destructive: 'bg-destructive-surface text-destructive ring-destructive/25',
  outline: 'bg-transparent text-muted-foreground ring-border',
  success: 'bg-success-surface text-success ring-success/25',
  warning: 'bg-warning-surface text-warning ring-warning/25',
  info: 'bg-info-surface text-info ring-info/25',
}

export function StatusBadge({
  variant,
  children,
  className,
}: {
  variant: badgeVariant
  children: React.ReactNode
  className?: string
}) {
  return (
    <Badge
      variant="outline"
      className={cn(
        'border-transparent font-medium whitespace-nowrap ring-1 ring-inset',
        variantClasses[variant],
        className,
      )}
    >
      {children}
    </Badge>
  )
}
