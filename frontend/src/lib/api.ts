import { supabase } from './supabase'

// Default relatif: Vite mem-proxy /api ke backend, jadi tetap jalan dari laptop lain.
const API_URL = import.meta.env.VITE_API_URL ?? ''

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi. Isi .env terlebih dahulu.')

  const {
    data: { session },
  } = await supabase.auth.getSession()

  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(session ? { Authorization: `Bearer ${session.access_token}` } : {}),
    },
  })

  const body = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error((body as { error?: string }).error ?? 'Permintaan gagal')
  }
  return body as T
}
