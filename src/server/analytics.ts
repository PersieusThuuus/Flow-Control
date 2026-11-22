// Bridge to the Python control analytics (analytics/ at the repository root).
// Python does the work and writes AnalyticsRun/AnalyticsFinding; this module
// starts it and reads the result back. Nothing here recomputes a finding.

import { execFile } from 'child_process'
import path from 'path'
import { db } from '@/lib/db'
import { ApiError } from '@/server/api'
import type { AnalyticsDTO, AnalyticsFindingDTO } from '@/types/flowcontrol'

const ROOT = process.cwd()
export const WORKPAPER_DIR = path.join(ROOT, 'analytics', 'out')
const PYTHON = process.env.PYTHON_BIN || (process.platform === 'win32' ? 'py' : 'python3')

let running: Promise<string> | null = null

export function runAnalytics(actorId: string): Promise<string> {
  // One run at a time: two concurrent runs would race on the audit chain.
  if (running) throw new ApiError(409, 'ANALYTICS_BUSY', 'A run is already in progress.')
  running = new Promise<string>((resolve, reject) => {
    execFile(
      PYTHON,
      ['-m', 'analytics', 'run', '--json', '--actor', actorId],
      { cwd: ROOT, timeout: 120_000, env: process.env, windowsHide: true },
      (error, stdout, stderr) => {
        if (error) {
          const missing = (error as NodeJS.ErrnoException).code === 'ENOENT'
          reject(
            new ApiError(
              503,
              'ANALYTICS_UNAVAILABLE',
              missing
                ? `Python was not found (${PYTHON}). Install Python 3.11+ or set PYTHON_BIN.`
                : `The analytics run failed: ${stderr.trim().split('\n').slice(-1)[0] || error.message}`,
            ),
          )
          return
        }
        try {
          resolve((JSON.parse(stdout.trim().split('\n').pop() ?? '{}') as { runId: string }).runId)
        } catch {
          reject(new ApiError(500, 'ANALYTICS_OUTPUT', 'Unexpected output from the analytics run.'))
        }
      },
    )
  }).finally(() => {
    running = null
  })
  return running
}

export async function latestAnalytics(): Promise<AnalyticsDTO | null> {
  const run = await db.analyticsRun.findFirst({
    orderBy: { startedAt: 'desc' },
    include: { findings: { orderBy: [{ severity: 'asc' }, { score: 'desc' }] } },
  })
  if (!run) return null
  const findings: AnalyticsFindingDTO[] = run.findings.map((f) => ({
    id: f.id,
    testCode: f.testCode,
    severity: f.severity as AnalyticsFindingDTO['severity'],
    score: f.score,
    message: f.message,
    documentId: f.documentId,
    reference: f.reference,
    amount: f.amount === null ? null : Number(f.amount),
    groupKey: f.groupKey,
    detail: f.detail ? (JSON.parse(f.detail) as Record<string, unknown>) : {},
  }))
  return {
    runId: run.id,
    startedAt: run.startedAt.toISOString(),
    durationMs: run.finishedAt ? run.finishedAt.getTime() - run.startedAt.getTime() : null,
    population: run.population,
    workpaper: run.workpaperPath,
    summary: run.summary ? (JSON.parse(run.summary) as AnalyticsDTO['summary']) : null,
    findings,
  }
}
