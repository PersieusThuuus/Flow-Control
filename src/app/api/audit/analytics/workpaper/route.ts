import { readFile } from 'fs/promises'
import path from 'path'
import type { NextRequest } from 'next/server'
import { db } from '@/lib/db'
import { recordAudit } from '@/server/audit'
import { ApiError, getClientIp, handle, requirePermission, requireUser } from '@/server/api'
import { WORKPAPER_DIR } from '@/server/analytics'

/** GET /api/audit/analytics/workpaper?run=<id>: the Excel workpaper of a run. */
export async function GET(req: NextRequest) {
  return handle(async () => {
    const user = await requireUser()
    requirePermission(user, 'audit.export')
    const runId = new URL(req.url).searchParams.get('run') ?? ''
    const run = await db.analyticsRun.findUnique({ where: { id: runId }, select: { workpaperPath: true } })
    if (!run?.workpaperPath) throw new ApiError(404, 'NOT_FOUND', 'No workpaper for this run.')
    // The file name comes from our own table, but never trust a path anyway.
    const name = path.basename(run.workpaperPath)
    let buffer: Buffer
    try {
      buffer = await readFile(path.join(WORKPAPER_DIR, name))
    } catch {
      throw new ApiError(404, 'NOT_FOUND', 'The workpaper file is no longer on disk. Run the tests again.')
    }
    await recordAudit(db, {
      actor: { id: user.id, role: user.role },
      action: 'AUDIT_EXPORTED',
      entityType: 'analytics_run',
      entityId: runId,
      details: { format: 'xlsx', file: name },
      ip: getClientIp(req),
    })
    return new Response(new Uint8Array(buffer), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="flowcontrol-${name}"`,
        'X-Content-Type-Options': 'nosniff',
      },
    })
  })
}
