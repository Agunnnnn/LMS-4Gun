import { Router } from 'express'
import { supabaseAdmin } from '../lib/supabase.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import {
  asyncHandler,
  HttpError,
  optionalClassGroup,
  optionalString,
  parseClassGroup,
  parseRole,
  requiredString,
} from '../utils/http.js'
import type { Profile } from '../types.js'

const router = Router()
router.use(requireAuth, requireRole('ADMIN'))

const PROFILE_FIELDS = 'id, full_name, email, role, class_group, is_active'

router.get(
  '/users',
  asyncHandler(async (req, res) => {
    let query = supabaseAdmin
      .from('profiles')
      .select(PROFILE_FIELDS)
      .order('full_name', { ascending: true })

    const role = req.query.role
    if (role === 'ADMIN' || role === 'TEACHER' || role === 'STUDENT') {
      query = query.eq('role', role)
    }

    const { data, error } = await query
    if (error) throw new HttpError(500, 'Gagal mengambil daftar pengguna')
    return res.json({ users: (data ?? []) as Profile[] })
  }),
)

router.post(
  '/users',
  asyncHandler(async (req, res) => {
    const email = requiredString(req.body?.email, 'Email').toLowerCase()
    const password = requiredString(req.body?.password, 'Password')
    const fullName = requiredString(req.body?.full_name, 'Nama')
    const role = parseRole(req.body?.role)
    const classGroup = role === 'STUDENT' ? optionalClassGroup(req.body?.class_group) : null

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new HttpError(400, 'Format email tidak valid')
    }
    if (password.length < 6) {
      throw new HttpError(400, 'Password minimal 6 karakter')
    }

    const { data: created, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    })

    if (createError || !created.user) {
      throw new HttpError(400, createError?.message ?? 'Gagal membuat akun')
    }

    const { data: profile, error: updateError } = await supabaseAdmin
      .from('profiles')
      .update({ full_name: fullName, role, class_group: classGroup })
      .eq('id', created.user.id)
      .select(PROFILE_FIELDS)
      .single()

    if (updateError) {
      // Rollback agar tidak ada akun auth tanpa profil yang benar.
      await supabaseAdmin.auth.admin.deleteUser(created.user.id)
      throw new HttpError(500, 'Gagal menyimpan profil akun')
    }

    return res.status(201).json({ user: profile as Profile })
  }),
)

router.patch(
  '/users/:id',
  asyncHandler(async (req, res) => {
    const targetId = req.params.id
    const actor = req.profile!

    const { data: target, error: targetError } = await supabaseAdmin
      .from('profiles')
      .select('role, class_group')
      .eq('id', targetId)
      .maybeSingle()

    if (targetError || !target) throw new HttpError(404, 'Akun tidak ditemukan')

    const patch: Record<string, unknown> = {}
    if (req.body?.full_name !== undefined) {
      patch.full_name = requiredString(req.body.full_name, 'Nama')
    }
    if (req.body?.role !== undefined) patch.role = parseRole(req.body.role)

    // Rombel hanya relevan untuk peserta; role lain selalu null.
    const nextRole = (patch.role as Profile['role'] | undefined) ?? target.role
    if (req.body?.class_group !== undefined) {
      patch.class_group =
        nextRole === 'STUDENT' ? optionalClassGroup(req.body.class_group) : null
    } else if (patch.role !== undefined && nextRole !== 'STUDENT') {
      patch.class_group = null
    }

    const wantsDeactivate =
      req.body?.is_active !== undefined && req.body.is_active === false
    const wantsActivate =
      req.body?.is_active !== undefined && req.body.is_active === true

    if (targetId === actor.id && patch.role !== undefined) {
      throw new HttpError(400, 'Tidak dapat mengubah role akun sendiri')
    }
    if (targetId === actor.id && wantsDeactivate) {
      throw new HttpError(400, 'Tidak dapat menonaktifkan akun sendiri')
    }

    if (wantsDeactivate || wantsActivate) {
      const { error: banError } = await supabaseAdmin.auth.admin.updateUserById(targetId, {
        ban_duration: wantsDeactivate ? '876000h' : 'none',
      })
      if (banError) throw new HttpError(400, 'Gagal mengubah status akses akun')
      patch.is_active = wantsActivate
    }

    if (Object.keys(patch).length === 0) {
      const { data, error } = await supabaseAdmin
        .from('profiles')
        .select(PROFILE_FIELDS)
        .eq('id', targetId)
        .single()
      if (error || !data) throw new HttpError(404, 'Akun tidak ditemukan')
      return res.json({ user: data as Profile })
    }

    const { data, error } = await supabaseAdmin
      .from('profiles')
      .update(patch)
      .eq('id', targetId)
      .select(PROFILE_FIELDS)
      .single()

    if (error || !data) throw new HttpError(400, 'Gagal memperbarui akun')
    return res.json({ user: data as Profile })
  }),
)

export default router
