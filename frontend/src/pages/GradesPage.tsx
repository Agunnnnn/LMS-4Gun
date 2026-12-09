import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import Shell from '../components/Shell'
import { useAuth } from '../contexts/AuthContext'
import { api } from '../lib/api'
import type { ClassRow, ProgressItem } from '../lib/types'

interface Grades {
  class: ClassRow
  students: { id: string; full_name: string; email: string }[]
  assignments: { id: string; title: string }[]
  quizzes: { id: string; title: string; is_published: boolean }[]
  assignmentScores: { assignment_id: string; student_id: string; score: number | null; status: string }[]
  quizScores: { quiz_id: string; student_id: string; score: number | null; max_score: number | null }[]
}

export default function GradesPage() {
  const { id } = useParams<{ id: string }>()
  const { profile } = useAuth()

  const [data, setData] = useState<Grades | null>(null)
  const [progress, setProgress] = useState<ProgressItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    if (!id) return
    setLoading(true)
    setError('')
    try {
      const [grades, prog] = await Promise.all([
        api<Grades>(`/api/classes/${id}/grades`),
        api<{ items: ProgressItem[] }>(`/api/classes/${id}/progress`),
      ])
      setData(grades)
      setProgress(prog.items)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat rekap nilai')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    void load()
  }, [load])

  if (profile?.role === 'STUDENT') {
    return (
      <Shell>
        <p className="text-muted">Halaman ini hanya untuk pengajar dan admin.</p>
      </Shell>
    )
  }

  function assignmentScore(studentId: string, assignmentId: string): number | null {
    const row = data?.assignmentScores.find(
      (s) => s.student_id === studentId && s.assignment_id === assignmentId,
    )
    return row && row.status === 'GRADED' ? row.score : null
  }

  function quizScore(studentId: string, quizId: string): { score: number; max: number } | null {
    const row = data?.quizScores.find(
      (s) => s.student_id === studentId && s.quiz_id === quizId,
    )
    return row ? { score: row.score ?? 0, max: row.max_score ?? 0 } : null
  }

  function average(studentId: string): string {
    if (!data) return '—'
    const values: number[] = []
    for (const a of data.assignments) {
      const score = assignmentScore(studentId, a.id)
      if (score !== null) values.push(score)
    }
    for (const q of data.quizzes) {
      const quiz = quizScore(studentId, q.id)
      if (quiz && quiz.max > 0) values.push((quiz.score / quiz.max) * 100)
    }
    if (values.length === 0) return '—'
    return (values.reduce((a, b) => a + b, 0) / values.length).toFixed(1)
  }

  return (
    <Shell>
      <Link
        to={data ? `/classes/${data.class.id}` : '/'}
        className="mb-4 inline-block text-sm font-medium text-primary"
      >
        ← Kembali ke kelas
      </Link>

      {error && <p className="mb-4 text-sm font-medium text-danger">{error}</p>}

      {loading ? (
        <p className="text-muted">Memuat…</p>
      ) : !data ? (
        <p className="text-muted">Kelas tidak ditemukan.</p>
      ) : (
        <div className="space-y-5">
          <section className="rounded-lg bg-surface p-5 shadow-soft">
            <h1 className="text-2xl font-extrabold">Rekap nilai</h1>
            <p className="mt-1 text-sm text-muted">{data.class.name}</p>
          </section>

          <section className="rounded-lg bg-surface p-5 shadow-soft">
            {data.students.length === 0 ? (
              <p className="text-sm text-muted">Belum ada peserta di rombel ini.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-left">
                      <th className="whitespace-nowrap py-2 pr-3 font-semibold">Peserta</th>
                      {data.assignments.map((a) => (
                        <th key={a.id} className="whitespace-nowrap py-2 pr-3 font-semibold">
                          📝 {a.title}
                        </th>
                      ))}
                      {data.quizzes.map((q) => (
                        <th key={q.id} className="whitespace-nowrap py-2 pr-3 font-semibold">
                          🎯 {q.title}
                        </th>
                      ))}
                      <th className="whitespace-nowrap py-2 pr-3 font-semibold">Rata-rata</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.students.map((student) => (
                      <tr key={student.id} className="border-b border-slate-100">
                        <td className="whitespace-nowrap py-2 pr-3 font-medium">
                          {student.full_name || student.email}
                        </td>
                        {data.assignments.map((a) => {
                          const score = assignmentScore(student.id, a.id)
                          return (
                            <td key={a.id} className="py-2 pr-3">
                              {score === null ? <span className="text-muted">—</span> : score}
                            </td>
                          )
                        })}
                        {data.quizzes.map((q) => {
                          const quiz = quizScore(student.id, q.id)
                          return (
                            <td key={q.id} className="py-2 pr-3">
                              {quiz ? (
                                `${quiz.score}/${quiz.max}`
                              ) : (
                                <span className="text-muted">—</span>
                              )}
                            </td>
                          )
                        })}
                        <td className="py-2 pr-3 font-semibold text-primary">
                          {average(student.id)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="mt-3 text-xs text-muted">
              Tugas tampil setelah dinilai. Kuis tampil setelah dikerjakan. Rata-rata memakai skala 0–100.
            </p>
          </section>

          <section className="rounded-lg bg-surface p-5 shadow-soft">
            <h2 className="font-heading text-lg font-bold">Progres belajar</h2>
            {progress.length === 0 ? (
              <p className="mt-3 text-sm text-muted">Belum ada peserta di rombel ini.</p>
            ) : (
              <ul className="mt-3 space-y-3">
                {progress.map((item) => (
                  <li key={item.student_id}>
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <p className="font-medium">{item.full_name || item.student_id}</p>
                      <p className="font-semibold text-primary">{item.percent}%</p>
                    </div>
                    <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${item.percent}%` }}
                      />
                    </div>
                    <p className="mt-1 text-xs text-muted">
                      Materi {item.materials_done}/{item.materials_total} · Tugas{' '}
                      {item.assignments_done}/{item.assignments_total} · Kuis{' '}
                      {item.quizzes_done}/{item.quizzes_total}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </Shell>
  )
}
