import { useEffect, useState, type FormEvent } from 'react'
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
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [quickAccounts, setQuickAccounts] = useState<DevAccount[]>([])
  const [quickBusy, setQuickBusy] = useState('')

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
    setQuickBusy(account.email)
    try {
      await loginAs(account.email, account)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk')
    } finally {
      setQuickBusy('')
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

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-bg p-6">
      <div className="absolute right-4 top-4 z-10">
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
          <span aria-hidden className="text-4xl">
            🎒
          </span>
          <h1 className="mt-2 text-3xl font-extrabold text-primary">NextLearn</h1>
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
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={inputClass}
            />
            {isDev && (
              <p className="mt-1 text-sm text-muted">
                Mode dev: cukup ketik nama akun (mis. <code>raisa</code>) → otomatis @dev.io. Atau pilih akun demo di bawah.
              </p>
            )}
          </div>

          <div>
            <label htmlFor="password" className="label">
              Password
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputClass}
            />
          </div>

          {error && <p className="text-sm font-medium text-danger">⚠️ {error}</p>}
          {notice && <p className="text-sm font-medium text-success">✓ {notice}</p>}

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
            className="w-full text-center text-sm font-medium text-primary hover:underline"
          >
            Lupa password?
          </button>
        </form>

        {isDev && quickAccounts.length > 0 && (
          <section className="card space-y-2">
            <h2 className="font-heading text-sm font-bold">Pilih Cepat Akun Demo</h2>
            <p className="text-sm text-muted">Simulasi pengujian — pilih akun untuk langsung masuk.</p>
            <label htmlFor="quick-account" className="sr-only">
              Akun demo
            </label>
            <select
              id="quick-account"
              className="input"
              value=""
              disabled={quickBusy !== ''}
              onChange={(event) => {
                const account = quickAccounts.find((item) => item.email === event.target.value)
                if (account) void onQuickLogin(account)
              }}
            >
              <option value="">{quickBusy ? 'Masuk…' : 'Pilih akun demo…'}</option>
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
          </section>
        )}

        <p className="text-center text-sm text-muted">
          Akun dibuat oleh admin atau pengajar. Tidak ada pendaftaran bebas.
        </p>
      </div>

      <div className="login-beam" aria-hidden>
        <div className="login-glow-pass" />
      </div>
    </main>
  )
}
