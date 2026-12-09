import { Router } from 'express'
import crypto from 'node:crypto'
import { supabaseAdmin } from '../lib/supabase.js'
import { requireAuth } from '../middleware/auth.js'
import { ensureAccess, ensureManage, getClass } from '../lib/classAccess.js'
import { asyncHandler, HttpError, optionalString, requiredString } from '../utils/http.js'
import type { ClassRow, Profile } from '../types.js'

const router = Router()
router.use(requireAuth)

const BUCKET = process.env.SUPABASE_STORAGE_BUCKET ?? 'nextlearn-files'
const MAX_FILE_BYTES = 20 * 1024 * 1024

const ASSIGNMENT_FIELDS =
  'id, class_id, module_id, title, instructions, due_at, allow_resubmission, created_by, created_at'
const SUBMISSION_FIELDS =
  'id, assignment_id, student_id, content_text, file_path, link_url, status, score, feedback, submitted_at'

interface AssignmentRow {
  id: string
  class_id: string
  module_id: string | null
  title: string
  instructions: string | null
  due_at: string | null
  allow_resubmission: boolean
  created_by: string
  created_at: string
}

interface SubmissionRow {
  id: string
  assignment_id: string
  student_id: string
  content_text: string | null
  file_path: string | null
  link_url: string | null
  status: 'SUBMITTED' | 'LATE' | 'GRADED'
  score: number | null
  feedback: string | null
  submitted_at: string
}

async function getAssignment(id: string): Promise<AssignmentRow> {
  const { data, error } = await supabaseAdmin
    .from('assignments')
    .select(ASSIGNMENT_FIELDS)
    .eq('id', id)
    .maybeSingle()

  if (error) throw new HttpError(500, 'Gagal mengambil tugas')
  if (!data) throw new HttpError(404, 'Tugas tidak ditemukan')
  return data as AssignmentRow
}

async function classOfAssignment(id: string): Promise<{ assignment: AssignmentRow; cls: ClassRow }> {
  const assignment = await getAssignment(id)
  return { assignment, cls: await getClass(assignment.class_id) }
}

// Validasi isi kiriman peserta: minimal satu dari teks/file/tautan.
function submissionPayload(body: unknown): {
  content_text: string | null
  link_url: string | null
  file_path: string | null
} {
  const b = (body ?? {}) as Record<string, unknown>
  const content = optionalString(b.content_text)
  const link = optionalString(b.link_url)
  const file = optionalString(b.file_path)

  if (!content && !link && !file) throw new HttpError(400, 'Isi jawaban wajib diisi')
  if (link && !/^https?:\/\//i.test(link)) {
    throw new HttpError(400, 'Tautan harus diawali http:// atau https://')
  }
  return { content_text: content, link_url: link, file_path: file }
}

router.get(
  '/classes/:classId/assignments',
  asyncHandler(async (req, res) => {
    const cls = await getClass(req.params.classId)
    const profile = req.profile!
    ensureAccess(cls, profile)

    const { data: assignments, error } = await supabaseAdmin
      .from('assignments')
      .select(ASSIGNMENT_FIELDS)
      .eq('class_id', cls.id)
      .order('created_at', { ascending: false })

    if (error) throw new HttpError(500, 'Gagal mengambil tugas')
    const rows = (assignments ?? []) as AssignmentRow[]

    const submissions = new Map<string, SubmissionRow>()
    const counts = new Map<string, number>()
    if (rows.length > 0) {
      const ids = rows.map((a) => a.id)
      const { data: subs } = await supabaseAdmin
        .from('submissions')
        .select(SUBMISSION_FIELDS)
        .in('assignment_id', ids)
        .eq('student_id', profile.id)

      for (const sub of (subs ?? []) as SubmissionRow[]) submissions.set(sub.assignment_id, sub)

      if (profile.role !== 'STUDENT') {
        const { data: all } = await supabaseAdmin
          .from('submissions')
          .select('assignment_id')
          .in('assignment_id', ids)
        for (const sub of all ?? []) {
          const key = sub.assignment_id as string
          counts.set(key, (counts.get(key) ?? 0) + 1)
        }
      }
    }

    return res.json({
      assignments: rows.map((a) => ({
        ...a,
        submission: submissions.get(a.id) ?? null,
        submissionCount: counts.get(a.id) ?? 0,
      })),
    })
  }),
)

router.post(
  '/classes/:classId/assignments',
  asyncHandler(async (req, res) => {
    const cls = await getClass(req.params.classId)
    ensureManage(cls, req.profile!)

    const title = requiredString(req.body?.title, 'Judul tugas')
    const header = {
      class_id: cls.id,
      module_id: optionalString(req.body?.module_id),
      title,
      instructions: optionalString(req.body?.instructions),
      due_at: optionalString(req.body?.due_at),
      allow_resubmission: req.body?.allow_resubmission !== false,
    }

    const { data, error } = await supabaseAdmin
      .from('assignments')
      .insert({ ...header, created_by: req.profile!.id })
      .select(ASSIGNMENT_FIELDS)
      .single()

    if (error) throw new HttpError(400, 'Gagal membuat tugas')
    return res.status(201).json({ assignment: data as AssignmentRow })
  }),
)

router.patch(
  '/assignments/:id',
  asyncHandler(async (req, res) => {
    const { assignment, cls } = await classOfAssignment(req.params.id)
    ensureManage(cls, req.profile!)

    const patch: Record<string, unknown> = {}
    if (req.body?.title !== undefined) patch.title = requiredString(req.body.title, 'Judul tugas')
    if (req.body?.instructions !== undefined) patch.instructions = optionalString(req.body.instructions)
    if (req.body?.due_at !== undefined) patch.due_at = optionalString(req.body.due_at)
    if (req.body?.allow_resubmission !== undefined) {
      patch.allow_resubmission = Boolean(req.body.allow_resubmission)
    }
    if (Object.keys(patch).length === 0) throw new HttpError(400, 'Tidak ada perubahan')
    patch.updated_at = new Date().toISOString()

    const { data, error } = await supabaseAdmin
      .from('assignments')
      .update(patch)
      .eq('id', assignment.id)
      .select(ASSIGNMENT_FIELDS)
      .single()

    if (error) throw new HttpError(400, 'Gagal memperbarui tugas')
    return res.json({ assignment: data as AssignmentRow })
  }),
)

router.delete(
  '/assignments/:id',
  asyncHandler(async (req, res) => {
    const { assignment, cls } = await classOfAssignment(req.params.id)
    ensureManage(cls, req.profile!)

    const { error } = await supabaseAdmin.from('assignments').delete().eq('id', assignment.id)
    if (error) throw new HttpError(400, 'Gagal menghapus tugas')
    return res.status(204).send()
  }),
)

// Detail tugas: peserta melihat jawabannya sendiri, staf melihat semua kiriman.
router.get(
  '/assignments/:id',
  asyncHandler(async (req, res) => {
    const { assignment, cls } = await classOfAssignment(req.params.id)
    const profile = req.profile!
    ensureAccess(cls, profile)

    const { data: subs, error } = await supabaseAdmin
      .from('submissions')
      .select(SUBMISSION_FIELDS)
      .eq('assignment_id', assignment.id)
      .order('submitted_at', { ascending: true })

    if (error) throw new HttpError(500, 'Gagal mengambil kiriman')
    const rows = (subs ?? []) as SubmissionRow[]

    if (profile.role === 'STUDENT') {
      return res.json({
        assignment,
        class: cls,
        submission: rows.find((s) => s.student_id === profile.id) ?? null,
      })
    }

    // Nama peserta untuk halaman penilaian.
    const studentIds = [...new Set(rows.map((s) => s.student_id))]
    const { data: profiles } = studentIds.length
      ? await supabaseAdmin.from('profiles').select('id, full_name, email').in('id', studentIds)
      : { data: [] }

    const names = new Map((profiles ?? []).map((p) => [p.id as string, p]))
    return res.json({
      assignment,
      class: cls,
      submissions: rows.map((s) => ({
        ...s,
        student_name: names.get(s.student_id)?.full_name ?? '—',
        student_email: names.get(s.student_id)?.email ?? '—',
      })),
    })
  }),
)

// Peserta mengirim / mengirim ulang jawaban.
router.post(
  '/assignments/:id/submit',
  asyncHandler(async (req, res) => {
    const { assignment, cls } = await classOfAssignment(req.params.id)
    const profile = req.profile! as Profile
    if (profile.role !== 'STUDENT') throw new HttpError(403, 'Hanya peserta yang mengumpulkan tugas')
    ensureAccess(cls, profile)

    const { data: existing } = await supabaseAdmin
      .from('submissions')
      .select('id, status')
      .eq('assignment_id', assignment.id)
      .eq('student_id', profile.id)
      .maybeSingle()

    if (existing?.status === 'GRADED') throw new HttpError(400, 'Tugas sudah dinilai')
    if (existing && !assignment.allow_resubmission) {
      throw new HttpError(400, 'Tugas ini tidak menerima kiriman ulang')
    }

    const payload = submissionPayload(req.body)
    if (payload.file_path && !payload.file_path.startsWith(`classes/${cls.id}/`)) {
      throw new HttpError(400, 'File tidak sesuai kelas ini')
    }

    const late = Boolean(assignment.due_at && new Date(assignment.due_at) < new Date())
    const now = new Date().toISOString()
    const record = {
      ...payload,
      status: late ? 'LATE' : 'SUBMITTED',
      submitted_at: now,
      updated_at: now,
    }

    const { data, error } = existing
      ? await supabaseAdmin
          .from('submissions')
          .update(record)
          .eq('id', existing.id)
          .select(SUBMISSION_FIELDS)
          .single()
      : await supabaseAdmin
          .from('submissions')
          .insert({ ...record, assignment_id: assignment.id, student_id: profile.id })
          .select(SUBMISSION_FIELDS)
          .single()

    if (error) throw new HttpError(400, 'Gagal mengumpulkan tugas')
    return res.status(existing ? 200 : 201).json({ submission: data as SubmissionRow })
  }),
)

// Peserta butuh unggah lampiran jawaban (path tetap di folder kelas).
router.post(
  '/classes/:classId/submissions/upload-url',
  asyncHandler(async (req, res) => {
    const cls = await getClass(req.params.classId)
    const profile = req.profile! as Profile
    if (profile.role !== 'STUDENT') throw new HttpError(403, 'Hanya peserta yang mengumpulkan tugas')
    ensureAccess(cls, profile)

    const filename = requiredString(req.body?.filename, 'Nama file')
    const size = Number(req.body?.size)
    if (!Number.isFinite(size) || size <= 0) throw new HttpError(400, 'Ukuran file tidak valid')
    if (size > MAX_FILE_BYTES) throw new HttpError(400, 'Ukuran file maksimal 20 MB')

    const safeName = filename.replace(/[^A-Za-z0-9._-]/g, '_').slice(-80)
    const path = `classes/${cls.id}/submissions/${crypto.randomUUID()}-${safeName}`

    const { data, error } = await supabaseAdmin.storage
      .from(BUCKET)
      .createSignedUploadUrl(path)

    if (error || !data) throw new HttpError(500, 'Gagal menyiapkan unggahan')
    return res.status(201).json({ path, token: data.token })
  }),
)

// Buka lampiran kiriman: peserta pemilik atau staf kelas.
router.get(
  '/submissions/:id/file',
  asyncHandler(async (req, res) => {
    const { data: submission, error } = await supabaseAdmin
      .from('submissions')
      .select('id, assignment_id, student_id, file_path')
      .eq('id', req.params.id)
      .maybeSingle()

    if (error) throw new HttpError(500, 'Gagal mengambil kiriman')
    if (!submission) throw new HttpError(404, 'Kiriman tidak ditemukan')

    const { assignment, cls } = await classOfAssignment(submission.assignment_id)
    const profile = req.profile!
    const isOwner = submission.student_id === profile.id
    if (!isOwner) ensureAccess(cls, profile)
    if (!isOwner && profile.role === 'STUDENT') throw new HttpError(403, 'Akses ditolak')
    if (assignment.id !== submission.assignment_id) throw new HttpError(400, 'Kiriman tidak valid')

    if (!submission.file_path) throw new HttpError(400, 'Kiriman ini tidak punya file')

    const { data, error: urlError } = await supabaseAdmin.storage
      .from(BUCKET)
      .createSignedUrl(submission.file_path, 3600)

    if (urlError || !data) throw new HttpError(500, 'Gagal membuka file')
    return res.json({ url: data.signedUrl })
  }),
)

// Staf menilai kiriman: nilai 0–100 + catatan. Setelah GRADED peserta tidak bisa kirim ulang.
router.patch(
  '/submissions/:id',
  asyncHandler(async (req, res) => {
    const { data: submission, error } = await supabaseAdmin
      .from('submissions')
      .select('id, assignment_id')
      .eq('id', req.params.id)
      .maybeSingle()

    if (error) throw new HttpError(500, 'Gagal mengambil kiriman')
    if (!submission) throw new HttpError(404, 'Kiriman tidak ditemukan')

    const { cls } = await classOfAssignment(submission.assignment_id as string)
    ensureManage(cls, req.profile!)

    const score = Number(req.body?.score)
    if (!Number.isFinite(score) || score < 0 || score > 100) {
      throw new HttpError(400, 'Nilai harus antara 0 dan 100')
    }

    const now = new Date().toISOString()
    const { data, error: updateError } = await supabaseAdmin
      .from('submissions')
      .update({
        score,
        feedback: optionalString(req.body?.feedback),
        status: 'GRADED',
        graded_by: req.profile!.id,
        graded_at: now,
        updated_at: now,
      })
      .eq('id', submission.id)
      .select(SUBMISSION_FIELDS)
      .single()

    if (updateError) throw new HttpError(400, 'Gagal menyimpan nilai')
    return res.json({ submission: data as SubmissionRow })
  }),
)

// Rekap nilai kelas: baris peserta, kolom tugas & kuis.
router.get(
  '/classes/:classId/grades',
  asyncHandler(async (req, res) => {
    const cls = await getClass(req.params.classId)
    ensureManage(cls, req.profile!)

    const { data: students, error: studentError } = await supabaseAdmin
      .from('profiles')
      .select('id, full_name, email')
      .eq('role', 'STUDENT')
      .eq('class_group', cls.target_class_group)
      .order('full_name', { ascending: true })

    if (studentError) throw new HttpError(500, 'Gagal mengambil peserta')

    const { data: assignments } = await supabaseAdmin
      .from('assignments')
      .select('id, title')
      .eq('class_id', cls.id)
      .order('created_at', { ascending: true })

    const { data: quizzes } = await supabaseAdmin
      .from('quizzes')
      .select('id, title, is_published')
      .eq('class_id', cls.id)
      .order('created_at', { ascending: true })

    const assignmentIds = (assignments ?? []).map((a) => a.id as string)
    const quizIds = (quizzes ?? []).map((q) => q.id as string)

    const { data: submissions } = assignmentIds.length
      ? await supabaseAdmin
          .from('submissions')
          .select('assignment_id, student_id, score, status')
          .in('assignment_id', assignmentIds)
      : { data: [] }

    const { data: attempts } = quizIds.length
      ? await supabaseAdmin
          .from('quiz_attempts')
          .select('quiz_id, student_id, score, max_score')
          .in('quiz_id', quizIds)
      : { data: [] }

    return res.json({
      class: cls,
      students: (students ?? []).map((s) => ({
        id: s.id as string,
        full_name: (s.full_name as string) ?? '',
        email: (s.email as string) ?? '',
      })),
      assignments: (assignments ?? []).map((a) => ({ id: a.id as string, title: a.title as string })),
      quizzes: (quizzes ?? []).map((q) => ({
        id: q.id as string,
        title: q.title as string,
        is_published: q.is_published as boolean,
      })),
      assignmentScores: submissions ?? [],
      quizScores: attempts ?? [],
    })
  }),
)

export default router
