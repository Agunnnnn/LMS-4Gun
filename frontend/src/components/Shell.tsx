import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { roleLabel } from '../lib/types'

export default function Shell({ children }: { children: ReactNode }) {
  const { profile, logout } = useAuth()

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-10 bg-surface shadow-soft">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-2 px-4 py-3">
          <Link to="/" className="font-heading text-lg font-extrabold text-primary">
            NextLearn
          </Link>
          <div className="flex flex-wrap items-center gap-3 text-sm">
            {profile?.role === 'ADMIN' && (
              <Link to="/admin/users" className="font-medium text-primary">
                Kelola Akun
              </Link>
            )}
            <span className="text-muted">
              {profile?.full_name} · {roleLabel(profile?.role)}
            </span>
            <button
              type="button"
              onClick={() => void logout()}
              className="rounded-md border border-slate-300 px-3 py-1.5 font-medium"
            >
              Keluar
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-6">{children}</main>
    </div>
  )
}
