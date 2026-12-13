import { useState } from 'react'
import { applyTheme, getInitialTheme, type Theme } from '../lib/theme'

export default function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const [theme, setTheme] = useState<Theme>(getInitialTheme)
  const dark = theme === 'dark'

  function toggle() {
    const next: Theme = dark ? 'light' : 'dark'
    setTheme(next)
    applyTheme(next)
  }

  const ariaLabel = dark ? 'Ganti ke mode terang' : 'Ganti ke mode gelap'

  if (compact) {
    return (
      <button
        type="button"
        role="switch"
        aria-checked={dark}
        aria-label={ariaLabel}
        title={dark ? 'Mode terang' : 'Mode gelap'}
        onClick={toggle}
        className={`theme-switch-compact cursor-pointer touch-manipulation ${dark ? 'is-dark' : ''}`}
      >
        <span className="theme-switch-compact__stars" aria-hidden>
          <span>✦</span>
          <span>✧</span>
        </span>
        <span className="theme-switch-compact__icons" aria-hidden>
          <span className="theme-switch-compact__sun">☀️</span>
          <span className="theme-switch-compact__moon">🌙</span>
        </span>
      </button>
    )
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label={ariaLabel}
      title={dark ? 'Mode terang' : 'Mode gelap'}
      onClick={toggle}
      className={`theme-switch cursor-pointer touch-manipulation ${dark ? 'is-dark' : ''}`}
    >
      <span className="theme-switch__stars" aria-hidden>
        <span>✦</span>
        <span>✧</span>
        <span>✦</span>
      </span>
      <span className="theme-switch__cloud" aria-hidden />
      <span className="theme-switch__knob" aria-hidden>
        {dark ? '🌙' : '☀️'}
      </span>
    </button>
  )
}
