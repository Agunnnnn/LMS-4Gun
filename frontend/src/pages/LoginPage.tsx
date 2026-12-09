import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { supabase } from '../lib/supabase'
import { isDev, normalizeEmail } from '../lib/devEmail'

const inputClass =
  'w-full rounded-md border border-slate-300 bg-surface px-3 py-2 text-base outline-none focus:border-primary'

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
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 p-6">
      <div className="text-center">
        <h1 className="text-3xl font-extrabold text-primary">NextLearn</h1>
        <p className="mt-1 text-muted">Masuk untuk melihat kelasmu.</p>
      </div>

      <form onSubmit={onSubmit} className="space-y-4 rounded-lg bg-surface p-5 shadow-soft">
        <div>
          <label htmlFor="email" className="mb-1 block text-sm font-medium">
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
          <label htmlFor="password" className="mb-1 block text-sm font-medium">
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

        {error && <p className="text-sm font-medium text-danger">{error}</p>}
        {notice && <p className="text-sm font-medium text-success">{notice}</p>}

        <button
          type="submit"
          disabled={submitting}
          className="min-h-11 w-full rounded-md bg-primary px-4 py-2 font-semibold text-white shadow-soft disabled:opacity-60"
        >
          {submitting ? 'Memproses…' : 'Masuk'}
        </button>

        <button
          type="button"
          onClick={() => void onForgotPassword()}
          className="w-full text-center text-sm font-medium text-primary"
        >
          Lupa password?
        </button>
      </form>

      <p className="text-center text-sm text-muted">
        Akun dibuat oleh admin atau pengajar. Tidak ada pendaftaran bebas.
      </p>
    </main>
  )
}
