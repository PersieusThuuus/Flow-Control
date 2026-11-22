import type { NextRequest } from 'next/server'
import { assertSameOrigin, handle, requirePermission, requireUser } from '@/server/api'
import { latestAnalytics, runAnalytics } from '@/server/analytics'

/**
 * POST /api/audit/analytics/run: start the Python control tests and wait for them.
 * The Python side appends ANALYTICS_RUN to the audit chain with this user as actor.
 */
export async function POST(req: NextRequest) {
  return handle(async () => {
    assertSameOrigin(req)
    const user = await requireUser()
    requirePermission(user, 'audit.view')
    await runAnalytics(user.id)
    return { run: await latestAnalytics() }
  })
}
