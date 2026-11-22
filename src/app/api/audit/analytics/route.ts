import { handle, requirePermission, requireUser } from '@/server/api'
import { latestAnalytics } from '@/server/analytics'

/** GET /api/audit/analytics: the latest control analytics run and its findings. */
export async function GET() {
  return handle(async () => {
    const user = await requireUser()
    requirePermission(user, 'audit.view')
    return { run: await latestAnalytics() }
  })
}
