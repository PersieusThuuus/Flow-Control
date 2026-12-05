// ============================================================================
// FlowControl — Main dashboard
//
// Role-scoped KPIs, real volume charts, stage bottlenecks, the reader's own
// pending decisions and recent audit activity. Every figure comes from
// /api/dashboard; nothing here is computed or padded client-side.
// ============================================================================

'use client'

import { useEffect, useState } from 'react'
import { api } from '@/lib/client/api'
import { useI18n } from '@/lib/client/language'
import { useFlowControlStore } from '@/lib/client/store'
import { formatAmount, formatHours, formatPercent, shortHash, timeAgo } from '@/lib/client/format'
import type { DashboardDTO } from '@/types/flowcontrol'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { KpiCard, SectionCard, EmptyState, PageHeader } from './shared'
import { StatusBadge } from './status-badge'
import { AnimatedBar, Reveal, Stagger, useReducedMotion } from './motion'
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock,
  FileStack,
  Inbox,
  RefreshCw,
  ScrollText,
  Timer,
  XCircle,
} from 'lucide-react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  LineChart,
  Line,
  CartesianGrid,
} from 'recharts'

/** Shared Recharts styling, so the two charts cannot drift apart. */
const AXIS = {
  tick: { fontSize: 11, fill: 'var(--muted-foreground)' },
  stroke: 'var(--border)',
  tickLine: false,
} as const

const TOOLTIP_STYLE = {
  fontSize: 12,
  borderRadius: 8,
  border: '1px solid var(--border)',
  background: 'var(--popover)',
  color: 'var(--popover-foreground)',
  boxShadow: '0 8px 24px -12px rgb(0 0 0 / 0.25)',
} as const

function ChartLegend({ items }: { items: { color: string; label: string }[] }) {
  return (
    <div className="flex items-center gap-3">
      {items.map((item) => (
        <span key={item.label} className="text-muted-foreground flex items-center gap-1.5 text-[11px]">
          <span className="size-2 rounded-full" style={{ background: item.color }} aria-hidden />
          {item.label}
        </span>
      ))}
    </div>
  )
}

export function DashboardView() {
  const { t } = useI18n()
  const { user, navigate, dataVersion } = useFlowControlStore()
  const reducedMotion = useReducedMotion()
  const [data, setData] = useState<DashboardDTO | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setLoading(true)
      try {
        const result = await api.get<DashboardDTO>('/api/dashboard')
        if (!cancelled) {
          setData(result)
          setError(null)
        }
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : t('common.error.generic'))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [dataVersion, t])

  // The placeholder mirrors the real layout, so the page does not jump when
  // the data lands.
  if (loading && !data) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-9 w-64" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-[104px]" />
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
        </div>
      </div>
    )
  }

  if (error || !data) {
    return (
      <EmptyState
        title={t('dash.unavailable')}
        description={error ?? undefined}
        icon={<AlertTriangle />}
        action={
          <Button variant="outline" size="sm" onClick={() => useFlowControlStore.getState().bumpData()}>
            <RefreshCw className="mr-2 size-4" />
            {t('common.retry')}
          </Button>
        }
      />
    )
  }

  const k = data.kpis
  const chartAnimation = reducedMotion ? 0 : 700

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('dash.welcome', { name: user?.name.split(' ')[0] ?? '' })}
        description={data.scope === 'GLOBAL' ? t('dash.scope.global') : t('dash.scope.scoped')}
        actions={
          <Button variant="outline" size="sm" onClick={() => useFlowControlStore.getState().bumpData()}>
            <RefreshCw className={loading ? 'mr-2 size-4 animate-spin' : 'mr-2 size-4'} />
            {t('common.refresh')}
          </Button>
        }
      />

      {/* ------------------------------------------------------------ KPIs -- */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label={t('dash.kpi.total')}
          value={k.totalRequests}
          hint={t('dash.kpi.total.hint', { amount: formatAmount(k.totalAmount) })}
          icon={<FileStack />}
          delay={0}
        />
        <KpiCard
          label={t('dash.kpi.inReview')}
          value={k.inReview}
          tone="warning"
          hint={t('dash.kpi.inReview.hint', { count: k.myPendingActions })}
          icon={<Inbox />}
          delay={40}
        />
        <KpiCard
          label={t('dash.kpi.approved')}
          value={k.approved}
          tone="success"
          hint={t('dash.kpi.approved.hint', { rate: formatPercent(k.approvalRate) })}
          icon={<CheckCircle2 />}
          delay={80}
        />
        <KpiCard
          label={t('dash.kpi.rejected')}
          value={k.rejected}
          tone="danger"
          hint={t('dash.kpi.rejected.hint', { rate: formatPercent(k.rejectionRate) })}
          icon={<XCircle />}
          delay={120}
        />
        <KpiCard
          label={t('dash.kpi.overdue')}
          value={k.overdue}
          tone="danger"
          hint={t('dash.kpi.overdue.hint')}
          icon={<AlertTriangle />}
          delay={160}
        />
        <KpiCard
          label={t('dash.kpi.avgTime')}
          value={formatHours(k.avgApprovalHours)}
          hint={t('dash.kpi.avgTime.hint')}
          icon={<Clock />}
          delay={200}
        />
        <KpiCard
          label={t('dash.kpi.returned')}
          value={k.returned}
          tone="warning"
          hint={t('dash.kpi.returned.hint')}
          icon={<ClipboardCheck />}
          delay={240}
        />
        <KpiCard
          label={t('dash.kpi.drafts')}
          value={k.drafts}
          hint={t('dash.kpi.drafts.hint')}
          icon={<Timer />}
          delay={280}
        />
      </div>

      {/* -------------------------------------------- the reader's own queue -- */}
      {data.myPendingDocuments.length > 0 ? (
        <Reveal delay={200}>
          <SectionCard
            title={t('dash.pending.title')}
            description={t('dash.pending.description')}
            contentClassName="fc-scroll max-h-72 overflow-y-auto p-2"
          >
            <Stagger step={35} initialDelay={260} className="space-y-1.5">
              {data.myPendingDocuments.map((doc) => (
                <button
                  key={doc.documentId}
                  className="fc-row hover:bg-accent flex w-full flex-col gap-1 rounded-lg border p-3 pl-3.5 text-left sm:flex-row sm:items-center sm:justify-between"
                  onClick={() => navigate('request-detail', doc.documentId)}
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      <span className="fc-mono text-muted-foreground mr-2 text-xs">{doc.reference}</span>
                      {doc.title}
                    </p>
                    <p className="text-muted-foreground mt-0.5 text-xs">
                      {t('dash.pending.meta', { stage: doc.currentStage, since: timeAgo(doc.stepStartedAt) })}
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5 sm:shrink-0">
                    <span className="fc-num text-sm font-semibold">{formatAmount(doc.amount, doc.currency)}</span>
                    <StatusBadge variant="warning">{t('dash.pending.badge')}</StatusBadge>
                    <ChevronRight className="text-muted-foreground/50 size-4" aria-hidden />
                  </div>
                </button>
              ))}
            </Stagger>
          </SectionCard>
        </Reveal>
      ) : null}

      {/* ---------------------------------------------------------- charts -- */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Reveal delay={240}>
          <Card className="gap-0 py-0">
            <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 border-b px-4 py-3.5">
              <div className="min-w-0 space-y-0.5">
                <CardTitle className="text-sm font-semibold">{t('dash.chart.byDept.title')}</CardTitle>
                <CardDescription className="text-xs">{t('dash.chart.byDept.description')}</CardDescription>
              </div>
              <ChartLegend
                items={[
                  { color: 'var(--chart-1)', label: t('dash.chart.total') },
                  { color: 'var(--chart-2)', label: t('dash.chart.approved') },
                ]}
              />
            </CardHeader>
            <CardContent className="h-64 px-2 py-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.byDepartment} margin={{ top: 4, right: 12, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="2 4" vertical={false} stroke="var(--border)" />
                  <XAxis
                    dataKey="name"
                    {...AXIS}
                    interval={0}
                    angle={-18}
                    textAnchor="end"
                    height={58}
                    tickFormatter={(v: string) => (v.length > 15 ? `${v.slice(0, 14)}…` : v)}
                  />
                  <YAxis allowDecimals={false} {...AXIS} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: 'var(--accent)', opacity: 0.55 }} />
                  <Bar
                    dataKey="total"
                    name={t('dash.chart.total')}
                    fill="var(--chart-1)"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={26}
                    animationDuration={chartAnimation}
                  />
                  <Bar
                    dataKey="approved"
                    name={t('dash.chart.approved')}
                    fill="var(--chart-2)"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={26}
                    animationDuration={chartAnimation}
                    animationBegin={120}
                  />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </Reveal>

        <Reveal delay={300}>
          <Card className="gap-0 py-0">
            <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 border-b px-4 py-3.5">
              <div className="min-w-0 space-y-0.5">
                <CardTitle className="text-sm font-semibold">{t('dash.chart.monthly.title')}</CardTitle>
                <CardDescription className="text-xs">{t('dash.chart.monthly.description')}</CardDescription>
              </div>
              <ChartLegend
                items={[
                  { color: 'var(--chart-1)', label: t('dash.chart.total') },
                  { color: 'var(--chart-2)', label: t('dash.chart.approved') },
                ]}
              />
            </CardHeader>
            <CardContent className="h-64 px-2 py-4">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.monthly} margin={{ top: 4, right: 12, left: -18, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="2 4" vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="month" {...AXIS} />
                  <YAxis allowDecimals={false} {...AXIS} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Line
                    type="monotone"
                    dataKey="total"
                    name={t('dash.chart.total')}
                    stroke="var(--chart-1)"
                    strokeWidth={2}
                    dot={{ r: 2.5, strokeWidth: 0, fill: 'var(--chart-1)' }}
                    activeDot={{ r: 4 }}
                    animationDuration={chartAnimation}
                  />
                  <Line
                    type="monotone"
                    dataKey="approved"
                    name={t('dash.chart.approved')}
                    stroke="var(--chart-2)"
                    strokeWidth={2}
                    dot={{ r: 2.5, strokeWidth: 0, fill: 'var(--chart-2)' }}
                    activeDot={{ r: 4 }}
                    animationDuration={chartAnimation}
                    animationBegin={120}
                  />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </Reveal>
      </div>

      {/* ------------------------------------- bottlenecks + audit activity -- */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Reveal delay={340}>
          <SectionCard title={t('dash.bottleneck.title')} description={t('dash.bottleneck.description')}>
            {data.avgTimeByStage.length === 0 ? (
              <EmptyState
                title={t('dash.bottleneck.empty')}
                description={t('dash.bottleneck.emptyHint')}
                icon={<Timer />}
              />
            ) : (
              <div className="space-y-3">
                {data.avgTimeByStage.slice(0, 6).map((stage, index) => {
                  const slowest = data.avgTimeByStage[0]?.avgHours || 1
                  return (
                    <div key={stage.stage}>
                      <div className="flex items-center justify-between gap-3 text-xs">
                        <span className="truncate font-medium">{stage.stage}</span>
                        <span className="fc-num text-muted-foreground shrink-0">{formatHours(stage.avgHours)}</span>
                      </div>
                      <AnimatedBar
                        className="mt-1.5"
                        value={stage.avgHours}
                        max={slowest}
                        delay={380 + index * 60}
                        // Only the worst stage is called out; shading all six
                        // red would say nothing about which to look at first.
                        tone={index === 0 ? 'warning' : 'primary'}
                        label={`${stage.stage} — ${formatHours(stage.avgHours)}`}
                      />
                    </div>
                  )
                })}
              </div>
            )}
          </SectionCard>
        </Reveal>

        <Reveal delay={380}>
          <SectionCard
            title={t('dash.activity.title')}
            description={t('dash.activity.description')}
            contentClassName="fc-scroll max-h-80 overflow-y-auto"
          >
            {data.recentEvents.length === 0 ? (
              <EmptyState
                title={t('dash.activity.restricted')}
                description={t('dash.activity.restrictedHint')}
                icon={<ScrollText />}
              />
            ) : (
              <Stagger step={30} initialDelay={420} className="space-y-2.5">
                {data.recentEvents.map((event) => (
                  <div key={event.seq} className="flex items-start gap-2.5 text-xs">
                    <span className="fc-mono text-muted-foreground/70 mt-px shrink-0 text-[11px]">#{event.seq}</span>
                    <div className="min-w-0">
                      <p className="truncate">
                        <span className="font-medium">{event.action}</span>{' '}
                        <span className="text-muted-foreground">
                          {event.actorName
                            ? t('dash.activity.by', { name: event.actorName })
                            : t('dash.activity.system')}
                        </span>
                      </p>
                      <p className="text-muted-foreground truncate">
                        {timeAgo(event.occurredAt)} · {event.entityType ?? 'système'} ·{' '}
                        <span className="fc-mono">{t('dash.activity.hash', { hash: shortHash(event.hash) })}</span>
                      </p>
                    </div>
                  </div>
                ))}
              </Stagger>
            )}
          </SectionCard>
        </Reveal>
      </div>
    </div>
  )
}
