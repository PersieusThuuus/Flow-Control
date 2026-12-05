// ============================================================================
// FlowControl — Application entry (single user-visible route: "/")
//
// Bootstraps the session, then renders the sign-in screen or the application
// shell with the active view. All data flows through the authenticated API.
// ============================================================================

'use client'

import { useEffect, useState } from 'react'
import { api } from '@/lib/client/api'
import { useFlowControlStore, type ViewKey } from '@/lib/client/store'
import type { SessionUserDTO } from '@/types/flowcontrol'
import { LoginView } from '@/components/flowcontrol/login-view'
import { AppShell } from '@/components/flowcontrol/app-shell'
import { DashboardView } from '@/components/flowcontrol/dashboard-view'
import { MyRequestsView } from '@/components/flowcontrol/my-requests-view'
import { RequestDetailView } from '@/components/flowcontrol/request-detail-view'
import { ApprovalsView } from '@/components/flowcontrol/approvals-view'
import { ApprovalHistoryView } from '@/components/flowcontrol/approval-history-view'
import { NotificationsView } from '@/components/flowcontrol/notifications-view'
import { DelegationsView } from '@/components/flowcontrol/delegations-view'
import { AuditView } from '@/components/flowcontrol/audit-view'
import { AnalyticsView } from '@/components/flowcontrol/analytics-view'
import { ReportsView } from '@/components/flowcontrol/reports-view'
import { AdminView } from '@/components/flowcontrol/admin-view'
import { Workflow } from 'lucide-react'

const VIEWS: Record<ViewKey, React.ComponentType> = {
  dashboard: DashboardView,
  'my-requests': MyRequestsView,
  'request-detail': RequestDetailView,
  approvals: ApprovalsView,
  'approval-history': ApprovalHistoryView,
  notifications: NotificationsView,
  delegations: DelegationsView,
  audit: AuditView,
  analytics: AnalyticsView,
  reports: ReportsView,
  admin: AdminView,
}

export default function FlowControlApp() {
  const { user, setUser, view } = useFlowControlStore()
  const [bootstrapping, setBootstrapping] = useState(true)

  useEffect(() => {
    let cancelled = false
    api
      .get<{ user: SessionUserDTO | null }>('/api/auth/me')
      .then((data) => {
        if (!cancelled) setUser(data.user)
      })
      .catch(() => {
        if (!cancelled) setUser(null)
      })
      .finally(() => {
        if (!cancelled) setBootstrapping(false)
      })
    return () => {
      cancelled = true
    }
  }, [setUser])

  if (bootstrapping) {
    return (
      <div
        className="bg-background flex min-h-screen flex-col items-center justify-center gap-4"
        role="status"
        aria-label="FlowControl"
      >
        <div className="animate-scale-in bg-primary text-primary-foreground flex size-12 items-center justify-center rounded-xl">
          <Workflow className="size-6" />
        </div>
        <div className="animate-fade-in text-center">
          <p className="text-sm font-semibold">FlowControl</p>
          {/* An indeterminate track rather than a spinner: the session check is
              a single request, and a spinner next to a logo reads as a stall. */}
          <div className="bg-muted mx-auto mt-2.5 h-0.5 w-28 overflow-hidden rounded-full">
            <div className="bg-primary/70 h-full w-1/3 animate-[fc-sweep_1.1s_var(--fc-ease)_infinite]" />
          </div>
        </div>
      </div>
    )
  }

  if (!user) return <LoginView />

  const ActiveView = VIEWS[view] ?? DashboardView
  return (
    <AppShell>
      <ActiveView />
    </AppShell>
  )
}
