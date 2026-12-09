// Shortcut dev: ketik "admin" -> "admin@dev.io".
// Hanya aktif saat `vite dev`; build produksi tetap memakai email asli.
export const isDev = import.meta.env.DEV

const DEV_DOMAIN = 'dev.io'

export function normalizeEmail(value: string): string {
  const trimmed = value.trim()
  if (isDev && trimmed !== '' && !trimmed.includes('@')) {
    return `${trimmed}@${DEV_DOMAIN}`
  }
  return trimmed
}
