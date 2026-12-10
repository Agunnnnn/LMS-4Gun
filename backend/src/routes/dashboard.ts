import { Router } from 'express'
import { supabaseAdmin } from '../lib/supabase.js'
import { requireAuth } from '../middleware/auth.js'
import { asyncHandler } from '../utils/http.js'
import type { Profile } from '../types.js'

const router = Router()
router.use(requireAuth)

async function countRows(
  table: string,
  filter?: (query: any) => any,
): Promise<number> {
  let query = supabaseAdmin.from(table).select('id', { count: 'exact', head: true })
  if (filter) query = filter(query)
  const { count, error } = await query
  if (error) throw new Error(error.message)
  return count ?? 0
}

// Ringkasan untuk beranda admin/guru. Peserta memakai halaman kelas biasa.
router.get(
  '/dashboard',
  asyncHandler(async (req, res) => {
    const profile = req.profile! as Profile

    if (profile.role === 'ADMIN') {
      const [students, teachers, classes, archived] = await Promise.all([
        countRows('profiles', (q) => q.eq('role', 'STUDENT')),
        countRows('profiles', (q) => q.eq('role', 'TEACHER')),
        countRows('classes'),
        countRows('classes', (q) => q.eq('is_archived', true)),
      ])

      const { data: assignments } = await supabaseAdmin.from('assignments').select('id')
      const assignmentIds = (assignments ?? []).map((a) => a.id as string)
      const ungraded = assignmentIds.length
        ? await countRows('submissions', (q) => q.in('assignment_id', assignmentIds).neq('status', 'GRADED'))
        : 0

      return res.json({
        role: 'ADMIN',
        students,
        teachers,
        classes,
        archived,
        ungradedSubmissions: ungraded,
      })
    }

    if (profile.role === 'TEACHER') {
      const { data: classes } = await supabaseAdmin
        .from('classes')
        .select('id, target_class_group')
        .eq('teacher_id', profile.id)

      const groups = [...new Set((classes ?? []).map((c) => c.target_class_group as string))]
      const classIds = (classes ?? []).map((c) => c.id as string)

      const students = groups.length
        ? await countRows('profiles', (q) => q.eq('role', 'STUDENT').in('class_group', groups))
        : 0

      const { data: assignments } = classIds.length
        ? await supabaseAdmin.from('assignments').select('id').in('class_id', classIds)
        : { data: [] }
      const assignmentIds = (assignments ?? []).map((a) => a.id as string)
      const ungraded = assignmentIds.length
        ? await countRows('submissions', (q) => q.in('assignment_id', assignmentIds).neq('status', 'GRADED'))
        : 0

      const { data: sessions } = classIds.length
        ? await supabaseAdmin
            .from('attendance_sessions')
            .select('id, start_at, end_at')
            .in('class_id', classIds)
        : { data: [] }
      const now = new Date()
      const openSessions = (sessions ?? []).filter(
        (s) => new Date(s.start_at as string) <= now && new Date(s.end_at as string) >= now,
      ).length

      return res.json({
        role: 'TEACHER',
        students,
        classes: classIds.length,
        ungradedSubmissions: ungraded,
        openSessions,
      })
    }

    return res.status(403).json({ error: 'Halaman ini hanya untuk pengajar dan admin' })
  }),
)

export default router
