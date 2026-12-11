import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import Shell from '../components/Shell'
import { useAuth } from '../contexts/AuthContext'
import { api } from '../lib/api'
import type { ClassRow, QuizSummary } from '../lib/types'

const inputClass = 'input'
const primaryBtn = 'btn-primary'
const secondaryBtn = 'btn-secondary'

interface Question {
  id: string
  question: string
  options: { key: string; text: string }[]
  points: number
  correct_option?: string | null
}

interface ResultRow {
  id: string
  student_name: string
  student_email: string
  score: number | null
  max_score: number | null
  submitted_at: string
}

interface Detail {
  quiz: QuizSummary
  class: ClassRow
  questions: Question[]
  attempt?: { score: number | null; max_score: number | null; answers: Record<string, string> } | null
}

const OPTION_KEYS = ['A', 'B', 'C', 'D']

export default function QuizPage() {
  const { id } = useParams<{ id: string }>()
  const { profile } = useAuth()

  const [data, setData] = useState<Detail | null>(null)
  const [results, setResults] = useState<ResultRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const [question, setQuestion] = useState('')
  const [options, setOptions] = useState<string[]>(['', '', '', ''])
  const [correct, setCorrect] = useState('A')
  const [answers, setAnswers] = useState<Record<string, string>>({})

  const isStudent = profile?.role === 'STUDENT'

  const load = useCallback(async () => {
    if (!id) return
    setLoading(true)
    setError('')
    try {
      const result = await api<Detail>(`/api/quizzes/${id}`)
      setData(result)
      if (!isStudent) {
        const res = await api<{ results: ResultRow[] }>(`/api/quizzes/${id}/results`)
        setResults(res.results)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat kuis')
    } finally {
      setLoading(false)
    }
  }, [id, isStudent])

  useEffect(() => {
    void load()
  }, [load])

  const canManage =
    Boolean(data) &&
    (profile?.role === 'ADMIN' || data?.class.teacher_id === profile?.id)

  async function togglePublish() {
    if (!data) return
    setBusy(true)
    setError('')
    try {
      await api(`/api/quizzes/${data.quiz.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_published: !data.quiz.is_published }),
      })
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengubah status kuis')
    } finally {
      setBusy(false)
    }
  }

  async function addQuestion(event: FormEvent) {
    event.preventDefault()
    if (!data) return
    setBusy(true)
    setError('')
    try {
      await api(`/api/quizzes/${data.quiz.id}/questions`, {
        method: 'POST',
        body: JSON.stringify({
          question,
          options: OPTION_KEYS.map((key, index) => ({ key, text: options[index] })),
          correct_option: correct,
          points: 1,
        }),
      })
      setQuestion('')
      setOptions(['', '', '', ''])
      setCorrect('A')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menambah soal')
    } finally {
      setBusy(false)
    }
  }

  async function deleteQuestion(questionId: string) {
    if (!confirm('Hapus soal ini?')) return
    setBusy(true)
    try {
      await api(`/api/questions/${questionId}`, { method: 'DELETE' })
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus soal')
    } finally {
      setBusy(false)
    }
  }

  async function submitQuiz() {
    if (!data) return
    if (Object.keys(answers).length !== data.questions.length) {
      setError('Jawab semua soal dulu ya.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await api(`/api/quizzes/${data.quiz.id}/attempt`, {
        method: 'POST',
        body: JSON.stringify({ answers }),
      })
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengumpulkan kuis')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Shell>
      <Link
        to={data ? `/classes/${data.class.id}` : '/'}
        className="mb-4 inline-flex min-h-11 items-center text-sm font-medium text-primary"
      >
        ← Kembali ke kelas
      </Link>

      {error && <p className="mb-4 text-sm font-medium text-danger">{error}</p>}

      {loading ? (
        <p className="text-muted">Memuat…</p>
      ) : !data ? (
        <p className="text-muted">Kuis tidak ditemukan.</p>
      ) : (
        <div className="space-y-5">
          <section className="card">
            <div className="flex flex-wrap items-center gap-2">
              <p className="w-full text-sm font-medium text-primary">{data.class.name}</p>
              <h1 className="page-title">{data.quiz.title}</h1>
              {!data.quiz.is_published && (
                <span className="rounded-full bg-slate-100 px-3 py-1 text-sm font-medium text-muted">
                  Draf
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-muted">
              {data.questions.length} soal
              {data.quiz.due_at
                ? ` · Tenggat ${new Date(data.quiz.due_at).toLocaleString('id-ID')}`
                : ''}
            </p>
            {data.quiz.description && <p className="mt-2">{data.quiz.description}</p>}

            {canManage && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void togglePublish()}
                className={`${secondaryBtn} mt-3`}
              >
                {data.quiz.is_published ? 'Tutup kuis (jadikan draf)' : 'Buka kuis untuk peserta'}
              </button>
            )}
          </section>

          {isStudent && data.attempt && (
            <section className="rounded-lg bg-success/10 p-5">
              <p className="section-title text-success">Sudah dikerjakan 🎉</p>
              <p className="mt-1 text-xl font-extrabold">
                Nilai {data.attempt.score ?? 0} / {data.attempt.max_score ?? 0}
              </p>
            </section>
          )}

          <section className="card">
            <h2 className="section-title">Soal</h2>

            {data.questions.length === 0 ? (
              <p className="empty-state mt-3">❓ Belum ada soal. Tambahkan soal pertama di bawah.</p>
            ) : (
              <ol className="mt-3 space-y-4">
                {data.questions.map((q, index) => (
                  <li key={q.id} className="rounded-md border border-slate-200 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-medium">
                        {index + 1}. {q.question}
                      </p>
                      {canManage && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void deleteQuestion(q.id)}
                          className="btn-ghost-danger shrink-0"
                        >
                          Hapus
                        </button>
                      )}
                    </div>

                    {isStudent && !data.attempt ? (
                      <div className="mt-2 space-y-1">
                        {q.options.map((option) => {
                          const selected = answers[q.id] === option.key
                          return (
                            <label
                              key={option.key}
                              className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-md border p-3 text-base transition-colors ${
                                selected
                                  ? 'border-primary bg-primary/5 font-medium'
                                  : 'border-slate-200 hover:bg-slate-50'
                              }`}
                            >
                              <input
                                type="radio"
                                name={q.id}
                                className="h-5 w-5 accent-primary"
                                checked={selected}
                                onChange={() =>
                                  setAnswers((current) => ({ ...current, [q.id]: option.key }))
                                }
                              />
                              <span>
                                {option.key}. {option.text}
                              </span>
                            </label>
                          )
                        })}
                      </div>
                    ) : (
                      <ul className="mt-2 space-y-1 text-sm">
                        {q.options.map((option) => {
                          const chosen = data.attempt?.answers?.[q.id] === option.key
                          const isKey = canManage && q.correct_option === option.key
                          return (
                            <li
                              key={option.key}
                              className={
                                isKey
                                  ? 'font-medium text-success'
                                  : chosen
                                    ? 'font-medium text-primary'
                                    : 'text-muted'
                              }
                            >
                              {option.key}. {option.text}
                              {isKey && ' ✓'}
                              {chosen && !isKey && ' (jawabanmu)'}
                            </li>
                          )
                        })}
                      </ul>
                    )}
                  </li>
                ))}
              </ol>
            )}

            {isStudent && !data.attempt && data.questions.length > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void submitQuiz()}
                className={`${primaryBtn} mt-4`}
              >
                {busy ? 'Mengirim…' : 'Kumpulkan jawaban'}
              </button>
            )}
          </section>

          {canManage && (
            <section className="card">
              <h2 className="section-title">Tambah soal</h2>
              <form onSubmit={addQuestion} className="mt-3 space-y-2">
                <textarea
                  className={inputClass}
                  rows={2}
                  required
                  placeholder="Pertanyaan"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                />
                {OPTION_KEYS.map((key, index) => (
                  <input
                    key={key}
                    className={inputClass}
                    required
                    placeholder={`Pilihan ${key}`}
                    value={options[index]}
                    onChange={(e) =>
                      setOptions((current) =>
                        current.map((value, i) => (i === index ? e.target.value : value)),
                      )
                    }
                  />
                ))}
                <label className="block text-sm font-medium">
                  Jawaban benar
                  <select
                    className={inputClass}
                    value={correct}
                    onChange={(e) => setCorrect(e.target.value)}
                  >
                    {OPTION_KEYS.map((key) => (
                      <option key={key} value={key}>
                        {key}
                      </option>
                    ))}
                  </select>
                </label>
                <button type="submit" disabled={busy} className={primaryBtn}>
                  {busy ? 'Menyimpan…' : '+ Tambah soal'}
                </button>
              </form>
            </section>
          )}

          {canManage && (
            <section className="card">
              <h2 className="section-title">Hasil peserta ({results.length})</h2>
              {results.length === 0 ? (
                <p className="empty-state mt-3">📊 Belum ada yang mengerjakan.</p>
              ) : (
                <ul className="mt-3 divide-y divide-slate-100">
                  {results.map((row) => (
                    <li key={row.id} className="flex items-center justify-between gap-3 py-2">
                      <div>
                        <p className="font-medium">{row.student_name}</p>
                        <p className="text-sm text-muted">
                          {row.student_email} ·{' '}
                          {new Date(row.submitted_at).toLocaleString('id-ID')}
                        </p>
                      </div>
                      <p className="font-semibold text-primary">
                        {row.score ?? 0}/{row.max_score ?? 0}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </div>
      )}
    </Shell>
  )
}
