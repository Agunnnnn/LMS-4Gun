import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'
import { isDev, normalizeEmail } from '../lib/devEmail'

const inputClass = 'input'

export default function LoginPage() {
  const { profile, loading, login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [submitting, setSubmitting] = useState(false)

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
      <div aria-hidden className="pointer-events-none absolute -left-24 -top-24 h-64 w-64 rounded-full bg-primary/10" />
      <div aria-hidden className="pointer-events-none absolute -bottom-24 -right-16 h-72 w-72 rounded-full bg-accent/20" />

      <div className="relative w-full max-w-md space-y-6">
        <div className="text-center">
          <span aria-hidden className="text-4xl">
            🎒
          </span>
          <h1 className="mt-2 text-3xl font-extrabold text-primary">NextLearn</h1>
          <p className="mt-1 text-muted">Masuk untuk melihat kelasmu.</p>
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
              <p className="mt-1 text-xs text-muted">
                Mode dev: cukup ketik nama (mis. <code>admin</code>) → otomatis @dev.io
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

        <p className="text-center text-sm text-muted">
          Akun dibuat oleh admin atau pengajar. Tidak ada pendaftaran bebas.
        </p>
      </div>
    </main>
  )
}
