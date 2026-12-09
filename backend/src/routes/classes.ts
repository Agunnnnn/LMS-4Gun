import { Router } from 'express'
import { supabaseAdmin } from '../lib/supabase.js'
import { requireAuth } from '../middleware/auth.js'
import {
  CLASS_FIELDS,
  ensureAccess,
  ensureAdmin,
  ensureManage,
  getClass,
  resolveTeacher,
} from '../lib/classAccess.js'
import {
  asyncHandler,
  HttpError,
  optionalString,
  parseClassGroup,
  requiredString,
} from '../utils/http.js'
import type { ClassRow } from '../types.js'

const router = Router()
router.use(requireAuth)

// Daftar kelas sesuai peran.
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const profile = req.profile!

    if (profile.role === 'STUDENT') {
      if (!profile.class_group) return res.json({ classes: [] })

      const { data, error } = await supabaseAdmin
        .from('classes')
        .select(CLASS_FIELDS)
        .eq('target_class_group', profile.class_group)
        .eq('is_archived', false)
        .order('created_at', { ascending: false })

      if (error) throw new HttpError(500, 'Gagal mengambil daftar kelas')
      return res.json({ classes: (data ?? []) as ClassRow[] })
    }

    let query = supabaseAdmin
      .from('classes')
      .select(CLASS_FIELDS)
      .order('created_at', { ascending: false })

    if (profile.role === 'TEACHER') query = query.eq('teacher_id', profile.id)

    const { data, error } = await query
    if (error) throw new HttpError(500, 'Gagal mengambil daftar kelas')
    return res.json({ classes: (data ?? []) as ClassRow[] })
  }),
)

// Hanya admin yang membuat kelas, menetapkan rombel sasaran & pengajar pengampu.
router.post(
  '/',
  asyncHandler(async (req, res) => {
    const profile = req.profile!
    ensureAdmin(profile)

    const name = requiredString(req.body?.name, 'Nama kelas')
    const description = optionalString(req.body?.description)
    const periodStart = optionalString(req.body?.period_start)
    const periodEnd = optionalString(req.body?.period_end)
    const targetClassGroup = parseClassGroup(req.body?.target_class_group)
    const teacherId = await resolveTeacher(requiredString(req.body?.teacher_id, 'Pengajar'))

    const { data, error } = await supabaseAdmin
      .from('classes')
      .insert({
        name,
        description,
        period_start: periodStart,
        period_end: periodEnd,
        teacher_id: teacherId,
        target_class_group: targetClassGroup,
      })
      .select(CLASS_FIELDS)
      .single()

    if (error) throw new HttpError(400, 'Gagal membuat kelas')
    return res.status(201).json({ class: data as ClassRow })
  }),
)

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const cls = await getClass(req.params.id)
    ensureAccess(cls, req.profile!)
    return res.json({ class: cls })
  }),
)

router.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const cls = await getClass(req.params.id)
    ensureAdmin(req.profile!)

    const patch: Record<string, unknown> = {}
    if (req.body?.name !== undefined) patch.name = requiredString(req.body.name, 'Nama kelas')
    if (req.body?.description !== undefined) patch.description = optionalString(req.body.description)
    if (req.body?.period_start !== undefined) patch.period_start = optionalString(req.body.period_start)
    if (req.body?.period_end !== undefined) patch.period_end = optionalString(req.body.period_end)
    if (req.body?.target_class_group !== undefined) {
      patch.target_class_group = parseClassGroup(req.body.target_class_group)
    }
    if (req.body?.teacher_id !== undefined) {
      patch.teacher_id = await resolveTeacher(requiredString(req.body.teacher_id, 'Pengajar'))
    }
    if (req.body?.is_archived !== undefined) {
      if (typeof req.body.is_archived !== 'boolean') {
        throw new HttpError(400, 'Field is_archived wajib berupa boolean')
      }
      patch.is_archived = req.body.is_archived
    }

    if (Object.keys(patch).length === 0) throw new HttpError(400, 'Tidak ada perubahan')

    const { data, error } = await supabaseAdmin
      .from('classes')
      .update(patch)
      .eq('id', cls.id)
      .select(CLASS_FIELDS)
      .single()

    if (error) throw new HttpError(400, 'Gagal memperbarui kelas')
    return res.json({ class: data as ClassRow })
  }),
)

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const cls = await getClass(req.params.id)
    ensureAdmin(req.profile!)

    const { error } = await supabaseAdmin.from('classes').delete().eq('id', cls.id)
    if (error) throw new HttpError(400, 'Gagal menghapus kelas')
    return res.status(204).send()
  }),
)

// Anggota kelas = siswa dengan rombel yang cocok (tidak ada daftar manual).
router.get(
  '/:id/members',
  asyncHandler(async (req, res) => {
    const cls = await getClass(req.params.id)
    ensureManage(cls, req.profile!)

    const { data, error } = await supabaseAdmin
      .from('profiles')
      .select('id, full_name, email, is_active')
      .eq('role', 'STUDENT')
      .eq('class_group', cls.target_class_group)
      .order('full_name', { ascending: true })

    if (error) throw new HttpError(500, 'Gagal mengambil anggota kelas')

    const members = (data ?? []).map((p) => ({
      user_id: p.id as string,
      full_name: (p.full_name as string) ?? '',
      email: (p.email as string) ?? '',
      is_active: (p.is_active as boolean) ?? true,
    }))

    return res.json({ members })
  }),
)

export default router
