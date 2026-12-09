import { Router } from 'express'
import { supabaseAdmin } from '../lib/supabase.js'
import { requireAuth } from '../middleware/auth.js'
import { ensureAccess, ensureManage, getClass } from '../lib/classAccess.js'
import { asyncHandler, HttpError, requiredString } from '../utils/http.js'
import type { ClassRow, Profile } from '../types.js'

const router = Router()
router.use(requireAuth)

const SESSION_FIELDS = 'id, class_id, title, start_at, end_at, created_by, created_at'
const ATTENDANCE_STATUSES = ['HADIR', 'IZIN', 'SAKIT', 'ALPA'] as const
type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number]

interface SessionRow {
  id: string
  class_id: string
  title: string
  start_at: string
  end_at: string
  created_by: string
  created_at: string
}

interface RecordRow {
  id: string
  session_id: string
  student_id: string
  status: AttendanceStatus
  is_auto: boolean
  marked_by: string | null
  recorded_at: string
}

async function getSession(id: string): Promise<SessionRow> {
  const { data, error } = await supabaseAdmin
    .from('attendance_sessions')
    .select(SESSION_FIELDS)
    .eq('id', id)
    .maybeSingle()

  if (error) throw new HttpError(500, 'Gagal mengambil sesi absensi')
  if (!data) throw new HttpError(404, 'Sesi absensi tidak ditemukan')
  return data as SessionRow
}

async function classOfSession(id: string): Promise<{ session: SessionRow; cls: ClassRow }> {
  const session = await getSession(id)
  return { session, cls: await getClass(session.class_id) }
}

function parseDate(value: unknown, field: string): string {
  const text = requiredString(value, field)
  const date = new Date(text)
  if (Number.isNaN(date.getTime())) throw new HttpError(400, `${field} tidak valid`)
  return date.toISOString()
}

function parseRange(startRaw: unknown, endRaw: unknown): { start_at: string; end_at: string } {
  const start_at = parseDate(startRaw, 'Waktu mulai')
  const end_at = parseDate(endRaw, 'Waktu selesai')
  if (new Date(end_at) <= new Date(start_at)) {
    throw new HttpError(400, 'Waktu selesai harus setelah waktu mulai')
  }
  return { start_at, end_at }
}

function parseStatus(value: unknown): AttendanceStatus {
  if (typeof value === 'string' && (ATTENDANCE_STATUSES as readonly string[]).includes(value)) {
    return value as AttendanceStatus
  }
  throw new HttpError(400, 'Status kehadiran tidak valid')
}

router.get(
  '/classes/:classId/attendance-sessions',
  asyncHandler(async (req, res) => {
    const cls = await getClass(req.params.classId)
    const profile = req.profile!
    ensureAccess(cls, profile)

    const { data: sessions, error } = await supabaseAdmin
      .from('attendance_sessions')
      .select(SESSION_FIELDS)
      .eq('class_id', cls.id)
      .order('start_at', { ascending: false })

    if (error) throw new HttpError(500, 'Gagal mengambil sesi absensi')
    const rows = (sessions ?? []) as SessionRow[]

    const mine = new Map<string, RecordRow>()
    const counts = new Map<string, number>()
    if (rows.length > 0) {
      const ids = rows.map((s) => s.id)
      const { data: own } = await supabaseAdmin
        .from('attendance_records')
        .select('id, session_id, student_id, status, is_auto, marked_by, recorded_at')
        .in('session_id', ids)
        .eq('student_id', profile.id)
      for (const record of (own ?? []) as RecordRow[]) mine.set(record.session_id, record)

      if (profile.role !== 'STUDENT') {
        const { data: all } = await supabaseAdmin
          .from('attendance_records')
          .select('session_id, status')
          .in('session_id', ids)
        for (const record of all ?? []) {
          if (record.status !== 'HADIR') continue
          const key = record.session_id as string
          counts.set(key, (counts.get(key) ?? 0) + 1)
        }
      }
    }

    return res.json({
      sessions: rows.map((s) => ({
        ...s,
        record: mine.get(s.id) ?? null,
        hadirCount: counts.get(s.id) ?? 0,
        is_open: new Date(s.start_at) <= new Date() && new Date(s.end_at) >= new Date(),
      })),
    })
  }),
)

router.post(
  '/classes/:classId/attendance-sessions',
  asyncHandler(async (req, res) => {
    const cls = await getClass(req.params.classId)
    ensureManage(cls, req.profile!)

    const range = parseRange(req.body?.start_at, req.body?.end_at)
    const { data, error } = await supabaseAdmin
      .from('attendance_sessions')
      .insert({
        class_id: cls.id,
        title: requiredString(req.body?.title, 'Judul sesi'),
        ...range,
        created_by: req.profile!.id,
      })
      .select(SESSION_FIELDS)
      .single()

    if (error) throw new HttpError(400, 'Gagal membuat sesi absensi')
    return res.status(201).json({ session: data as SessionRow })
  }),
)

router.patch(
  '/attendance-sessions/:id',
  asyncHandler(async (req, res) => {
    const { session, cls } = await classOfSession(req.params.id)
    ensureManage(cls, req.profile!)

    const patch: Record<string, unknown> = {}
    if (req.body?.title !== undefined) patch.title = requiredString(req.body.title, 'Judul sesi')
    if (req.body?.start_at !== undefined || req.body?.end_at !== undefined) {
      Object.assign(
        patch,
        parseRange(req.body?.start_at ?? session.start_at, req.body?.end_at ?? session.end_at),
      )
    }
    if (Object.keys(patch).length === 0) throw new HttpError(400, 'Tidak ada perubahan')

    const { data, error } = await supabaseAdmin
      .from('attendance_sessions')
      .update(patch)
      .eq('id', session.id)
      .select(SESSION_FIELDS)
      .single()

    if (error) throw new HttpError(400, 'Gagal memperbarui sesi absensi')
    return res.json({ session: data as SessionRow })
  }),
)

router.delete(
  '/attendance-sessions/:id',
  asyncHandler(async (req, res) => {
    const { session, cls } = await classOfSession(req.params.id)
    ensureManage(cls, req.profile!)

    const { error } = await supabaseAdmin
      .from('attendance_sessions')
      .delete()
      .eq('id', session.id)
    if (error) throw new HttpError(400, 'Gagal menghapus sesi absensi')
    return res.status(204).send()
  }),
)

router.get(
  '/attendance-sessions/:id',
  asyncHandler(async (req, res) => {
    const { session, cls } = await classOfSession(req.params.id)
    const profile = req.profile! as Profile
    ensureAccess(cls, profile)

    if (profile.role === 'STUDENT') {
      const { data: record } = await supabaseAdmin
        .from('attendance_records')
        .select('id, session_id, student_id, status, is_auto, marked_by, recorded_at')
        .eq('session_id', session.id)
        .eq('student_id', profile.id)
        .maybeSingle()

      return res.json({
        session,
        class: cls,
        record: record ?? null,
        is_open: new Date(session.start_at) <= new Date() && new Date(session.end_at) >= new Date(),
      })
    }

    const { data: students, error: studentError } = await supabaseAdmin
      .from('profiles')
      .select('id, full_name, email')
      .eq('role', 'STUDENT')
      .eq('class_group', cls.target_class_group)
      .order('full_name', { ascending: true })

    if (studentError) throw new HttpError(500, 'Gagal mengambil peserta')

    const { data: records } = await supabaseAdmin
      .from('attendance_records')
      .select('id, session_id, student_id, status, is_auto, marked_by, recorded_at')
      .eq('session_id', session.id)
    const recordMap = new Map(
      ((records ?? []) as RecordRow[]).map((record) => [record.student_id, record]),
    )

    return res.json({
      session,
      class: cls,
      is_open: new Date(session.start_at) <= new Date() && new Date(session.end_at) >= new Date(),
      students: (students ?? []).map((student) => ({
        id: student.id as string,
        full_name: (student.full_name as string) ?? '',
        email: (student.email as string) ?? '',
        record: recordMap.get(student.id as string) ?? null,
      })),
    })
  }),
)

// Peserta menandai kehadiran selama sesi berlangsung.
router.post(
  '/attendance-sessions/:id/check-in',
  asyncHandler(async (req, res) => {
    const { session, cls } = await classOfSession(req.params.id)
    const profile = req.profile! as Profile
    if (profile.role !== 'STUDENT') throw new HttpError(403, 'Hanya peserta yang bisa absen')
    ensureAccess(cls, profile)

    const now = new Date()
    if (now < new Date(session.start_at) || now > new Date(session.end_at)) {
      throw new HttpError(400, 'Sesi absensi sedang tidak dibuka')
    }

    const { error } = await supabaseAdmin.from('attendance_records').upsert(
      {
        session_id: session.id,
        student_id: profile.id,
        status: 'HADIR',
        is_auto: true,
        recorded_at: now.toISOString(),
      },
      { onConflict: 'session_id,student_id', ignoreDuplicates: true },
    )

    if (error) throw new HttpError(400, 'Gagal mencatat kehadiran')

    const { data: record } = await supabaseAdmin
      .from('attendance_records')
      .select('id, session_id, student_id, status, is_auto, marked_by, recorded_at')
      .eq('session_id', session.id)
      .eq('student_id', profile.id)
      .maybeSingle()

    return res.json({ record })
  }),
)

// Guru/admin mengubah status manual; perubahan dicatat ke audit log.
router.patch(
  '/attendance-sessions/:id/records/:studentId',
  asyncHandler(async (req, res) => {
    const { session, cls } = await classOfSession(req.params.id)
    ensureManage(cls, req.profile!)

    const status = parseStatus(req.body?.status)
    const studentId = req.params.studentId

    const { data: existing } = await supabaseAdmin
      .from('attendance_records')
      .select('id, status')
      .eq('session_id', session.id)
      .eq('student_id', studentId)
      .maybeSingle()

    const { data, error } = await supabaseAdmin
      .from('attendance_records')
      .upsert(
        {
          session_id: session.id,
          student_id: studentId,
          status,
          is_auto: false,
          marked_by: req.profile!.id,
          recorded_at: new Date().toISOString(),
        },
        { onConflict: 'session_id,student_id' },
      )
      .select('id, session_id, student_id, status, is_auto, marked_by, recorded_at')
      .single()

    if (error) throw new HttpError(400, 'Gagal menyimpan kehadiran')

    if (existing?.status !== status) {
      await supabaseAdmin.from('audit_logs').insert({
        changed_by: req.profile!.id,
        target_type: 'ATTENDANCE',
        target_id: data.id,
        field_name: 'status',
        old_value: existing?.status ?? null,
        new_value: status,
      })
    }

    return res.json({ record: data as RecordRow })
  }),
)

export default router
