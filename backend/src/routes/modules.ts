import { Router } from 'express'
import crypto from 'node:crypto'
import { supabaseAdmin } from '../lib/supabase.js'
import { ensureAccess, ensureManage, getClass } from '../lib/classAccess.js'
import { asyncHandler, HttpError, optionalString, requiredString } from '../utils/http.js'
import type { Profile } from '../types.js'

const router = Router()
const BUCKET = process.env.SUPABASE_STORAGE_BUCKET ?? 'nextlearn-files'
const MAX_FILE_BYTES = 20 * 1024 * 1024
const SIGNED_URL_TTL = 3600

interface ModuleRow {
  id: string
  class_id: string
  title: string
  description: string | null
  position: number
}

interface MaterialRow {
  id: string
  module_id: string
  title: string
  type: 'FILE' | 'LINK'
  file_path: string | null
  external_url: string | null
  position: number
}

async function getModule(id: string): Promise<ModuleRow> {
  const { data, error } = await supabaseAdmin
    .from('modules')
    .select('id, class_id, title, description, position')
    .eq('id', id)
    .maybeSingle()

  if (error) throw new HttpError(500, 'Gagal mengambil modul')
  if (!data) throw new HttpError(404, 'Modul tidak ditemukan')
  return data as ModuleRow
}

async function getMaterial(id: string): Promise<MaterialRow> {
  const { data, error } = await supabaseAdmin
    .from('materials')
    .select('id, module_id, title, type, file_path, external_url, position')
    .eq('id', id)
    .maybeSingle()

  if (error) throw new HttpError(500, 'Gagal mengambil materi')
  if (!data) throw new HttpError(404, 'Materi tidak ditemukan')
  return data as MaterialRow
}

// Kelas dari sebuah materi, sekaligus validasi akses guru/admin.
async function classOfMaterial(id: string): Promise<{ material: MaterialRow; classId: string }> {
  const material = await getMaterial(id)
  const mod = await getModule(material.module_id)
  return { material, classId: mod.class_id }
}

function nextPosition(rows: { position: number }[]): number {
  return rows.reduce((max, row) => Math.max(max, row.position), -1) + 1
}

// ---------------------------- MODUL ----------------------------

router.get(
  '/classes/:classId/modules',
  asyncHandler(async (req, res) => {
    const cls = await getClass(req.params.classId)
    const profile = req.profile!
    ensureAccess(cls, profile)

    const { data: modules, error } = await supabaseAdmin
      .from('modules')
      .select('id, class_id, title, description, position')
      .eq('class_id', cls.id)
      .order('position', { ascending: true })

    if (error) throw new HttpError(500, 'Gagal mengambil modul')

    const moduleRows = (modules ?? []) as ModuleRow[]
    if (moduleRows.length === 0) return res.json({ modules: [] })

    const { data: materials, error: materialError } = await supabaseAdmin
      .from('materials')
      .select('id, module_id, title, type, file_path, external_url, position')
      .in('module_id', moduleRows.map((m) => m.id))
      .order('position', { ascending: true })

    if (materialError) throw new HttpError(500, 'Gagal mengambil materi')
    const materialRows = (materials ?? []) as MaterialRow[]

    let completed = new Set<string>()
    if (profile.role === 'STUDENT' && materialRows.length > 0) {
      const { data: progress } = await supabaseAdmin
        .from('material_progress')
        .select('material_id')
        .eq('student_id', profile.id)
        .in('material_id', materialRows.map((m) => m.id))
      completed = new Set((progress ?? []).map((p) => p.material_id as string))
    }

    const result = moduleRows.map((mod) => ({
      ...mod,
      materials: materialRows
        .filter((m) => m.module_id === mod.id)
        .map((m) => ({
          id: m.id,
          title: m.title,
          type: m.type,
          position: m.position,
          completed: completed.has(m.id),
        })),
    }))

    return res.json({ modules: result })
  }),
)

router.post(
  '/classes/:classId/modules',
  asyncHandler(async (req, res) => {
    const cls = await getClass(req.params.classId)
    ensureManage(cls, req.profile!)

    const title = requiredString(req.body?.title, 'Judul modul')
    const description = optionalString(req.body?.description)

    const { data: existing } = await supabaseAdmin
      .from('modules')
      .select('position')
      .eq('class_id', cls.id)

    const { data, error } = await supabaseAdmin
      .from('modules')
      .insert({
        class_id: cls.id,
        title,
        description,
        position: nextPosition(existing ?? []),
      })
      .select('id, class_id, title, description, position')
      .single()

    if (error) throw new HttpError(400, 'Gagal membuat modul')
    return res.status(201).json({ module: data as ModuleRow })
  }),
)

router.patch(
  '/classes/:classId/modules/order',
  asyncHandler(async (req, res) => {
    const cls = await getClass(req.params.classId)
    ensureManage(cls, req.profile!)

    const ids = req.body?.ids
    if (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string')) {
      throw new HttpError(400, 'ids wajib berupa array id modul')
    }

    const { data: existing, error: listError } = await supabaseAdmin
      .from('modules')
      .select('id')
      .eq('class_id', cls.id)

    if (listError) throw new HttpError(500, 'Gagal mengambil modul')
    const owned = new Set((existing ?? []).map((m) => m.id as string))
    if (ids.length !== owned.size || ids.some((id: string) => !owned.has(id))) {
      throw new HttpError(400, 'Daftar id modul tidak sesuai kelas ini')
    }

    await Promise.all(
      ids.map((id: string, index: number) =>
        supabaseAdmin.from('modules').update({ position: index }).eq('id', id),
      ),
    )

    return res.json({ ok: true })
  }),
)

router.get(
  '/modules/:id',
  asyncHandler(async (req, res) => {
    const mod = await getModule(req.params.id)
    const cls = await getClass(mod.class_id)
    const profile = req.profile!
    ensureAccess(cls, profile)

    const isStudent = profile.role === 'STUDENT'

    const [materialResult, assignmentResult, quizResult, teacherResult] = await Promise.all([
      supabaseAdmin
        .from('materials')
        .select('id, module_id, title, type, file_path, external_url, position')
        .eq('module_id', mod.id)
        .order('position', { ascending: true }),
      supabaseAdmin
        .from('assignments')
        .select('id, title, due_at, submissions(id, student_id, status)')
        .eq('module_id', mod.id)
        .order('created_at', { ascending: false }),
      (isStudent
        ? supabaseAdmin
            .from('quizzes')
            .select('id, title, due_at, is_published, quiz_questions(id)')
            .eq('module_id', mod.id)
            .eq('is_published', true)
        : supabaseAdmin
            .from('quizzes')
            .select('id, title, due_at, is_published, quiz_questions(id)')
            .eq('module_id', mod.id)
      ).order('created_at', { ascending: false }),
      supabaseAdmin
        .from('profiles')
        .select('full_name')
        .eq('id', cls.teacher_id)
        .maybeSingle(),
    ])

    if (materialResult.error) throw new HttpError(500, 'Gagal mengambil materi')
    if (assignmentResult.error) throw new HttpError(500, 'Gagal mengambil tugas')
    if (quizResult.error) throw new HttpError(500, 'Gagal mengambil kuis')

    const rows = (materialResult.data ?? []) as MaterialRow[]
    const assignmentRows = (assignmentResult.data ?? []) as {
      id: string
      title: string
      due_at: string | null
      submissions: { id: string; student_id: string; status: string }[]
    }[]
    const quizRows = (quizResult.data ?? []) as {
      id: string
      title: string
      due_at: string | null
      is_published: boolean
      quiz_questions: { id: string }[]
    }[]

    const [progressResult, attemptResult] = await Promise.all([
      isStudent && rows.length > 0
        ? supabaseAdmin
            .from('material_progress')
            .select('material_id')
            .eq('student_id', profile.id)
            .in('material_id', rows.map((m) => m.id))
        : Promise.resolve({ data: [] }),
      isStudent && quizRows.length > 0
        ? supabaseAdmin
            .from('quiz_attempts')
            .select('quiz_id, score, max_score, status')
            .eq('student_id', profile.id)
            .in('quiz_id', quizRows.map((q) => q.id))
        : Promise.resolve({ data: [] }),
    ])

    const completed = new Set((progressResult.data ?? []).map((p) => p.material_id as string))
    const attempts = new Map(
      (attemptResult.data ?? []).map((a) => [a.quiz_id as string, a]),
    )

    return res.json({
      module: mod,
      class: cls,
      teacherName: (teacherResult.data?.full_name as string | undefined) ?? null,
      materials: rows.map((m) => ({
        id: m.id,
        title: m.title,
        type: m.type,
        position: m.position,
        external_url: m.external_url,
        completed: completed.has(m.id),
      })),
      assignments: assignmentRows.map((a) => ({
        id: a.id,
        title: a.title,
        due_at: a.due_at,
        submissionCount: a.submissions.length,
        submission: isStudent
          ? a.submissions.find((s) => s.student_id === profile.id) ?? null
          : null,
      })),
      quizzes: quizRows.map((q) => ({
        id: q.id,
        title: q.title,
        due_at: q.due_at,
        is_published: q.is_published,
        questionCount: q.quiz_questions.length,
        attempt: isStudent ? attempts.get(q.id) ?? null : null,
      })),
    })
  }),
)

router.patch(
  '/modules/:id',
  asyncHandler(async (req, res) => {
    const mod = await getModule(req.params.id)
    const cls = await getClass(mod.class_id)
    ensureManage(cls, req.profile!)

    const patch: Record<string, unknown> = {}
    if (req.body?.title !== undefined) patch.title = requiredString(req.body.title, 'Judul modul')
    if (req.body?.description !== undefined) patch.description = optionalString(req.body.description)

    if (Object.keys(patch).length === 0) throw new HttpError(400, 'Tidak ada perubahan')

    const { data, error } = await supabaseAdmin
      .from('modules')
      .update(patch)
      .eq('id', mod.id)
      .select('id, class_id, title, description, position')
      .single()

    if (error) throw new HttpError(400, 'Gagal memperbarui modul')
    return res.json({ module: data as ModuleRow })
  }),
)

router.delete(
  '/modules/:id',
  asyncHandler(async (req, res) => {
    const mod = await getModule(req.params.id)
    const cls = await getClass(mod.class_id)
    ensureManage(cls, req.profile!)

    const { error } = await supabaseAdmin.from('modules').delete().eq('id', mod.id)
    if (error) throw new HttpError(400, 'Gagal menghapus modul')
    return res.status(204).send()
  }),
)

// --------------------------- MATERI ----------------------------

// Langkah 1 upload: backend memberi token unggah ke path privat.
router.post(
  '/classes/:classId/materials/upload-url',
  asyncHandler(async (req, res) => {
    const cls = await getClass(req.params.classId)
    ensureManage(cls, req.profile!)

    const filename = requiredString(req.body?.filename, 'Nama file')
    const size = Number(req.body?.size)
    if (!Number.isFinite(size) || size <= 0) throw new HttpError(400, 'Ukuran file tidak valid')
    if (size > MAX_FILE_BYTES) throw new HttpError(400, 'Ukuran file maksimal 20 MB')

    const safeName = filename.replace(/[^A-Za-z0-9._-]/g, '_').slice(-80)
    const path = `classes/${cls.id}/${crypto.randomUUID()}-${safeName}`

    const { data, error } = await supabaseAdmin.storage
      .from(BUCKET)
      .createSignedUploadUrl(path)

    if (error || !data) throw new HttpError(500, 'Gagal menyiapkan unggahan')
    return res.status(201).json({ path, token: data.token })
  }),
)

router.post(
  '/modules/:id/materials',
  asyncHandler(async (req, res) => {
    const mod = await getModule(req.params.id)
    const cls = await getClass(mod.class_id)
    ensureManage(cls, req.profile!)

    const title = requiredString(req.body?.title, 'Judul materi')
    const type = req.body?.type
    if (type !== 'FILE' && type !== 'LINK') throw new HttpError(400, 'Tipe materi tidak valid')

    let filePath: string | null = null
    let externalUrl: string | null = null

    if (type === 'FILE') {
      filePath = requiredString(req.body?.file_path, 'File')
      if (!filePath.startsWith(`classes/${cls.id}/`)) {
        throw new HttpError(400, 'File tidak sesuai kelas ini')
      }
    } else {
      externalUrl = requiredString(req.body?.external_url, 'Tautan')
      if (!/^https?:\/\//i.test(externalUrl)) {
        throw new HttpError(400, 'Tautan harus diawali http:// atau https://')
      }
    }

    const { data: existing } = await supabaseAdmin
      .from('materials')
      .select('position')
      .eq('module_id', mod.id)

    const { data, error } = await supabaseAdmin
      .from('materials')
      .insert({
        module_id: mod.id,
        title,
        type,
        file_path: filePath,
        external_url: externalUrl,
        position: nextPosition(existing ?? []),
      })
      .select('id, module_id, title, type, file_path, external_url, position')
      .single()

    if (error) throw new HttpError(400, 'Gagal menambah materi')
    return res.status(201).json({ material: data as MaterialRow })
  }),
)

router.patch(
  '/materials/:id',
  asyncHandler(async (req, res) => {
    const { material, classId } = await classOfMaterial(req.params.id)
    ensureManage(await getClass(classId), req.profile!)

    const patch: Record<string, unknown> = {}
    if (req.body?.title !== undefined) patch.title = requiredString(req.body.title, 'Judul materi')
    if (req.body?.external_url !== undefined) {
      if (material.type !== 'LINK') throw new HttpError(400, 'Materi ini bukan bertipe tautan')
      const url = requiredString(req.body.external_url, 'Tautan')
      if (!/^https?:\/\//i.test(url)) throw new HttpError(400, 'Tautan harus diawali http:// atau https://')
      patch.external_url = url
    }

    if (Object.keys(patch).length === 0) throw new HttpError(400, 'Tidak ada perubahan')

    const { data, error } = await supabaseAdmin
      .from('materials')
      .update(patch)
      .eq('id', material.id)
      .select('id, module_id, title, type, file_path, external_url, position')
      .single()

    if (error) throw new HttpError(400, 'Gagal memperbarui materi')
    return res.json({ material: data as MaterialRow })
  }),
)

router.delete(
  '/materials/:id',
  asyncHandler(async (req, res) => {
    const { material, classId } = await classOfMaterial(req.params.id)
    ensureManage(await getClass(classId), req.profile!)

    const { error } = await supabaseAdmin.from('materials').delete().eq('id', material.id)
    if (error) throw new HttpError(400, 'Gagal menghapus materi')

    if (material.file_path) {
      await supabaseAdmin.storage.from(BUCKET).remove([material.file_path])
    }
    return res.status(204).send()
  }),
)

// Buka file: URL sementara hanya diberikan setelah validasi akses kelas.
router.get(
  '/materials/:id/file',
  asyncHandler(async (req, res) => {
    const { material, classId } = await classOfMaterial(req.params.id)
    ensureAccess(await getClass(classId), req.profile!)

    if (material.type !== 'FILE' || !material.file_path) {
      throw new HttpError(400, 'Materi ini bukan file')
    }

    const { data, error } = await supabaseAdmin.storage
      .from(BUCKET)
      .createSignedUrl(material.file_path, SIGNED_URL_TTL)

    if (error || !data) throw new HttpError(500, 'Gagal membuka file')
    return res.json({ url: data.signedUrl })
  }),
)

router.post(
  '/materials/:id/complete',
  asyncHandler(async (req, res) => {
    const profile = req.profile! as Profile
    if (profile.role !== 'STUDENT') throw new HttpError(403, 'Hanya peserta yang menandai selesai')

    const { material, classId } = await classOfMaterial(req.params.id)
    ensureAccess(await getClass(classId), profile)

    const { error } = await supabaseAdmin
      .from('material_progress')
      .upsert(
        { material_id: material.id, student_id: profile.id },
        { onConflict: 'material_id,student_id', ignoreDuplicates: true },
      )

    if (error) throw new HttpError(400, 'Gagal menandai materi selesai')
    return res.json({ ok: true })
  }),
)

export default router
