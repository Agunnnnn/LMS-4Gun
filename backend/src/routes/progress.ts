import { Router } from 'express'
import { supabaseAdmin } from '../lib/supabase.js'
import { requireAuth } from '../middleware/auth.js'
import { ensureAccess, getClass } from '../lib/classAccess.js'
import { asyncHandler, HttpError } from '../utils/http.js'
import type { Profile } from '../types.js'

const router = Router()
router.use(requireAuth)

interface ProgressItem {
  student_id: string
  full_name: string
  materials_done: number
  materials_total: number
  assignments_done: number
  assignments_total: number
  quizzes_done: number
  quizzes_total: number
  percent: number
}

// Progres belajar: materi selesai + tugas dikumpulkan + kuis dikerjakan.
// Peserta hanya melihat miliknya; guru/admin melihat semua peserta rombel.
router.get(
  '/classes/:classId/progress',
  asyncHandler(async (req, res) => {
    const cls = await getClass(req.params.classId)
    const profile = req.profile! as Profile
    ensureAccess(cls, profile)

    const { data: studentRows, error: studentError } = await supabaseAdmin
      .from('profiles')
      .select('id, full_name')
      .eq('role', 'STUDENT')
      .eq('class_group', cls.target_class_group)
      .order('full_name', { ascending: true })

    if (studentError) throw new HttpError(500, 'Gagal mengambil peserta')

    const students = (studentRows ?? []).filter(
      (student) => profile.role !== 'STUDENT' || student.id === profile.id,
    )

    const { data: modules } = await supabaseAdmin
      .from('modules')
      .select('id')
      .eq('class_id', cls.id)
    const moduleIds = (modules ?? []).map((m) => m.id as string)

    const { data: materials } = moduleIds.length
      ? await supabaseAdmin.from('materials').select('id').in('module_id', moduleIds)
      : { data: [] }
    const materialIds = (materials ?? []).map((m) => m.id as string)

    const { data: assignments } = await supabaseAdmin
      .from('assignments')
      .select('id')
      .eq('class_id', cls.id)
    const assignmentIds = (assignments ?? []).map((a) => a.id as string)

    const { data: quizzes } = await supabaseAdmin
      .from('quizzes')
      .select('id')
      .eq('class_id', cls.id)
      .eq('is_published', true)
    const quizIds = (quizzes ?? []).map((q) => q.id as string)

    const studentIds = students.map((s) => s.id as string)
    if (studentIds.length === 0) {
      return res.json({
        items: [],
        totals: {
          materials: materialIds.length,
          assignments: assignmentIds.length,
          quizzes: quizIds.length,
        },
      })
    }

    const { data: progress } = materialIds.length
      ? await supabaseAdmin
          .from('material_progress')
          .select('material_id, student_id')
          .in('material_id', materialIds)
          .in('student_id', studentIds)
      : { data: [] }

    const { data: submissions } = assignmentIds.length
      ? await supabaseAdmin
          .from('submissions')
          .select('assignment_id, student_id')
          .in('assignment_id', assignmentIds)
          .in('student_id', studentIds)
      : { data: [] }

    const { data: attempts } = quizIds.length
      ? await supabaseAdmin
          .from('quiz_attempts')
          .select('quiz_id, student_id')
          .in('quiz_id', quizIds)
          .in('student_id', studentIds)
      : { data: [] }

    const countBy = (
      rows: { student_id: string }[] | null,
      field: string,
    ): Map<string, number> => {
      const map = new Map<string, number>()
      for (const row of rows ?? []) {
        const key = (row as Record<string, unknown>)[field] as string
        map.set(key, (map.get(key) ?? 0) + 1)
      }
      return map
    }

    const materialCount = countBy(progress, 'student_id')
    const assignmentCount = countBy(submissions, 'student_id')
    const quizCount = countBy(attempts, 'student_id')

    const items: ProgressItem[] = students.map((student) => {
      const id = student.id as string
      const done =
        (materialCount.get(id) ?? 0) + (assignmentCount.get(id) ?? 0) + (quizCount.get(id) ?? 0)
      const total = materialIds.length + assignmentIds.length + quizIds.length
      return {
        student_id: id,
        full_name: (student.full_name as string) ?? '',
        materials_done: materialCount.get(id) ?? 0,
        materials_total: materialIds.length,
        assignments_done: assignmentCount.get(id) ?? 0,
        assignments_total: assignmentIds.length,
        quizzes_done: quizCount.get(id) ?? 0,
        quizzes_total: quizIds.length,
        percent: total === 0 ? 0 : Math.round((done / total) * 100),
      }
    })

    return res.json({
      items,
      totals: {
        materials: materialIds.length,
        assignments: assignmentIds.length,
        quizzes: quizIds.length,
      },
    })
  }),
)

export default router
