import type { ReactNode } from 'react'
import { Link, NavLink } from 'react-router-dom'
import ThemeToggle from './ThemeToggle'
import { useAuth } from '../contexts/AuthContext'
import { roleLabel } from '../lib/types'

export default function Shell({ children }: { children: ReactNode }) {
  const { profile, logout } = useAuth()

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `inline-flex min-h-11 shrink-0 items-center rounded-full border px-3 text-sm font-medium transition-colors ${
      isActive
        ? 'border-primary/30 bg-primary/10 text-primary'
        : 'border-transparent text-muted hover:bg-primary/5 hover:text-primary'
    }`

  return (
    <div className="relative flex min-h-screen flex-col">
      <div aria-hidden className="app-scene">
        <div className="app-glow" />
        <div className="app-blob app-blob--primary" />
        <div className="app-blob app-blob--accent" />
        <div className="app-blob app-blob--coral" />
        <span className="app-spark app-spark--one">✦</span>
        <span className="app-spark app-spark--two">✧</span>
        <span className="app-spark app-spark--three">✦</span>
      </div>
      <header className="sticky top-0 z-20 border-b border-slate-100 bg-surface/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-x-2 gap-y-1 px-4 py-2.5">
          <Link
            to="/"
            className="flex min-h-11 items-center gap-2 rounded-md font-heading text-lg font-extrabold text-primary"
          >
            <span aria-hidden className="text-xl">
              🎒
            </span>
            4Gun NextLearn
          </Link>

          <div className="ml-auto flex items-center gap-2 sm:order-3 sm:ml-0">
            <span className="hidden text-sm text-muted lg:inline">
              {profile?.full_name} · {roleLabel(profile?.role)}
            </span>
            <ThemeToggle />
          </div>

          <nav
            aria-label="Navigasi utama"
            className="order-last flex w-full min-w-0 items-center justify-end gap-1 sm:order-2 sm:ml-auto sm:w-auto sm:justify-start"
          >
            {profile && (
              <span className="mr-2 min-w-0 flex-1 truncate text-sm text-muted lg:hidden">
                {profile.full_name?.split(' ')[0]}
              </span>
            )}
            <NavLink to="/" end className={navClass}>
              Kelas
            </NavLink>
            {profile?.role === 'ADMIN' && (
              <NavLink to="/admin/users" className={navClass}>
                <span className="hidden sm:inline">Kelola&nbsp;</span>Akun
              </NavLink>
            )}
            <button
              type="button"
              onClick={() => void logout()}
              className="btn-secondary min-h-11 shrink-0 !px-3 text-sm"
            >
              Keluar
            </button>
          </nav>
        </div>
      </header>
      <main className="relative z-10 mx-auto w-full max-w-3xl flex-1 px-4 py-6">{children}</main>
    </div>
  )
}
