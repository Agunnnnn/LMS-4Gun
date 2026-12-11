import { useState } from 'react'
import { applyTheme, getInitialTheme, type Theme } from '../lib/theme'

export default function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(getInitialTheme)
  const dark = theme === 'dark'

  function toggle() {
    const next: Theme = dark ? 'light' : 'dark'
    setTheme(next)
    applyTheme(next)
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label={dark ? 'Ganti ke mode terang' : 'Ganti ke mode gelap'}
      title={dark ? 'Mode terang' : 'Mode gelap'}
      onClick={toggle}
      className={`theme-switch ${dark ? 'is-dark' : ''}`}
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
