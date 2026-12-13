// Shortcut dev/demo: ketik "admin" -> "admin@dev.io".
// Aktif saat `vite dev` atau saat VITE_ENABLE_DEMO_LOGIN=true.
export const isDev =
  import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEMO_LOGIN === 'true'

const DEV_DOMAIN = 'dev.io'

export function normalizeEmail(value: string): string {
  const trimmed = value.trim()
  if (isDev && trimmed !== '' && !trimmed.includes('@')) {
    return `${trimmed}@${DEV_DOMAIN}`
  }
  return trimmed
}
