import { type ReactNode } from 'react'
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

  const bottomNavItem = ({ isActive }: { isActive: boolean }) =>
    `flex min-h-11 min-w-[4.25rem] flex-col items-center justify-center gap-0.5 rounded-xl px-3 py-1 transition-colors ${
      isActive
        ? 'bg-primary/10 text-primary'
        : 'text-muted hover:bg-primary/5 hover:text-primary'
    }`

  const isAdmin = profile?.role === 'ADMIN'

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
        <div className="mx-auto flex max-w-3xl items-center gap-2 px-4 py-2.5">
          <Link
            to="/"
            className="flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-md font-heading text-base font-extrabold text-primary sm:text-lg"
          >
            <img
              src="/4G.jpeg"
              alt=""
              aria-hidden
              className="h-8 w-8 shrink-0 rounded-lg object-cover shadow-sm"
            />
            <span className="sm:hidden">NextLearn</span>
            <span className="hidden sm:inline">4Gun NextLearn</span>
          </Link>

          <div className="ml-auto flex min-w-0 items-center gap-2">
            {profile && (
              <span className="min-w-0 truncate text-sm text-muted sm:hidden">
                {profile.full_name?.split(' ')[0]}
              </span>
            )}
            <span className="hidden text-sm text-muted lg:inline">
              {profile?.full_name} · {roleLabel(profile?.role)}
            </span>
          </div>

          <nav aria-label="Navigasi utama" className="hidden items-center gap-1 sm:flex">
            <NavLink to="/" end className={navClass}>
              Kelas
            </NavLink>
            {isAdmin && (
              <NavLink to="/admin/users" className={navClass}>
                Akun
              </NavLink>
            )}
            <ThemeToggle />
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

      <div className="relative z-10 mx-auto w-full max-w-3xl flex-1 px-4 pb-24 pt-6 sm:pb-10">
        <main className="min-w-0">{children}</main>
      </div>

      <nav
        aria-label="Navigasi utama mobile"
        className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden"
      >
        <div className="mx-auto flex max-w-md items-center justify-around px-2 py-1.5">
          <NavLink to="/" end className={bottomNavItem}>
            <span aria-hidden className="text-lg leading-none">
              🏠
            </span>
            <span className="text-[11px] font-medium">Kelas</span>
          </NavLink>
          {isAdmin && (
            <NavLink to="/admin/users" className={bottomNavItem}>
              <span aria-hidden className="text-lg leading-none">
                👥
              </span>
              <span className="text-[11px] font-medium">Akun</span>
            </NavLink>
          )}
          <div className="-mt-7 flex items-center justify-center rounded-full bg-surface p-1 shadow-lg ring-1 ring-slate-200 dark:ring-slate-700">
            <ThemeToggle compact />
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            className={bottomNavItem({ isActive: false })}
          >
            <span aria-hidden className="text-lg leading-none">
              ↩
            </span>
            <span className="text-[11px] font-medium">Keluar</span>
          </button>
        </div>
      </nav>
    </div>
  )
}
