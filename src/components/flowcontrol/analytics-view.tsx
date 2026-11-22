'use client'

// Control analytics: results of the Python/SQL tests in analytics/.
// Laid out like a working paper: test register on the left, findings on the right.

import { useEffect, useMemo, useState } from 'react'
import { Bar, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api } from '@/lib/client/api'
import { useLanguage } from '@/lib/client/language'
import { useFlowControlStore } from '@/lib/client/store'
import { formatAmount, formatDate, shortHash } from '@/lib/client/format'
import type { AnalyticsDTO } from '@/types/flowcontrol'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { Download, Loader2, Play } from 'lucide-react'
import { toast } from 'sonner'
import { EmptyState, LoadingState } from './shared'

const FR: Record<string, string> = {
  SPLIT_PURCHASE: 'Achats fractionnés sous un seuil',
  DUPLICATE_PAYMENT: 'Même fournisseur, même montant, deux fois',
  JUST_BELOW_THRESHOLD: 'Montant juste sous un seuil d’approbation',
  OFF_HOURS_APPROVAL: 'Décision de nuit ou le week-end',
  FAST_APPROVAL: 'Grosse demande approuvée en quelques minutes',
  REQUESTER_SUPPLIER_AFFINITY: 'Un demandeur concentre un fournisseur',
  WAIVED_EVIDENCE: 'Pièce justificative obligatoire dispensée',
  BENFORD_FIRST_TWO: 'Montants sur-représentés (loi de Benford)',
  AMOUNT_OUTLIER: 'Montant hors norme pour sa catégorie',
  SUPPLIER_NEAR_DUPLICATE: 'Même fournisseur sous deux orthographes',
}

const SEVERITY_RULE: Record<string, string> = {
  HIGH: 'border-l-red-600',
  MEDIUM: 'border-l-amber-500',
  LOW: 'border-l-slate-400',
}

export function AnalyticsView() {
  const { language } = useLanguage()
  const fr = language === 'fr'
  const t = (en: string, frText: string) => (fr ? frText : en)
  const openDocument = useFlowControlStore((s) => s.openDocument)
  const [run, setRun] = useState<AnalyticsDTO | null>(null)
  const [loading, setLoading] = useState(true)
  const [running, setRunning] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)

  useEffect(() => {
    api
      .get<{ run: AnalyticsDTO | null }>('/api/audit/analytics')
      .then((d) => setRun(d.run))
      .catch((e: Error) => toast.error(e.message))
      .finally(() => setLoading(false))
  }, [])

  const start = async () => {
    setRunning(true)
    try {
      const d = await api.post<{ run: AnalyticsDTO | null }>('/api/audit/analytics/run')
      setRun(d.run)
      toast.success(t('Tests finished.', 'Tests terminés.'))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Run failed')
    } finally {
      setRunning(false)
    }
  }

  const tests = run?.summary?.tests ?? []
  const active = selected ?? tests.find((x) => x.findings > 0)?.code ?? null
  const findings = useMemo(() => (run?.findings ?? []).filter((f) => f.testCode === active), [run, active])
  const activeTest = tests.find((x) => x.code === active)

  if (loading) return <LoadingState rows={6} />

  const header = (
    <div className="flex flex-col gap-3 border-b pb-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{t('Control analytics', 'Contrôles analytiques')}</h1>
        {run?.summary ? (
          <p className="mt-1 text-sm text-muted-foreground fc-num">
            {run.summary.population.documents.toLocaleString()} {t('requests', 'demandes')} ·{' '}
            {formatAmount(run.summary.population.amount)} · {t('run', 'exécuté le')} {formatDate(run.startedAt)}
            {run.durationMs !== null ? ` · ${(run.durationMs / 1000).toFixed(1)} s` : ''}
          </p>
        ) : null}
      </div>
      <div className="flex gap-2">
        {run?.workpaper ? (
          <Button variant="outline" size="sm" asChild>
            <a href={`/api/audit/analytics/workpaper?run=${run.runId}`}>
              <Download className="mr-2 h-4 w-4" />
              {t('Workpaper (.xlsx)', 'Feuille de travail (.xlsx)')}
            </a>
          </Button>
        ) : null}
        <Button size="sm" onClick={() => void start()} disabled={running}>
          {running ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Play className="mr-2 h-4 w-4" />}
          {t('Run the tests', 'Lancer les tests')}
        </Button>
      </div>
    </div>
  )

  if (!run || !run.summary) {
    return (
      <div className="space-y-5">
        {header}
        <EmptyState
          title={t('No run yet', 'Aucune exécution')}
          description={t(
            'The tests run in Python against the database. Start one here or with `bun run analytics:run`.',
            'Les tests tournent en Python sur la base. Lancez-les ici ou avec `bun run analytics:run`.',
          )}
        />
      </div>
    )
  }

  const s = run.summary
  const benford = s.benford.firstDigit.rows.map((r) => ({ digit: r.digit, actual: r.actual * 100, expected: r.expected * 100 }))

  return (
    <div className="space-y-6">
      {header}

      <p className="text-sm">
        <span className={cn('font-medium', s.auditChain.valid ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600')}>
          {s.auditChain.valid ? t('Audit trail intact.', 'Piste d’audit intacte.') : t('Audit trail broken.', 'Piste d’audit rompue.')}
        </span>{' '}
        <span className="text-muted-foreground">
          {t(
            `${s.auditChain.events} events re-hashed by Python, independently of the app. Latest hash`,
            `${s.auditChain.events} événements recalculés par Python, indépendamment de l’application. Dernier hash`,
          )}{' '}
          <code className="font-mono text-xs">{shortHash(s.auditChain.latestHash ?? '')}</code>
        </span>
      </p>

      <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
        <div>
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t('Test register', 'Registre des tests')}
          </h2>
          <ol className="divide-y rounded-md border bg-card">
            {tests.map((x) => (
              <li key={x.code}>
                <button
                  onClick={() => setSelected(x.code)}
                  className={cn(
                    'flex w-full items-start gap-3 border-l-4 px-3 py-2.5 text-left text-sm hover:bg-muted',
                    SEVERITY_RULE[x.severity],
                    active === x.code && 'bg-muted',
                  )}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block leading-snug">{fr ? FR[x.code] ?? x.title : x.title}</span>
                    <span className="font-mono text-[10px] text-muted-foreground">
                      {x.engine === 'sql' ? `sql/${x.source}` : `python · ${x.source}`}
                    </span>
                  </span>
                  <span className={cn('fc-num text-sm', x.findings ? 'font-semibold' : 'text-muted-foreground')}>{x.findings}</span>
                </button>
              </li>
            ))}
          </ol>
        </div>

        <div className="min-w-0">
          {activeTest ? (
            <>
              <h2 className="text-base font-semibold">{fr ? FR[activeTest.code] ?? activeTest.title : activeTest.title}</h2>
              <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{activeTest.why}</p>
            </>
          ) : null}
          {findings.length === 0 ? (
            <p className="mt-6 text-sm text-muted-foreground">{t('Nothing found by this test.', 'Rien trouvé par ce test.')}</p>
          ) : (
            <table className="mt-4 w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">{t('Reference', 'Référence')}</th>
                  <th className="py-2 pr-3 text-right font-medium">{t('Amount', 'Montant')}</th>
                  <th className="py-2 font-medium">{t('Finding', 'Constat')}</th>
                </tr>
              </thead>
              <tbody>
                {findings.map((f, i) => {
                  const newGroup = i > 0 && f.groupKey !== findings[i - 1].groupKey
                  return (
                    <tr key={f.id} className={cn('align-top', newGroup ? 'border-t-2' : 'border-t')}>
                      <td className="py-2 pr-3 font-mono text-xs whitespace-nowrap">
                        {f.documentId ? (
                          <button className="text-primary underline-offset-2 hover:underline" onClick={() => openDocument(f.documentId!)}>
                            {f.reference}
                          </button>
                        ) : (
                          <span className="text-muted-foreground">{f.groupKey}</span>
                        )}
                      </td>
                      <td className="fc-num py-2 pr-3 text-right whitespace-nowrap">{f.amount !== null ? f.amount.toLocaleString('fr-FR') : ''}</td>
                      <td className="py-2">{f.message}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <div className="grid gap-6 border-t pt-6 lg:grid-cols-2">
        <section>
          <h2 className="text-base font-semibold">{t('First digit vs Benford', 'Premier chiffre vs Benford')}</h2>
          <p className="mt-1 text-sm text-muted-foreground fc-num">
            n = {s.benford.firstDigit.n} · MAD {s.benford.firstDigit.mad.toFixed(4)} · {s.benford.firstDigit.conformity} (Nigrini)
          </p>
          <div className="mt-3 h-56">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={benford} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                <XAxis dataKey="digit" tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                <YAxis unit="%" tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                <Tooltip formatter={(v: number) => `${v.toFixed(1)}%`} contentStyle={{ fontSize: 12 }} />
                <Bar dataKey="actual" name={t('Observed', 'Observé')} fill="var(--chart-1)" />
                <Line dataKey="expected" name="Benford" stroke="var(--foreground)" strokeWidth={1.5} dot={{ r: 2 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section>
          <h2 className="text-base font-semibold">{t('Just under vs just over each line', 'Juste sous vs juste au-dessus de chaque seuil')}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {t(
              'Requests in the 10% band under and over each approval threshold. A smooth distribution gives a ratio near 1.',
              'Demandes dans la bande de 10 % sous et au-dessus de chaque seuil. Une distribution normale donne un ratio proche de 1.',
            )}
          </p>
          <table className="mt-3 w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="py-1.5 font-medium">{t('Category', 'Catégorie')}</th>
                <th className="py-1.5 text-right font-medium">{t('Line', 'Seuil')}</th>
                <th className="py-1.5 text-right font-medium">{t('Under', 'Sous')}</th>
                <th className="py-1.5 text-right font-medium">{t('Over', 'Au-dessus')}</th>
                <th className="py-1.5 text-right font-medium">Ratio</th>
              </tr>
            </thead>
            <tbody className="fc-num">
              {s.thresholdBands.map((b) => (
                <tr key={`${b.category}-${b.threshold}`} className="border-t">
                  <td className="py-1.5">{b.category}</td>
                  <td className="py-1.5 text-right">{b.threshold.toLocaleString('fr-FR')}</td>
                  <td className="py-1.5 text-right">{b.below}</td>
                  <td className="py-1.5 text-right">{b.above}</td>
                  <td className={cn('py-1.5 text-right', (b.ratio ?? 0) >= 2 && 'font-semibold text-red-600')}>
                    {b.ratio ?? '–'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  )
}
