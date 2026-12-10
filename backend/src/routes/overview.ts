import { Router } from 'express'
import { supabaseAdmin } from '../lib/supabase.js'
import { ensureAccess, getClass } from '../lib/classAccess.js'
import { asyncHandler, HttpError } from '../utils/http.js'
import type { Profile } from '../types.js'

const router = Router()
// Satu permintaan untuk seluruh isi halaman kelas.
// Semua query dijalankan paralel agar tidak menunggu satu per satu.
router.get(
  '/classes/:id/overview',
  asyncHandler(async (req, res) => {
    const cls = await getClass(req.params.id)
    const profile = req.profile! as Profile
    ensureAccess(cls, profile)

    const isStudent = profile.role === 'STUDENT'

    const [
      moduleResult,
      assignmentResult,
      quizResult,
      sessionResult,
      memberResult,
      progressResult,
    ] = await Promise.all([
      supabaseAdmin
        .from('modules')
        .select('id, class_id, title, description, position, materials(id, title, type, position)')
        .eq('class_id', cls.id)
        .order('position', { ascending: true }),
      supabaseAdmin
        .from('assignments')
        .select('id, class_id, title, instructions, due_at, allow_resubmission, submissions(id, student_id, status, score, feedback, content_text, file_path, link_url, submitted_at)')
        .eq('class_id', cls.id)
        .order('created_at', { ascending: false }),
      (isStudent
        ? supabaseAdmin.from('quizzes').select('id, class_id, title, description, due_at, is_published, quiz_questions(id)').eq('class_id', cls.id).eq('is_published', true)
        : supabaseAdmin.from('quizzes').select('id, class_id, title, description, due_at, is_published, quiz_questions(id)').eq('class_id', cls.id)
      ).order('created_at', { ascending: false }),
      supabaseAdmin
        .from('attendance_sessions')
        .select('id, class_id, title, start_at, end_at')
        .eq('class_id', cls.id)
        .order('start_at', { ascending: false }),
      isStudent
        ? Promise.resolve({ data: [], error: null })
        : supabaseAdmin
            .from('profiles')
            .select('id, full_name, email, is_active')
            .eq('role', 'STUDENT')
            .eq('class_group', cls.target_class_group)
            .order('full_name', { ascending: true }),
      isStudent
        ? supabaseAdmin
            .from('material_progress')
            .select('material_id, student_id')
            .eq('student_id', profile.id)
        : Promise.resolve({ data: [], error: null }),
    ])

    const firstError = [
      moduleResult.error,
      assignmentResult.error,
      quizResult.error,
      sessionResult.error,
      memberResult.error,
      progressResult.error,
    ].find(Boolean)
    if (firstError) throw new HttpError(500, `Gagal memuat kelas: ${firstError.message}`)

    const modules = (moduleResult.data ?? []) as {
      id: string
      class_id: string
      title: string
      description: string | null
      position: number
      materials: { id: string; title: string; type: 'FILE' | 'LINK'; position: number }[]
    }[]

    const completed = new Set((progressResult.data ?? []).map((p) => p.material_id as string))
    const materialCount = modules.reduce((total, mod) => total + mod.materials.length, 0)

    const assignments = (assignmentResult.data ?? []) as {
      id: string
      class_id: string
      title: string
      instructions: string | null
      due_at: string | null
      allow_resubmission: boolean
      submissions: { id: string; student_id: string; status: string }[]
    }[]

    const quizzes = (quizResult.data ?? []) as {
      id: string
      class_id: string
      title: string
      description: string | null
      due_at: string | null
      is_published: boolean
      quiz_questions: { id: string }[]
    }[]

    const sessions = (sessionResult.data ?? []) as {
      id: string
      class_id: string
      title: string
      start_at: string
      end_at: string
    }[]

    // Data milik peserta sendiri / rekap kelas.
    const quizIds = quizzes.map((q) => q.id)
    const sessionIds = sessions.map((s) => s.id)

    const [attemptResult, recordResult] = await Promise.all([
      isStudent && quizIds.length
        ? supabaseAdmin
            .from('quiz_attempts')
            .select('quiz_id, score, max_score, status')
            .in('quiz_id', quizIds)
            .eq('student_id', profile.id)
        : Promise.resolve({ data: [], error: null }),
      sessionIds.length
        ? supabaseAdmin
            .from('attendance_records')
            .select('id, session_id, student_id, status, is_auto, recorded_at')
            .in('session_id', sessionIds)
            .eq(isStudent ? 'student_id' : 'status', isStudent ? profile.id : 'HADIR')
        : Promise.resolve({ data: [] }),
    ])

    const attempts = new Map(
      (attemptResult.data ?? []).map((a) => [a.quiz_id as string, a]),
    )
    const records = recordResult.data ?? []

    const ownRecords = new Map<string, (typeof records)[number]>()
    const hadirCount = new Map<string, number>()
    for (const record of records) {
      const sessionId = record.session_id as string
      if (isStudent) ownRecords.set(sessionId, record)
      else hadirCount.set(sessionId, (hadirCount.get(sessionId) ?? 0) + 1)
    }

    const now = new Date()
    const assignmentsDone = assignments.filter((a) =>
      a.submissions.some((s) => s.student_id === profile.id),
    ).length
    const quizzesDone = attempts.size

    const members = (memberResult.data ?? []).map((p) => ({
      user_id: p.id as string,
      full_name: (p.full_name as string) ?? '',
      email: (p.email as string) ?? '',
      is_active: (p.is_active as boolean) ?? true,
    }))

    return res.json({
      class: cls,
      modules: modules.map((mod) => ({
        id: mod.id,
        class_id: mod.class_id,
        title: mod.title,
        description: mod.description,
        position: mod.position,
        materials: mod.materials
          .slice()
          .sort((a, b) => a.position - b.position)
          .map((material) => ({
            id: material.id,
            title: material.title,
            type: material.type,
            position: material.position,
            completed: completed.has(material.id),
          })),
      })),
      assignments: assignments.map((assignment) => {
        const own = assignment.submissions.find((s) => s.student_id === profile.id)
        return {
          id: assignment.id,
          class_id: assignment.class_id,
          title: assignment.title,
          instructions: assignment.instructions,
          due_at: assignment.due_at,
          allow_resubmission: assignment.allow_resubmission,
          submission: own ?? null,
          submissionCount: isStudent ? 0 : assignment.submissions.length,
        }
      }),
      quizzes: quizzes.map((quiz) => {
        const attempt = attempts.get(quiz.id)
        return {
          id: quiz.id,
          class_id: quiz.class_id,
          title: quiz.title,
          description: quiz.description,
          due_at: quiz.due_at,
          is_published: quiz.is_published,
          questionCount: quiz.quiz_questions.length,
          attempt: attempt
            ? { score: attempt.score, max_score: attempt.max_score, status: attempt.status }
            : null,
        }
      }),
      sessions: sessions.map((session) => ({
        ...session,
        is_open: new Date(session.start_at) <= now && new Date(session.end_at) >= now,
        record: ownRecords.get(session.id) ?? null,
        hadirCount: hadirCount.get(session.id) ?? 0,
      })),
      members,
      progress: isStudent
        ? {
            materials_done: [...completed].filter((id) =>
              modules.some((mod) => mod.materials.some((m) => m.id === id)),
            ).length,
            materials_total: materialCount,
            assignments_done: assignmentsDone,
            assignments_total: assignments.length,
            quizzes_done: quizzesDone,
            quizzes_total: quizzes.length,
          }
        : null,
    })
  }),
)

export default router
