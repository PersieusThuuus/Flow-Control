// ============================================================================
// FlowControl — Motion primitives
//
// Four pieces, no animation library. The CSS lives in globals.css; these
// components only decide *when* a thing animates and by how much it is
// delayed, which keeps the work on the compositor instead of in React.
//
// Every primitive degrades to a static render when the operating system asks
// for reduced motion, and every entrance is "both"-filled so a component that
// mounts mid-animation is never left invisible.
// ============================================================================

'use client'

import { Children, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { cn } from '@/lib/utils'

/* ------------------------------------------------------------------------- */
/* prefers-reduced-motion                                                    */
/* ------------------------------------------------------------------------- */

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'

let mediaQuery: MediaQueryList | null = null

function getMediaQuery(): MediaQueryList | null {
  if (mediaQuery) return mediaQuery
  if (typeof window === 'undefined') return null
  mediaQuery = window.matchMedia(REDUCED_MOTION_QUERY)
  return mediaQuery
}

function subscribeToReducedMotion(onChange: () => void): () => void {
  const query = getMediaQuery()
  if (!query) return () => {}
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

function getReducedMotion(): boolean {
  return getMediaQuery()?.matches ?? false
}

/** Always false while server-rendering and during hydration. */
function getServerReducedMotion(): boolean {
  return false
}

/**
 * Whether the operating system has asked for reduced motion — and keeps
 * tracking it, because people turn it on mid-session, usually because
 * something on screen is making them ill.
 */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribeToReducedMotion, getReducedMotion, getServerReducedMotion)
}

/* ------------------------------------------------------------------------- */
/* Reveal                                                                    */
/* ------------------------------------------------------------------------- */

/**
 * Fades a block up into place on mount.
 *
 * `delay` is passed to CSS as a custom property rather than baked into a
 * class, so an arbitrary number of siblings can be offset without generating
 * a class per index.
 */
export function Reveal({
  children,
  delay = 0,
  variant = 'up',
  className,
  as: Tag = 'div',
}: {
  children: React.ReactNode
  /** Milliseconds to wait before starting. */
  delay?: number
  /** `up` also translates; `fade` only changes opacity. */
  variant?: 'up' | 'fade'
  className?: string
  as?: 'div' | 'section' | 'li' | 'tr'
}) {
  return (
    <Tag
      className={cn(variant === 'up' ? 'fc-reveal' : 'fc-reveal-fade', className)}
      style={delay ? ({ '--fc-d': `${delay}ms` } as React.CSSProperties) : undefined}
    >
      {children}
    </Tag>
  )
}

/* ------------------------------------------------------------------------- */
/* Stagger                                                                   */
/* ------------------------------------------------------------------------- */

/**
 * Reveals children one after another.
 *
 * The delay is capped (`maxSteps`) because a list of sixty invoices would
 * otherwise keep the last row hidden for two and a half seconds. Past the cap
 * every remaining row shares the final delay, which still reads as a cascade
 * but finishes promptly.
 */
export function Stagger({
  children,
  step = 45,
  initialDelay = 0,
  maxSteps = 10,
  className,
  itemClassName,
}: {
  children: React.ReactNode
  /** Milliseconds between two consecutive children. */
  step?: number
  initialDelay?: number
  maxSteps?: number
  className?: string
  itemClassName?: string
}) {
  // Children.toArray drops null, undefined and booleans, so a conditional
  // child renders nothing rather than an empty animated wrapper.
  const items = Children.toArray(children)

  return (
    <div className={className}>
      {items.map((child, index) => (
        <div
          key={index}
          className={cn('fc-reveal', itemClassName)}
          style={{ '--fc-d': `${initialDelay + Math.min(index, maxSteps) * step}ms` } as React.CSSProperties}
        >
          {child}
        </div>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------------- */
/* CountUp                                                                   */
/* ------------------------------------------------------------------------- */

function defaultFormat(value: number): string {
  return Math.round(value).toLocaleString('fr-FR')
}

/**
 * Counts up to a figure instead of snapping to it.
 *
 * Split in two so the animated path owns the only effect: a reader who has
 * asked for reduced motion, or a figure that is not a finite number, gets the
 * plain render with no timer attached at all.
 */
export function CountUp({
  value,
  duration = 650,
  format,
  className,
}: {
  value: number
  duration?: number
  /** Receives the interpolated value, so it must tolerate fractions. */
  format?: (value: number) => string
  className?: string
}) {
  const reduced = useReducedMotion()

  if (reduced || !Number.isFinite(value)) {
    return <span className={cn('fc-num', className)}>{(format ?? defaultFormat)(value)}</span>
  }

  return <AnimatedNumber value={value} duration={duration} format={format} className={className} />
}

function AnimatedNumber({
  value,
  duration,
  format,
  className,
}: {
  value: number
  duration: number
  format?: (value: number) => string
  className?: string
}) {
  // Starts at zero: the run-up from nothing is the point of the tile.
  const [display, setDisplay] = useState(0)
  const displayRef = useRef(0)

  useEffect(() => {
    // Resuming from whatever is on screen, rather than from zero, means a
    // dashboard refresh does not flicker every tile back through 0.
    const from = displayRef.current
    if (from === value) return

    let frame = 0
    const started = performance.now()
    const delta = value - from

    const tick = (now: number) => {
      const progress = Math.min(1, (now - started) / duration)
      // easeOutCubic: quick arrival, no overshoot. Figures must not bounce.
      const eased = 1 - Math.pow(1 - progress, 3)
      const next = progress < 1 ? from + delta * eased : value
      displayRef.current = next
      setDisplay(next)
      if (progress < 1) frame = requestAnimationFrame(tick)
    }

    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value, duration])

  const render = format ?? defaultFormat

  // While it ticks the figure is decoration; assistive technology should only
  // ever be given the settled value.
  return (
    <span className={cn('fc-num', className)}>
      <span aria-hidden>{render(display)}</span>
      <span className="sr-only">{render(value)}</span>
    </span>
  )
}

/* ------------------------------------------------------------------------- */
/* AnimatedBar                                                               */
/* ------------------------------------------------------------------------- */

/**
 * Horizontal proportion bar that grows from its left edge on mount.
 *
 * Grows with `transform: scaleX` rather than `width`, so the browser never has
 * to re-lay-out the row it sits in.
 */
export function AnimatedBar({
  value,
  max,
  delay = 0,
  tone = 'primary',
  label,
  className,
}: {
  value: number
  max: number
  delay?: number
  tone?: 'primary' | 'success' | 'warning' | 'danger' | 'info'
  /** Announced to screen readers; the bar itself carries the progressbar role. */
  label?: string
  className?: string
}) {
  const safeMax = max > 0 ? max : 1
  const ratio = Math.max(0, Math.min(1, value / safeMax))
  // Keep a sliver visible for any non-zero value, so "very small" never reads
  // as "nothing at all".
  const percent = value > 0 ? Math.max(2, ratio * 100) : 0

  const toneClass = {
    primary: 'bg-primary',
    success: 'bg-success',
    warning: 'bg-warning',
    danger: 'bg-destructive',
    info: 'bg-info',
  }[tone]

  return (
    <div
      className={cn('bg-muted h-1.5 w-full overflow-hidden rounded-full', className)}
      role="progressbar"
      aria-valuenow={Math.round(ratio * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <div
        className={cn('fc-bar h-full rounded-full', toneClass)}
        style={{ width: `${percent}%`, '--fc-d': `${delay}ms` } as React.CSSProperties}
      />
    </div>
  )
}
