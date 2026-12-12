import type { ReactNode } from 'react'
import { Link, NavLink } from 'react-router-dom'
import ThemeToggle from './ThemeToggle'
import { useAuth } from '../contexts/AuthContext'
import { roleLabel } from '../lib/types'

export default function Shell({ children }: { children: ReactNode }) {
  const { profile, logout } = useAuth()

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
      isActive ? 'bg-primary/10 text-primary' : 'text-muted hover:text-primary'
    }`

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-10 border-b border-slate-100 bg-surface/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-2 px-4 py-3">
          <Link to="/" className="flex items-center gap-2 font-heading text-lg font-extrabold text-primary">
            <span aria-hidden className="text-xl">
              🎒
            </span>
            4Gun NextLearn
          </Link>

          <nav className="order-3 flex w-full items-center gap-1 sm:order-none sm:w-auto">
            <NavLink to="/" end className={navClass}>
              Kelas
            </NavLink>
            {profile?.role === 'ADMIN' && (
              <NavLink to="/admin/users" className={navClass}>
                Kelola Akun
              </NavLink>
            )}
          </nav>

          <div className="flex items-center gap-2 text-sm">
            <ThemeToggle />
            <span className="hidden text-muted sm:inline">
              {profile?.full_name} · {roleLabel(profile?.role)}
            </span>
            <button type="button" onClick={() => void logout()} className="btn-secondary !min-h-9 !px-3 !py-1.5 text-sm">
              Keluar
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-6">{children}</main>
    </div>
  )
}
