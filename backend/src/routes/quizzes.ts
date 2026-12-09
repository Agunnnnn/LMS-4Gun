import { Router } from 'express'
import { supabaseAdmin } from '../lib/supabase.js'
import { requireAuth } from '../middleware/auth.js'
import { ensureAccess, ensureManage, getClass } from '../lib/classAccess.js'
import { asyncHandler, HttpError, optionalString, requiredString } from '../utils/http.js'
import type { ClassRow, Profile } from '../types.js'

const router = Router()
router.use(requireAuth)

const QUIZ_FIELDS =
  'id, class_id, module_id, title, description, due_at, is_published, created_by, created_at'

interface QuizRow {
  id: string
  class_id: string
  module_id: string | null
  title: string
  description: string | null
  due_at: string | null
  is_published: boolean
  created_by: string
  created_at: string
}

interface QuestionRow {
  id: string
  quiz_id: string
  question: string
  options: { key: string; text: string }[]
  position: number
  points: number
}

async function getQuiz(id: string): Promise<QuizRow> {
  const { data, error } = await supabaseAdmin
    .from('quizzes')
    .select(QUIZ_FIELDS)
    .eq('id', id)
    .maybeSingle()

  if (error) throw new HttpError(500, 'Gagal mengambil kuis')
  if (!data) throw new HttpError(404, 'Kuis tidak ditemukan')
  return data as QuizRow
}

async function classOfQuiz(id: string): Promise<{ quiz: QuizRow; cls: ClassRow }> {
  const quiz = await getQuiz(id)
  return { quiz, cls: await getClass(quiz.class_id) }
}

async function questionsOf(quizId: string): Promise<QuestionRow[]> {
  const { data, error } = await supabaseAdmin
    .from('quiz_questions')
    .select('id, quiz_id, question, options, position, points')
    .eq('quiz_id', quizId)
    .order('position', { ascending: true })

  if (error) throw new HttpError(500, 'Gagal mengambil soal')
  return (data ?? []) as QuestionRow[]
}

function parseOptions(value: unknown): { key: string; text: string }[] {
  if (!Array.isArray(value) || value.length < 2 || value.length > 6) {
    throw new HttpError(400, 'Soal butuh 2–6 pilihan jawaban')
  }

  const options = value.map((raw, index) => {
    const item = (raw ?? {}) as Record<string, unknown>
    const key = typeof item.key === 'string' && item.key.trim() ? item.key.trim().toUpperCase() : String.fromCharCode(65 + index)
    const text = requiredString(item.text, 'Teks pilihan')
    return { key, text }
  })

  if (new Set(options.map((o) => o.key)).size !== options.length) {
    throw new HttpError(400, 'Kode pilihan jawaban harus unik')
  }
  return options
}

// Rangkuman kuis untuk daftar kelas.
router.get(
  '/classes/:classId/quizzes',
  asyncHandler(async (req, res) => {
    const cls = await getClass(req.params.classId)
    const profile = req.profile!
    ensureAccess(cls, profile)

    let query = supabaseAdmin
      .from('quizzes')
      .select(QUIZ_FIELDS)
      .eq('class_id', cls.id)
      .order('created_at', { ascending: false })
    if (profile.role === 'STUDENT') query = query.eq('is_published', true)

    const { data: quizzes, error } = await query
    if (error) throw new HttpError(500, 'Gagal mengambil kuis')
    const rows = (quizzes ?? []) as QuizRow[]

    const questionCounts = new Map<string, number>()
    const attempts = new Map<string, { score: number | null; max_score: number | null; status: string }>()
    if (rows.length > 0) {
      const ids = rows.map((q) => q.id)
      const { data: questions } = await supabaseAdmin
        .from('quiz_questions')
        .select('quiz_id')
        .in('quiz_id', ids)
      for (const q of questions ?? []) {
        const key = q.quiz_id as string
        questionCounts.set(key, (questionCounts.get(key) ?? 0) + 1)
      }

      const { data: own } = await supabaseAdmin
        .from('quiz_attempts')
        .select('quiz_id, score, max_score, status')
        .in('quiz_id', ids)
        .eq('student_id', profile.id)
      for (const a of own ?? []) {
        attempts.set(a.quiz_id as string, {
          score: a.score as number | null,
          max_score: a.max_score as number | null,
          status: a.status as string,
        })
      }
    }

    return res.json({
      quizzes: rows.map((q) => ({
        ...q,
        questionCount: questionCounts.get(q.id) ?? 0,
        attempt: attempts.get(q.id) ?? null,
      })),
    })
  }),
)

router.post(
  '/classes/:classId/quizzes',
  asyncHandler(async (req, res) => {
    const cls = await getClass(req.params.classId)
    ensureManage(cls, req.profile!)

    const title = requiredString(req.body?.title, 'Judul kuis')
    const { data, error } = await supabaseAdmin
      .from('quizzes')
      .insert({
        class_id: cls.id,
        module_id: optionalString(req.body?.module_id),
        title,
        description: optionalString(req.body?.description),
        due_at: optionalString(req.body?.due_at),
        created_by: req.profile!.id,
      })
      .select(QUIZ_FIELDS)
      .single()

    if (error) throw new HttpError(400, 'Gagal membuat kuis')
    return res.status(201).json({ quiz: data as QuizRow })
  }),
)

router.patch(
  '/quizzes/:id',
  asyncHandler(async (req, res) => {
    const { quiz, cls } = await classOfQuiz(req.params.id)
    ensureManage(cls, req.profile!)

    const patch: Record<string, unknown> = {}
    if (req.body?.title !== undefined) patch.title = requiredString(req.body.title, 'Judul kuis')
    if (req.body?.description !== undefined) patch.description = optionalString(req.body.description)
    if (req.body?.due_at !== undefined) patch.due_at = optionalString(req.body.due_at)
    if (req.body?.is_published !== undefined) patch.is_published = Boolean(req.body.is_published)
    if (Object.keys(patch).length === 0) throw new HttpError(400, 'Tidak ada perubahan')
    patch.updated_at = new Date().toISOString()

    const { data, error } = await supabaseAdmin
      .from('quizzes')
      .update(patch)
      .eq('id', quiz.id)
      .select(QUIZ_FIELDS)
      .single()

    if (error) throw new HttpError(400, 'Gagal memperbarui kuis')
    return res.json({ quiz: data as QuizRow })
  }),
)

router.delete(
  '/quizzes/:id',
  asyncHandler(async (req, res) => {
    const { quiz, cls } = await classOfQuiz(req.params.id)
    ensureManage(cls, req.profile!)

    const { error } = await supabaseAdmin.from('quizzes').delete().eq('id', quiz.id)
    if (error) throw new HttpError(400, 'Gagal menghapus kuis')
    return res.status(204).send()
  }),
)

// Detail kuis. Kunci jawaban hanya untuk staf; peserta tidak pernah menerimanya.
router.get(
  '/quizzes/:id',
  asyncHandler(async (req, res) => {
    const { quiz, cls } = await classOfQuiz(req.params.id)
    const profile = req.profile! as Profile
    ensureAccess(cls, profile)
    if (profile.role === 'STUDENT' && !quiz.is_published) {
      throw new HttpError(403, 'Kuis belum dibuka')
    }

    const questions = await questionsOf(quiz.id)

    if (profile.role === 'STUDENT') {
      const { data: attempt } = await supabaseAdmin
        .from('quiz_attempts')
        .select('id, answers, score, max_score, status, submitted_at')
        .eq('quiz_id', quiz.id)
        .eq('student_id', profile.id)
        .maybeSingle()

      return res.json({
        quiz,
        class: cls,
        questions: questions.map((q) => ({
          id: q.id,
          question: q.question,
          options: q.options,
          points: q.points,
        })),
        attempt: attempt ?? null,
      })
    }

    const { data: keys } = await supabaseAdmin
      .from('quiz_answer_keys')
      .select('question_id, correct_option')
      .in('question_id', questions.map((q) => q.id))
    const keyMap = new Map((keys ?? []).map((k) => [k.question_id as string, k.correct_option as string]))

    return res.json({
      quiz,
      class: cls,
      questions: questions.map((q) => ({ ...q, correct_option: keyMap.get(q.id) ?? null })),
    })
  }),
)

router.post(
  '/quizzes/:id/questions',
  asyncHandler(async (req, res) => {
    const { quiz, cls } = await classOfQuiz(req.params.id)
    ensureManage(cls, req.profile!)

    const question = requiredString(req.body?.question, 'Pertanyaan')
    const options = parseOptions(req.body?.options)
    const correct = requiredString(req.body?.correct_option, 'Kunci jawaban').toUpperCase()
    if (!options.some((o) => o.key === correct)) {
      throw new HttpError(400, 'Kunci jawaban harus salah satu kode pilihan')
    }
    const points = Number(req.body?.points ?? 1)
    if (!Number.isFinite(points) || points <= 0) throw new HttpError(400, 'Poin harus lebih dari 0')

    const { data: existing } = await supabaseAdmin
      .from('quiz_questions')
      .select('position')
      .eq('quiz_id', quiz.id)
    const position = (existing ?? []).reduce((max, row) => Math.max(max, row.position as number), -1) + 1

    const { data, error } = await supabaseAdmin
      .from('quiz_questions')
      .insert({ quiz_id: quiz.id, question, options, position, points })
      .select('id, quiz_id, question, options, position, points')
      .single()

    if (error) throw new HttpError(400, 'Gagal menyimpan soal')

    const { error: keyError } = await supabaseAdmin
      .from('quiz_answer_keys')
      .insert({ question_id: data.id, correct_option: correct })

    if (keyError) {
      await supabaseAdmin.from('quiz_questions').delete().eq('id', data.id)
      throw new HttpError(400, 'Gagal menyimpan kunci jawaban')
    }

    return res.status(201).json({ question: data as QuestionRow, correct_option: correct })
  }),
)

router.delete(
  '/questions/:id',
  asyncHandler(async (req, res) => {
    const { data: question, error } = await supabaseAdmin
      .from('quiz_questions')
      .select('id, quiz_id')
      .eq('id', req.params.id)
      .maybeSingle()

    if (error) throw new HttpError(500, 'Gagal mengambil soal')
    if (!question) throw new HttpError(404, 'Soal tidak ditemukan')

    const { cls } = await classOfQuiz(question.quiz_id as string)
    ensureManage(cls, req.profile!)

    const { error: deleteError } = await supabaseAdmin
      .from('quiz_questions')
      .delete()
      .eq('id', question.id)
    if (deleteError) throw new HttpError(400, 'Gagal menghapus soal')
    return res.status(204).send()
  }),
)

// Peserta mengumpulkan jawaban; backend menilai otomatis sekali.
router.post(
  '/quizzes/:id/attempt',
  asyncHandler(async (req, res) => {
    const { quiz, cls } = await classOfQuiz(req.params.id)
    const profile = req.profile! as Profile
    if (profile.role !== 'STUDENT') throw new HttpError(403, 'Hanya peserta yang mengerjakan kuis')
    ensureAccess(cls, profile)
    if (!quiz.is_published) throw new HttpError(403, 'Kuis belum dibuka')

    const { data: existing } = await supabaseAdmin
      .from('quiz_attempts')
      .select('id')
      .eq('quiz_id', quiz.id)
      .eq('student_id', profile.id)
      .maybeSingle()

    if (existing) throw new HttpError(400, 'Kuis hanya bisa dikerjakan sekali')

    const questions = await questionsOf(quiz.id)
    if (questions.length === 0) throw new HttpError(400, 'Kuis belum punya soal')

    const answers = (req.body?.answers ?? {}) as Record<string, unknown>
    const { data: keys, error: keyError } = await supabaseAdmin
      .from('quiz_answer_keys')
      .select('question_id, correct_option')
      .in('question_id', questions.map((q) => q.id))

    if (keyError) throw new HttpError(500, 'Gagal menilai kuis')
    const keyMap = new Map((keys ?? []).map((k) => [k.question_id as string, k.correct_option as string]))

    let score = 0
    let maxScore = 0
    for (const q of questions) {
      maxScore += Number(q.points)
      const given = typeof answers[q.id] === 'string' ? (answers[q.id] as string).toUpperCase() : null
      if (given && given === keyMap.get(q.id)) score += Number(q.points)
    }

    const { data, error } = await supabaseAdmin
      .from('quiz_attempts')
      .insert({
        quiz_id: quiz.id,
        student_id: profile.id,
        answers,
        score,
        max_score: maxScore,
        status: 'SUBMITTED',
        submitted_at: new Date().toISOString(),
      })
      .select('id, score, max_score, status, submitted_at')
      .single()

    if (error) throw new HttpError(400, 'Gagal mengumpulkan kuis')
    return res.status(201).json({ attempt: data })
  }),
)

// Staf: daftar hasil kuis seluruh peserta.
router.get(
  '/quizzes/:id/results',
  asyncHandler(async (req, res) => {
    const { quiz, cls } = await classOfQuiz(req.params.id)
    const profile = req.profile!
    ensureAccess(cls, profile)
    if (profile.role === 'STUDENT') throw new HttpError(403, 'Akses ditolak')

    const { data: attempts, error } = await supabaseAdmin
      .from('quiz_attempts')
      .select('id, student_id, score, max_score, status, submitted_at')
      .eq('quiz_id', quiz.id)
      .order('submitted_at', { ascending: true })

    if (error) throw new HttpError(500, 'Gagal mengambil hasil')

    const ids = [...new Set((attempts ?? []).map((a) => a.student_id as string))]
    const { data: profiles } = ids.length
      ? await supabaseAdmin.from('profiles').select('id, full_name, email').in('id', ids)
      : { data: [] }
    const names = new Map((profiles ?? []).map((p) => [p.id as string, p]))

    return res.json({
      quiz,
      results: (attempts ?? []).map((a) => ({
        ...a,
        student_name: names.get(a.student_id as string)?.full_name ?? '—',
        student_email: names.get(a.student_id as string)?.email ?? '—',
      })),
    })
  }),
)

export default router
