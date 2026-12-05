// ============================================================================
// FlowControl — Application shell
//
// Single-route enterprise layout: a role-aware rail, a top bar carrying the
// command palette and the notification centre, and the active view.
//
// Navigation visibility mirrors the server-side RBAC matrix. The server stays
// the enforcement point — a hidden menu entry is not a security control.
// ============================================================================

'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTheme } from 'next-themes'
import { api } from '@/lib/client/api'
import { useI18n } from '@/lib/client/language'
import { translate } from '@/lib/client/i18n'
import { ROLE_LABELS, timeAgo } from '@/lib/client/format'
import { getLocale } from '@/lib/client/locale-store'
import { useFlowControlStore } from '@/lib/client/store'
import type { NotificationDTO } from '@/types/flowcontrol'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { AlertTriangle, Bell, Check, LogOut, Menu, Moon, Search, Sun, Workflow } from 'lucide-react'
import { toast } from 'sonner'
import { navGroupsFor, navItem } from './navigation'
import { CommandPalette } from './command-palette'

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, view, navigate, notifications, unreadCount, setNotifications } = useFlowControlStore()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const { theme, setTheme } = useTheme()
  const { t, locale, setLocale } = useI18n()

  const pollNotifications = useCallback(async () => {
    try {
      const data = await api.get<{ items: NotificationDTO[]; unreadCount: number }>('/api/notifications')
      setNotifications(data.items, data.unreadCount)
    } catch {
      // Silent: notification polling must never break the UI.
    }
  }, [setNotifications])

  useEffect(() => {
    if (!user) return
    void pollNotifications()
    const timer = setInterval(pollNotifications, 30000)
    return () => clearInterval(timer)
  }, [user, pollNotifications])

  // Ctrl/⌘+K anywhere. Suppressed while a text field has focus only for "/",
  // which is why the palette is bound to a modifier instead.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setPaletteOpen((open) => !open)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const groups = useMemo(() => (user ? navGroupsFor(user.role) : []), [user])

  const logout = async () => {
    try {
      await api.post('/api/auth/logout')
    } catch {
      // Ignore — the cookie is cleared regardless.
    }
    window.location.reload()
  }

  const openLinkedNotification = (notification: NotificationDTO) => {
    if (notification.link?.startsWith('document:')) {
      navigate('request-detail', notification.link.slice('document:'.length))
    } else {
      navigate('notifications')
    }
  }

  if (!user) return null

  const initials =
    user.name
      .split(/\s+/)
      .filter(Boolean)
      .map((part) => part[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || '?'

  // The detail view is a child of the request list, so it borrows its title.
  const activeItem = navItem(view)
  const headingKey = activeItem?.labelKey ?? (view === 'request-detail' ? 'nav.myRequests' : 'nav.dashboard')

  const rail = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2.5 px-4 py-4">
        <div className="bg-sidebar-primary text-sidebar-primary-foreground flex size-9 shrink-0 items-center justify-center rounded-lg">
          <Workflow className="size-5" />
        </div>
        <div className="min-w-0">
          <p className="text-sidebar-foreground text-sm leading-tight font-semibold">FlowControl</p>
          <p className="text-sidebar-foreground/60 truncate text-[11px] leading-tight">{t('shell.tagline')}</p>
        </div>
      </div>
      <div className="fc-rail-divider mx-4" />

      <nav className="fc-scroll flex-1 overflow-y-auto px-2.5 py-3" aria-label={t('shell.navigation')}>
        {groups.map((group, groupIndex) => (
          <div key={group.key} className={cn(groupIndex > 0 && 'mt-5')}>
            <p className="text-sidebar-foreground/40 px-2.5 pb-1.5 text-[10px] font-semibold tracking-[0.09em] uppercase">
              {t(group.labelKey)}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon
                const active = view === item.key
                return (
                  <button
                    key={item.key}
                    onClick={() => {
                      navigate(item.key)
                      setMobileOpen(false)
                    }}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'group relative flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors duration-150',
                      active
                        ? 'bg-sidebar-accent text-sidebar-accent-foreground font-medium'
                        : 'text-sidebar-foreground/75 hover:bg-sidebar-accent/55 hover:text-sidebar-accent-foreground',
                    )}
                  >
                    {/* Active marker: scales in rather than appearing, so moving
                        between entries reads as the indicator travelling. */}
                    <span
                      aria-hidden
                      className={cn(
                        'bg-sidebar-primary absolute inset-y-1.5 left-0 w-[2.5px] origin-center rounded-full transition-transform duration-200',
                        active ? 'scale-y-100' : 'scale-y-0',
                      )}
                    />
                    <Icon
                      className={cn(
                        'size-4 shrink-0 transition-colors',
                        active ? 'text-sidebar-primary' : 'text-sidebar-foreground/55 group-hover:text-sidebar-foreground',
                      )}
                    />
                    <span className="truncate">{t(item.labelKey)}</span>
                    {item.key === 'notifications' && unreadCount > 0 ? (
                      <span className="bg-sidebar-primary text-sidebar-primary-foreground ml-auto rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums">
                        {unreadCount > 99 ? '99+' : unreadCount}
                      </span>
                    ) : null}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-sidebar-border border-t px-4 py-3">
        <p className="text-sidebar-foreground/45 text-[10px] font-semibold tracking-[0.09em] uppercase">
          {t('shell.signedInAs')}
        </p>
        <p className="text-sidebar-foreground mt-1 truncate text-sm font-medium">{user.name}</p>
        <p className="text-sidebar-foreground/60 truncate text-xs">{ROLE_LABELS[user.role]}</p>
      </div>
    </div>
  )

  return (
    <div className="bg-background flex min-h-screen flex-col">
      <div className="flex flex-1">
        <aside className="bg-sidebar text-sidebar-foreground border-sidebar-border sticky top-0 hidden h-screen w-60 shrink-0 border-r lg:block">
          {rail}
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="bg-background/85 supports-[backdrop-filter]:bg-background/70 sticky top-0 z-30 flex h-14 items-center gap-2 border-b px-3 backdrop-blur sm:px-5">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="lg:hidden" aria-label={t('shell.openMenu')}>
                  <Menu className="size-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="bg-sidebar text-sidebar-foreground w-64 p-0">
                <SheetTitle className="sr-only">{t('shell.navigation')}</SheetTitle>
                {rail}
              </SheetContent>
            </Sheet>

            <div className="flex min-w-0 flex-1 items-center gap-2">
              {activeItem ? <activeItem.icon className="text-muted-foreground hidden size-4 shrink-0 sm:block" /> : null}
              <p className="truncate text-sm font-medium">{t(headingKey)}</p>
            </div>

            {/* The palette is the primary way around the app, so it gets a real
                affordance in the bar rather than only a hidden shortcut. */}
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="text-muted-foreground hover:border-ring/50 hover:text-foreground bg-card hidden h-8 items-center gap-2 rounded-md border px-2.5 text-xs transition-colors sm:flex"
            >
              <Search className="size-3.5" aria-hidden />
              <span>{t('shell.commandHint')}</span>
              <kbd className="bg-muted ml-2 rounded border px-1.5 py-0.5 font-sans text-[10px] font-medium">
                Ctrl K
              </kbd>
            </button>
            <Button
              variant="ghost"
              size="icon"
              className="sm:hidden"
              aria-label={t('common.search')}
              onClick={() => setPaletteOpen(true)}
            >
              <Search className="size-[18px]" />
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="relative" aria-label={t('nav.notifications')}>
                  <Bell className="size-[18px]" />
                  {unreadCount > 0 ? (
                    <span
                      className="bg-destructive absolute top-1.5 right-1.5 size-2 rounded-full"
                      aria-hidden
                    />
                  ) : null}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-80 p-0">
                <DropdownMenuLabel className="flex items-center justify-between px-3 py-2.5">
                  <span className="text-sm">{t('nav.notifications')}</span>
                  <span className="text-muted-foreground text-xs font-normal">
                    {t('shell.notifications.unreadCount', { count: unreadCount })}
                  </span>
                </DropdownMenuLabel>
                <DropdownMenuSeparator className="my-0" />
                <div className="fc-scroll max-h-80 overflow-y-auto py-1">
                  {notifications.length === 0 ? (
                    <p className="text-muted-foreground px-3 py-8 text-center text-xs">
                      {t('shell.notifications.empty')}
                    </p>
                  ) : (
                    notifications.slice(0, 8).map((notification) => (
                      <DropdownMenuItem
                        key={notification.id}
                        className="flex cursor-pointer flex-col items-start gap-0.5 px-3 py-2"
                        onClick={() => openLinkedNotification(notification)}
                      >
                        <span className="flex w-full items-center gap-1.5">
                          {notification.type === 'ALERT' ? (
                            <AlertTriangle className="text-warning size-3.5 shrink-0" aria-hidden />
                          ) : null}
                          <span className={cn('min-w-0 flex-1 truncate text-xs', !notification.isRead && 'font-semibold')}>
                            {notification.title}
                          </span>
                          {notification.isRead ? (
                            <Check className="text-muted-foreground/60 size-3 shrink-0" aria-hidden />
                          ) : (
                            <span className="bg-info size-1.5 shrink-0 rounded-full" aria-hidden />
                          )}
                        </span>
                        {notification.body ? (
                          <span className="text-muted-foreground line-clamp-2 text-[11px]">{notification.body}</span>
                        ) : null}
                        <span className="text-muted-foreground/70 text-[10px]">{timeAgo(notification.createdAt)}</span>
                      </DropdownMenuItem>
                    ))
                  )}
                </div>
                <DropdownMenuSeparator className="my-0" />
                <DropdownMenuItem
                  className="cursor-pointer justify-center py-2 text-xs"
                  onClick={() => navigate('notifications')}
                >
                  {t('shell.notifications.viewAll')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="flex items-center gap-2 px-1.5" aria-label={t('shell.account')}>
                  <span className="bg-primary/12 text-primary flex size-7 items-center justify-center rounded-full text-[11px] font-semibold">
                    {initials}
                  </span>
                  <span className="hidden max-w-32 truncate text-sm md:inline">{user.name}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuLabel className="font-normal">
                  <p className="text-sm font-medium">{user.name}</p>
                  <p className="text-muted-foreground text-xs">{user.email}</p>
                  <p className="text-muted-foreground mt-1 text-xs">
                    {ROLE_LABELS[user.role]}
                    {user.departmentName ? ` — ${user.departmentName}` : ''}
                  </p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />

                <DropdownMenuLabel className="text-muted-foreground text-[10px] font-semibold tracking-[0.08em] uppercase">
                  {t('common.language')}
                </DropdownMenuLabel>
                <div className="flex gap-1 px-2 pb-1.5">
                  {(['fr', 'en'] as const).map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => setLocale(code)}
                      aria-pressed={locale === code}
                      className={cn(
                        'flex-1 rounded-md border px-2 py-1 text-xs font-medium transition-colors',
                        locale === code
                          ? 'border-primary/40 bg-primary/10 text-primary'
                          : 'text-muted-foreground hover:bg-accent border-transparent',
                      )}
                    >
                      {code === 'fr' ? 'Français' : 'English'}
                    </button>
                  ))}
                </div>

                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="cursor-pointer"
                  onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                >
                  {theme === 'dark' ? <Sun className="mr-2 size-4" /> : <Moon className="mr-2 size-4" />}
                  {theme === 'dark' ? t('common.theme.light') : t('common.theme.dark')}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive cursor-pointer"
                  onClick={() => void logout()}
                >
                  <LogOut className="mr-2 size-4" />
                  {t('common.signOut')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </header>

          <main className="flex-1 px-3 py-5 sm:px-5 lg:px-7" aria-live="polite">
            {/* Keyed on the view so each screen mounts with its own entrance
                instead of swapping in with a hard cut. */}
            <div key={view} className="fc-view mx-auto w-full max-w-7xl">
              {children}
            </div>
          </main>

          <footer className="mt-auto border-t">
            <div className="text-muted-foreground mx-auto flex w-full max-w-7xl flex-col gap-1 px-3 py-3 text-[11px] sm:flex-row sm:items-center sm:justify-between sm:px-5 lg:px-7">
              <p>{t('shell.footer.left')}</p>
              <p>{t('shell.footer.right')}</p>
            </div>
          </footer>
        </div>
      </div>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} role={user.role} />
    </div>
  )
}

/**
 * Helper used by views to surface API errors consistently.
 *
 * Not a hook, so it reads the locale from the formatting module rather than
 * from context.
 */
export function toastError(error: unknown, fallback?: string) {
  const message =
    error instanceof Error && error.message
      ? error.message
      : (fallback ?? translate(getLocale(), 'common.error.generic'))
  toast.error(message)
}
