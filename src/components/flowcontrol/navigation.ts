// ============================================================================
// FlowControl — Navigation map
//
// Single description of the application's screens, consumed by the sidebar and
// by the command palette so the two can never drift apart.
//
// `roles` controls *visibility only*. The server permission matrix in
// src/server/rbac.ts remains the enforcement point: a hidden menu entry is not
// a security control, and anything reachable by typing a URL is checked there.
// ============================================================================

import {
  BarChart3,
  Bell,
  ClipboardCheck,
  FileStack,
  History,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  Sigma,
  UserCog,
} from 'lucide-react'
import type { ViewKey } from '@/lib/client/store'
import type { RoleKey } from '@/types/flowcontrol'
import type { TranslationKey } from '@/lib/client/i18n'

export type NavGroupKey = 'work' | 'control' | 'system'

export type NavItem = {
  key: ViewKey
  labelKey: TranslationKey
  icon: React.ComponentType<{ className?: string }>
  roles: RoleKey[]
  group: NavGroupKey
}

const EVERYONE: RoleKey[] = [
  'SUPER_ADMIN',
  'PURCHASING',
  'DEPT_MANAGER',
  'FIN_CONTROLLER',
  'ACCOUNTANT',
  'TREASURY',
  'GENERAL_DIRECTOR',
  'INTERNAL_AUDITOR',
]

/** Roles that take approval decisions. */
const APPROVERS: RoleKey[] = [
  'DEPT_MANAGER',
  'FIN_CONTROLLER',
  'ACCOUNTANT',
  'TREASURY',
  'GENERAL_DIRECTOR',
]

export const NAV_GROUPS: { key: NavGroupKey; labelKey: TranslationKey }[] = [
  { key: 'work', labelKey: 'nav.group.work' },
  { key: 'control', labelKey: 'nav.group.control' },
  { key: 'system', labelKey: 'nav.group.system' },
]

export const NAV_ITEMS: NavItem[] = [
  { key: 'dashboard', labelKey: 'nav.dashboard', icon: LayoutDashboard, roles: EVERYONE, group: 'work' },
  { key: 'my-requests', labelKey: 'nav.myRequests', icon: FileStack, roles: EVERYONE, group: 'work' },
  { key: 'approvals', labelKey: 'nav.approvals', icon: ClipboardCheck, roles: APPROVERS, group: 'work' },
  { key: 'approval-history', labelKey: 'nav.approvalHistory', icon: History, roles: APPROVERS, group: 'work' },
  { key: 'notifications', labelKey: 'nav.notifications', icon: Bell, roles: EVERYONE, group: 'work' },

  { key: 'audit', labelKey: 'nav.audit', icon: ShieldCheck, roles: ['SUPER_ADMIN', 'INTERNAL_AUDITOR'], group: 'control' },
  { key: 'analytics', labelKey: 'nav.analytics', icon: Sigma, roles: ['SUPER_ADMIN', 'INTERNAL_AUDITOR'], group: 'control' },
  { key: 'reports', labelKey: 'nav.reports', icon: BarChart3, roles: EVERYONE, group: 'control' },

  {
    key: 'delegations',
    labelKey: 'nav.delegations',
    icon: UserCog,
    roles: ['SUPER_ADMIN', ...APPROVERS],
    group: 'system',
  },
  { key: 'admin', labelKey: 'nav.admin', icon: Settings, roles: ['SUPER_ADMIN'], group: 'system' },
]

export function navItemsFor(role: RoleKey): NavItem[] {
  return NAV_ITEMS.filter((item) => item.roles.includes(role))
}

/** Nav items for a role, bucketed into the groups that actually have entries. */
export function navGroupsFor(role: RoleKey): { key: NavGroupKey; labelKey: TranslationKey; items: NavItem[] }[] {
  const items = navItemsFor(role)
  return NAV_GROUPS.map((group) => ({
    ...group,
    items: items.filter((item) => item.group === group.key),
  })).filter((group) => group.items.length > 0)
}

export function navItem(key: ViewKey): NavItem | undefined {
  return NAV_ITEMS.find((item) => item.key === key)
}
