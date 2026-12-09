import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !anonKey) {
  console.warn(
    'Supabase belum dikonfigurasi: isi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY di .env',
  )
}

// Anon key aman diekspos ke browser. Service role key TIDAK boleh ada di sini.
export const supabase =
  url && anonKey ? createClient(url, anonKey) : null
