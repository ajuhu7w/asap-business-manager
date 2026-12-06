import { useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { Loader2 } from 'lucide-react'
import { DEMO, supabase } from './lib/supabase'
import type { Repo } from './data/repo'
import { createDemoRepo } from './data/demoRepo'
import { createSupabaseRepo } from './data/supabaseRepo'
import { SessionProvider, useToast, type SessionInfo } from './store'
import { Button } from './components/ui/Button'
import { Field, Input } from './components/ui/Field'

interface Business { id: string; name: string }

function Centered({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-baseline justify-center gap-2">
          <span className="text-[26px] font-bold italic tracking-tight text-brand">ASAP</span>
          <span className="text-sm font-medium text-ink-muted">Business Manager</span>
        </div>
        {children}
      </div>
    </div>
  )
}

function Loading({ text = 'Loading…' }: { text?: string }) {
  return <Centered><p className="flex items-center justify-center gap-2 text-sm text-ink-muted"><Loader2 size={16} className="animate-spin" /> {text}</p></Centered>
}

function LoginPage({ recovery }: { recovery: boolean }) {
  const [mode, setMode] = useState<'signin' | 'forgot' | 'reset'>(recovery ? 'reset' : 'signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true); setMessage(null)
    try {
      if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (error) throw error
      } else if (mode === 'forgot') {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin + window.location.pathname })
        if (error) throw error
        setMessage({ text: 'Check your email for a link to set a new password.' })
      } else {
        if (password.length < 6) throw new Error('Use at least 6 characters.')
        const { error } = await supabase.auth.updateUser({ password })
        if (error) throw error
        window.location.hash = 'dashboard'
        window.location.reload()
      }
    } catch (err) {
      const m = err instanceof Error ? err.message : String(err)
      setMessage({ text: /invalid login/i.test(m) ? 'Wrong email or password.' : /fetch/i.test(m) ? 'No connection. Check your internet.' : m, error: true })
    } finally { setBusy(false) }
  }

  return (
    <Centered>
      <form onSubmit={submit} className="flex flex-col gap-4 rounded-lg border border-line bg-white p-6">
        <div>
          <h1 className="text-lg font-semibold">{mode === 'signin' ? 'Sign in' : mode === 'forgot' ? 'Reset your password' : 'Choose a new password'}</h1>
          <p className="mt-1 text-sm text-ink-muted">{mode === 'signin' ? 'Use the same account as ASAP Invoicing.' : mode === 'forgot' ? 'We will email you a link.' : 'Then you are signed in.'}</p>
        </div>
        {message && <p className={`rounded-lg px-3 py-2 text-sm ${message.error ? 'bg-brand-soft text-brand' : 'bg-emerald-50 text-emerald-700'}`}>{message.text}</p>}
        {mode !== 'reset' && (
          <Field label="Email" htmlFor="login-email">
            <Input id="login-email" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required />
          </Field>
        )}
        {mode !== 'forgot' && (
          <Field label={mode === 'reset' ? 'New password' : 'Password'} htmlFor="login-password">
            <Input id="login-password" type="password" autoComplete={mode === 'reset' ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)} required />
          </Field>
        )}
        <Button type="submit" variant="primary" disabled={busy}>
          {busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : mode === 'forgot' ? 'Send reset link' : 'Save password'}
        </Button>
        {mode === 'signin' && <button type="button" onClick={() => { setMode('forgot'); setMessage(null) }} className="text-sm text-ink-muted underline">Forgot password?</button>}
        {mode === 'forgot' && <button type="button" onClick={() => { setMode('signin'); setMessage(null) }} className="text-sm text-ink-muted underline">Back to sign in</button>}
      </form>
    </Centered>
  )
}

function CreateBusiness({ onCreated, onSignOut }: { onCreated: () => void; onSignOut: () => void }) {
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) { setError('Enter your business name.'); return }
    setBusy(true)
    const { error: err } = await supabase.rpc('create_organization', { p: { name: name.trim() } })
    setBusy(false)
    if (err) setError(err.message); else onCreated()
  }
  return (
    <Centered>
      <form onSubmit={submit} className="flex flex-col gap-4 rounded-lg border border-line bg-white p-6">
        <div>
          <h1 className="text-lg font-semibold">Set up your business</h1>
          <p className="mt-1 text-sm text-ink-muted">This account has no business yet.</p>
        </div>
        <Field label="Business name" htmlFor="biz-name" error={error}>
          <Input id="biz-name" value={name} onChange={e => { setName(e.target.value); setError('') }} invalid={!!error} />
        </Field>
        <Button type="submit" variant="primary" disabled={busy}>{busy ? 'Please wait…' : 'Create business'}</Button>
        <button type="button" onClick={onSignOut} className="text-sm text-ink-muted underline">Sign out</button>
      </form>
    </Centered>
  )
}

type Ready = { repo: Repo; session: SessionInfo }

export function AuthGate({ children }: { children: (ready: Ready) => ReactNode }) {
  const notify = useToast()
  const demo = useMemo<Ready | null>(() => DEMO ? {
    repo: createDemoRepo(),
    session: { mode: 'demo', email: 'owner@business.sr', businessName: 'Demo business (sample data)', signOut: () => notify('This is the demo with sample data. Sign-in works in the live version.') },
  } : null, [notify])

  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [recovery, setRecovery] = useState(() => /type=recovery/.test(window.location.hash))
  const [businesses, setBusinesses] = useState<Business[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [nonce, setNonce] = useState(0)

  useEffect(() => {
    if (DEMO) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
      setSession(s)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user.id
  useEffect(() => {
    if (DEMO || !userId) { setBusinesses(null); return }
    let cancelled = false
    supabase.from('org_members').select('organizations(id,name)').eq('user_id', userId).then(({ data, error: err }) => {
      if (cancelled) return
      if (err) { setError(err.message); return }
      const list = (data ?? []).map(r => r.organizations as unknown as Business | null).filter((b): b is Business => !!b)
      setBusinesses(list); setError(null)
    })
    return () => { cancelled = true }
  }, [userId, nonce])

  const business = useMemo(() => {
    if (!businesses?.length) return null
    let saved: string | null = null
    try { saved = localStorage.getItem('asap-org') } catch { /* ignore */ }
    return businesses.find(b => b.id === saved) ?? businesses[0]
  }, [businesses])

  const repo = useMemo(() => (business ? createSupabaseRepo(business.id) : null), [business])
  const signOut = () => { supabase.auth.signOut() }

  if (demo) return <SessionProvider value={demo.session}>{children(demo)}</SessionProvider>
  if (session === undefined) return <Loading />
  if (!session || recovery) return <LoginPage recovery={recovery && !!session} />
  if (error) return <Centered><div className="rounded-lg border border-line bg-white p-6 text-sm"><p className="text-brand">{error}</p><Button className="mt-4" onClick={() => setNonce(n => n + 1)}>Try again</Button></div></Centered>
  if (!businesses) return <Loading text="Loading your business…" />
  if (!business || !repo) return <CreateBusiness onCreated={() => setNonce(n => n + 1)} onSignOut={signOut} />

  return (
    <SessionProvider value={{ mode: 'live', email: session.user.email ?? '', businessName: business.name, signOut }}>
      {children({ repo, session: { mode: 'live', email: session.user.email ?? '', businessName: business.name, signOut } })}
    </SessionProvider>
  )
}
