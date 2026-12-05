// ============================================================================
// FlowControl — Sign-in
//
// Split panel: what the application guarantees on the left, the form on the
// right. The demo accounts are presented as roles rather than as a list of
// addresses — picking "Auditeur interne" is a decision someone can make, while
// picking "auditor@flowcontrol.local" is a line to decode first.
// ============================================================================

'use client'

import { useState } from 'react'
import { api, ApiClientError } from '@/lib/client/api'
import { useI18n } from '@/lib/client/language'
import { ROLE_LABELS } from '@/lib/client/format'
import { useFlowControlStore } from '@/lib/client/store'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { AlertTriangle, FileSearch, Loader2, Lock, ShieldCheck, Workflow } from 'lucide-react'
import type { RoleKey, SessionUserDTO } from '@/types/flowcontrol'
import { Reveal } from './motion'
import { cn } from '@/lib/utils'

const DEMO_PASSWORD = 'FlowDemo#2024'

const DEMO_ACCOUNTS: { email: string; role: RoleKey }[] = [
  { email: 'purchasing@flowcontrol.local', role: 'PURCHASING' },
  { email: 'manager.ops@flowcontrol.local', role: 'DEPT_MANAGER' },
  { email: 'controller@flowcontrol.local', role: 'FIN_CONTROLLER' },
  { email: 'accountant@flowcontrol.local', role: 'ACCOUNTANT' },
  { email: 'treasury@flowcontrol.local', role: 'TREASURY' },
  { email: 'director@flowcontrol.local', role: 'GENERAL_DIRECTOR' },
  { email: 'auditor@flowcontrol.local', role: 'INTERNAL_AUDITOR' },
  { email: 'admin@flowcontrol.local', role: 'SUPER_ADMIN' },
]

export function LoginView() {
  const { t, locale, setLocale } = useI18n()
  const setUser = useFlowControlStore((s) => s.setUser)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [locked, setLocked] = useState(false)
  const [loading, setLoading] = useState(false)
  /** Which demo chip is mid-flight, so only that one shows a spinner. */
  const [pendingRole, setPendingRole] = useState<RoleKey | null>(null)

  const doLogin = async (loginEmail: string, loginPassword: string) => {
    setLoading(true)
    setError(null)
    setLocked(false)
    try {
      const data = await api.post<{ user: SessionUserDTO }>('/api/auth/login', {
        email: loginEmail,
        password: loginPassword,
      })
      setUser(data.user)
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message)
        setLocked(err.code === 'ACCOUNT_LOCKED')
      } else {
        setError(t('common.error.network'))
      }
    } finally {
      setLoading(false)
      setPendingRole(null)
    }
  }

  // One click signs in: filling the fields and leaving the reader to find the
  // button adds a step that exists only because the form is there.
  const signInAsDemo = (account: { email: string; role: RoleKey }) => {
    setEmail(account.email)
    setPassword(DEMO_PASSWORD)
    setPendingRole(account.role)
    void doLogin(account.email, DEMO_PASSWORD)
  }

  const features = [
    { icon: ShieldCheck, text: t('login.brand.feature1') },
    { icon: Lock, text: t('login.brand.feature2') },
    { icon: FileSearch, text: t('login.brand.feature3') },
  ]

  return (
    <div className="bg-background flex min-h-screen flex-col">
      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <Reveal>
          <div className="bg-card grid w-full max-w-4xl overflow-hidden rounded-xl border shadow-sm md:grid-cols-[1.05fr_1fr]">
            {/* ------------------------------------------------ brand panel -- */}
            <div className="bg-sidebar text-sidebar-foreground relative hidden flex-col justify-between overflow-hidden p-8 md:flex">
              {/* A single soft light source. Enough to stop the panel reading
                  as a flat block, not enough to compete with the text. */}
              <div
                aria-hidden
                className="pointer-events-none absolute -top-24 -right-20 size-72 rounded-full opacity-[0.16]"
                style={{ background: 'radial-gradient(circle, var(--sidebar-primary), transparent 68%)' }}
              />

              <div className="relative">
                <div className="flex items-center gap-2.5">
                  <div className="bg-sidebar-primary text-sidebar-primary-foreground flex size-10 items-center justify-center rounded-lg">
                    <Workflow className="size-5" />
                  </div>
                  <div>
                    <p className="text-lg leading-tight font-semibold">FlowControl</p>
                    <p className="text-sidebar-foreground/60 text-xs">{t('shell.tagline')}</p>
                  </div>
                </div>

                <p className="text-sidebar-foreground/85 mt-8 text-sm leading-relaxed">{t('login.brand.pitch')}</p>

                <ul className="mt-8 space-y-3.5">
                  {features.map((feature, index) => (
                    <Reveal key={feature.text} as="li" delay={120 + index * 70}>
                      <span className="text-sidebar-foreground/75 flex items-start gap-2.5 text-sm">
                        <feature.icon className="text-sidebar-primary mt-0.5 size-4 shrink-0" aria-hidden />
                        {feature.text}
                      </span>
                    </Reveal>
                  ))}
                </ul>
              </div>

              <p className="text-sidebar-foreground/45 relative mt-10 text-[11px] leading-relaxed">
                {t('login.brand.disclaimer')}
              </p>
            </div>

            {/* ------------------------------------------------- form panel -- */}
            <div className="p-6 sm:p-8">
              <div className="mb-6 flex items-center gap-2.5 md:hidden">
                <div className="bg-primary text-primary-foreground flex size-9 items-center justify-center rounded-lg">
                  <Workflow className="size-5" />
                </div>
                <p className="text-base font-semibold">FlowControl</p>
              </div>

              <div className="flex items-start justify-between gap-3">
                <h1 className="text-lg font-semibold">{t('login.title')}</h1>
                <div
                  className="bg-muted flex items-center rounded-md p-0.5"
                  role="group"
                  aria-label={t('common.language')}
                >
                  {(['fr', 'en'] as const).map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => setLocale(code)}
                      aria-pressed={locale === code}
                      className={cn(
                        'rounded px-2 py-1 text-[11px] font-semibold uppercase transition-colors',
                        locale === code
                          ? 'bg-card text-foreground shadow-sm'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {code}
                    </button>
                  ))}
                </div>
              </div>
              <p className="text-muted-foreground mt-1.5 text-sm">{t('login.subtitle')}</p>

              <form
                className="mt-6 space-y-4"
                onSubmit={(event) => {
                  event.preventDefault()
                  void doLogin(email, password)
                }}
              >
                <div className="space-y-1.5">
                  <Label htmlFor="login-email">{t('login.email')}</Label>
                  <Input
                    id="login-email"
                    type="email"
                    autoComplete="username"
                    placeholder="nom@entreprise.ma"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="login-password">{t('login.password')}</Label>
                  <Input
                    id="login-password"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                  />
                </div>

                {error ? (
                  <div
                    role="alert"
                    className="bg-destructive-surface text-destructive animate-fade-in flex items-start gap-2 rounded-md px-3 py-2 text-xs ring-1 ring-inset ring-current/20"
                  >
                    {locked ? <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden /> : null}
                    <span>{error}</span>
                  </div>
                ) : null}

                <Button type="submit" className="w-full" disabled={loading}>
                  {loading && pendingRole === null ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                  {t('login.submit')}
                </Button>
              </form>

              {/* ----------------------------------------- demo accounts -- */}
              <div className="mt-7 border-t pt-5">
                <p className="text-sm font-medium">{t('login.demo.title')}</p>
                <p className="text-muted-foreground mt-0.5 text-xs">{t('login.demo.description')}</p>

                <div className="mt-3 grid grid-cols-2 gap-1.5">
                  {DEMO_ACCOUNTS.map((account, index) => (
                    <Reveal key={account.email} delay={60 + index * 30}>
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => signInAsDemo(account)}
                        className="hover:border-ring/50 hover:bg-accent flex w-full items-center gap-1.5 rounded-md border px-2.5 py-2 text-left text-xs font-medium transition-colors disabled:opacity-60"
                      >
                        {pendingRole === account.role ? (
                          <Loader2 className="size-3 shrink-0 animate-spin" aria-hidden />
                        ) : null}
                        <span className="truncate">{ROLE_LABELS[account.role]}</span>
                      </button>
                    </Reveal>
                  ))}
                </div>

                <p className="text-muted-foreground mt-3 text-[11px]">
                  {t('login.demo.password')} :{' '}
                  <code className="bg-muted fc-mono rounded px-1.5 py-0.5 text-[10px]">{DEMO_PASSWORD}</code>
                </p>
              </div>
            </div>
          </div>
        </Reveal>
      </main>

      <footer className="mt-auto border-t">
        <div className="text-muted-foreground mx-auto flex w-full max-w-4xl flex-col gap-1 px-4 py-3 text-[11px] sm:flex-row sm:items-center sm:justify-between">
          <p>{t('shell.footer.left')}</p>
          <p>{t('login.footer.note')}</p>
        </div>
      </footer>
    </div>
  )
}
