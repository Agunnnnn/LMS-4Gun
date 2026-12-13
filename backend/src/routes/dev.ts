import { Router } from 'express'
import { supabaseAdmin } from '../lib/supabase.js'
import { asyncHandler } from '../utils/http.js'

// shortcut: helper login cepat khusus dev atau saat ENABLE_DEMO_LOGIN=true
const enabled =
  process.env.NODE_ENV !== 'production' || process.env.ENABLE_DEMO_LOGIN === 'true'

const router = Router()

router.use((_req, res, next) => {
  if (!enabled) return res.status(404).json({ error: 'Endpoint tidak ditemukan' })
  next()
})

// Daftar akun uji untuk tombol "Masuk cepat". Akun developer (dev@...) disembunyikan.
router.get(
  '/accounts',
  asyncHandler(async (_req, res) => {
    const { data, error } = await supabaseAdmin
      .from('profiles')
      .select('full_name, email, role, class_group')
      .eq('is_active', true)
      .not('email', 'ilike', 'dev@%')
      .order('full_name', { ascending: true })

    if (error) throw new Error(error.message)
    res.json({ accounts: data ?? [] })
  }),
)

// Buat sesi login tanpa password lewat magic link Supabase (hanya dev).
router.post(
  '/login',
  asyncHandler(async (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : ''
    if (!email) return res.status(400).json({ error: 'Email wajib diisi' })

    const { data, error } = await supabaseAdmin.auth.admin.generateLink({ type: 'magiclink', email })
    if (error || !data?.properties?.hashed_token) {
      return res.status(400).json({ error: error?.message ?? 'Gagal membuat sesi login' })
    }

    res.json({ token_hash: data.properties.hashed_token })
  }),
)

export default router
