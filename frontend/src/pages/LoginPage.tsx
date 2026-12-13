import { useEffect, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import ThemeToggle from '../components/ThemeToggle'
import { supabase } from '../lib/supabase'
import { isDev, normalizeEmail } from '../lib/devEmail'
import { CLASS_GROUPS, classGroupLabel, type ClassGroup, type Role } from '../lib/types'

const inputClass = 'input'

interface DevAccount {
  full_name: string
  email: string
  role: Role
  class_group: ClassGroup | null
}

function accountGroup(account: DevAccount): string {
  if (account.role === 'ADMIN') return 'Admin'
  if (account.role === 'TEACHER') return 'Guru'
  return classGroupLabel(account.class_group)
}

function accountOptionLabel(account: DevAccount): string {
  if (account.role === 'ADMIN') return `${account.full_name} (Admin)`
  if (account.role === 'TEACHER') return `${account.full_name} (Guru)`
  return `${account.full_name} (Siswa ${classGroupLabel(account.class_group)})`
}

export default function LoginPage() {
  const { profile, loading, login, loginAs } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [capsLock, setCapsLock] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [quickAccounts, setQuickAccounts] = useState<DevAccount[]>([])
  const [quickTarget, setQuickTarget] = useState<DevAccount | null>(null)

  useEffect(() => {
    if (!isDev) return
    let active = true

    // Retry singkat: kalau backend sedang restart, daftar tetap muncul tanpa reload.
    async function load(attempt = 0) {
      try {
        const res = await fetch(`${import.meta.env.VITE_API_URL ?? ''}/dev/accounts`)
        if (!res.ok) throw new Error('gagal')
        const body = (await res.json()) as { accounts?: DevAccount[] }
        if (active) setQuickAccounts(body.accounts ?? [])
      } catch {
        if (active && attempt < 2) {
          setTimeout(() => void load(attempt + 1), 1000)
        }
      }
    }

    void load()
    return () => {
      active = false
    }
  }, [])

  async function onQuickLogin(account: DevAccount) {
    setError('')
    setNotice('')
    setQuickTarget(account)
    try {
      await loginAs(account.email, account)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk')
    } finally {
      setQuickTarget(null)
    }
  }

  if (!loading && profile) return <Navigate to="/" replace />

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setNotice('')
    setSubmitting(true)
    try {
      await login(normalizeEmail(email), password)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal login')
      requestAnimationFrame(() => document.getElementById('email')?.focus())
    } finally {
      setSubmitting(false)
    }
  }

  async function onForgotPassword() {
    setError('')
    setNotice('')
    if (!email) {
      setError('Isi email terlebih dahulu untuk reset password.')
      return
    }
    if (!supabase) {
      setError('Supabase belum dikonfigurasi.')
      return
    }
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email)
    if (resetError) setError('Gagal mengirim email reset password.')
    else setNotice('Email reset password telah dikirim. Cek kotak masuk.')
  }

  function onPasswordKey(event: KeyboardEvent<HTMLInputElement>) {
    setCapsLock(event.getModifierState('CapsLock'))
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-bg p-6 pt-20 sm:pt-6">
      <div className="fixed right-4 top-[max(1rem,env(safe-area-inset-top))] z-20 sm:absolute sm:top-4">
        <ThemeToggle />
      </div>

      <div className="login-scene" aria-hidden>
        <div className="login-blob login-blob--blue" />
        <div className="login-blob login-blob--yellow" />
        <div className="login-blob login-blob--coral" />
        <div className="login-sun" />
        <span className="login-flyer login-flyer--plane">✈️</span>
        <span className="login-flyer login-flyer--rocket">🚀</span>

        <div className="login-cloud login-cloud--one" />
        <div className="login-cloud login-cloud--two" />
        <div className="login-cloud login-cloud--three" />

        <div className="login-stars">
          <span>✦</span>
          <span>✧</span>
          <span>✦</span>
          <span>✧</span>
          <span>✦</span>
        </div>

        <span className="login-float login-float--1">📚</span>
        <span className="login-float login-float--2">✏️</span>
        <span className="login-float login-float--3">🎒</span>
        <span className="login-float login-float--4">⭐</span>
      </div>

      <div className="relative z-10 w-full max-w-md space-y-6">
        <div className="text-center">
          <img
            src="/4G.jpeg"
            alt=""
            aria-hidden
            className="mx-auto h-16 w-16 rounded-2xl object-cover shadow-soft"
          />
          <h1 className="mt-2 text-3xl font-extrabold text-primary">4Gun NextLearn</h1>
          <p className="mt-1 text-muted">Masuk untuk melihat kelasmu.</p>
          <ul className="mt-3 flex flex-wrap justify-center gap-2 text-sm text-muted">
            <li className="badge bg-surface/80 shadow-soft">📚 Materi</li>
            <li className="badge bg-surface/80 shadow-soft">📝 Tugas</li>
            <li className="badge bg-surface/80 shadow-soft">🎯 Kuis</li>
          </ul>
        </div>

        <form onSubmit={onSubmit} className="card space-y-4">
          <div>
            <label htmlFor="email" className="label">
              Email
            </label>
            <input
              id="email"
              type={isDev ? 'text' : 'email'}
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                if (error) setError('')
              }}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'login-error' : undefined}
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="password" className="label">
              Password
            </label>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value)
                  if (error) setError('')
                }}
                onKeyDown={onPasswordKey}
                onKeyUp={onPasswordKey}
                onBlur={() => setCapsLock(false)}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? 'login-error' : undefined}
                className={`${inputClass} pr-12`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                aria-pressed={showPassword}
                title={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-md text-muted transition-colors hover:text-ink"
              >
                <svg
                  aria-hidden
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  className="h-5 w-5"
                >
                  <path
                    d="M1.5 8s2.5-4.5 6.5-4.5S14.5 8 14.5 8s-2.5 4.5-6.5 4.5S1.5 8 1.5 8Z"
                    strokeLinejoin="round"
                  />
                  <circle cx="8" cy="8" r="2" />
                  {showPassword && <path d="M2.5 2.5l11 11" strokeLinecap="round" />}
                </svg>
              </button>
            </div>
            {capsLock && (
              <p role="status" className="mt-1 text-sm font-medium text-danger">
                Caps Lock aktif
              </p>
            )}
          </div>

          {error && (
            <p id="login-error" role="alert" className="text-base font-medium text-danger">
              ⚠️ {error}
            </p>
          )}
          {notice && (
            <p role="status" className="text-base font-medium text-success">
              ✓ {notice}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="min-h-11 w-full rounded-md border-2 border-ink bg-accent px-4 py-3 font-heading font-bold text-ink shadow-brutal transition-transform active:translate-x-px active:translate-y-px disabled:opacity-60"
          >
            {submitting ? 'Memproses…' : 'Masuk'}
          </button>

          <button
            type="button"
            onClick={() => void onForgotPassword()}
            className="inline-flex min-h-11 w-full items-center justify-center text-base font-medium text-primary hover:underline"
          >
            Lupa password?
          </button>
        </form>

        {isDev && quickAccounts.length > 0 && (
          <details className="disclosure">
            <summary className="font-heading text-base font-bold">
              ⚡ Pilih Cepat Akun Demo
              <span aria-hidden className="ml-auto text-muted">
                ▾
              </span>
            </summary>
            <div className="space-y-2">
              <p className="text-base text-muted">Simulasi pengujian — pilih akun untuk langsung masuk.</p>
              <label htmlFor="quick-account" className="sr-only">
                Akun demo
              </label>
              <select
                id="quick-account"
                className="input"
                value=""
                disabled={quickTarget !== null}
                onChange={(event) => {
                  const account = quickAccounts.find((item) => item.email === event.target.value)
                  if (account) void onQuickLogin(account)
                }}
              >
                <option value="">{quickTarget ? 'Masuk…' : 'Pilih akun demo…'}</option>
                {['Admin', 'Guru', ...CLASS_GROUPS.map(classGroupLabel)]
                  .filter((group) => quickAccounts.some((account) => accountGroup(account) === group))
                  .map((group) => (
                    <optgroup key={group} label={group}>
                      {quickAccounts
                        .filter((account) => accountGroup(account) === group)
                        .sort((a, b) => a.full_name.localeCompare(b.full_name))
                        .map((account) => (
                          <option key={account.email} value={account.email}>
                            {accountOptionLabel(account)}
                          </option>
                        ))}
                    </optgroup>
                  ))}
              </select>
            </div>
          </details>
        )}

        <div className="space-y-3 text-center">
          <p className="text-base text-muted">
            Akun dibuat oleh admin atau pengajar. Tidak ada pendaftaran bebas.
          </p>
          <a
            href="https://github.com/Agunnnnn/LMS-4Gun"
            target="_blank"
            rel="noreferrer"
            aria-label="Dibuat oleh 4Gunn — buka repositori GitHub di tab baru"
            className="group inline-flex min-h-11 items-center gap-2 rounded-full border border-slate-300 bg-surface/70 px-4 text-base text-muted shadow-soft transition-all duration-200 hover:-translate-y-0.5 hover:border-primary hover:text-primary hover:shadow-md"
          >
            <svg aria-hidden viewBox="0 0 16 16" className="h-4 w-4 shrink-0 fill-current">
              <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0016 8c0-4.42-3.58-8-8-8z" />
            </svg>
            <span>
              Dibuat oleh{' '}
              <span className="font-heading font-bold text-ink transition-colors group-hover:text-primary">
                4Gunn
              </span>
            </span>
            <span aria-hidden className="text-primary">
              ↗
            </span>
          </a>
        </div>
      </div>

      {quickTarget && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-30 flex items-center justify-center bg-ink/30 p-6 backdrop-blur-sm"
        >
          <div className="w-full max-w-xs rounded-2xl border border-slate-200 bg-surface p-6 text-center shadow-xl">
            <div
              aria-hidden
              className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-primary/25 border-t-primary motion-reduce:animate-none"
            />
            <p className="mt-4 font-heading text-base font-bold text-ink">
              Memasuki akun {quickTarget.full_name}
            </p>
            <p className="mt-1 text-sm font-medium text-primary">
              {quickTarget.role === 'STUDENT'
                ? classGroupLabel(quickTarget.class_group)
                : accountGroup(quickTarget)}
            </p>
            <p className="mt-2 text-xs text-muted">Mohon tunggu sebentar…</p>
          </div>
        </div>
      )}

      <div className="login-beam" aria-hidden>
        <div className="login-glow-pass" />
      </div>
    </main>
  )
}
