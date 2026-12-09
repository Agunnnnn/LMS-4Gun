import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import Shell from '../components/Shell'
import { useAuth } from '../contexts/AuthContext'
import { api } from '../lib/api'
import { attendanceStatusLabel, classGroupLabel, submissionStatusLabel, type AssignmentSummary, type AttendanceSessionSummary, type ClassRow, type Member, type ModuleRow, type ProgressItem, type QuizSummary } from '../lib/types'

const inputClass =
  'w-full rounded-md border border-slate-300 bg-surface px-3 py-2 text-base outline-none focus:border-primary'
const secondaryBtn =
  'min-h-11 rounded-md border border-slate-300 bg-surface px-4 py-2 font-medium disabled:opacity-60'

export default function ClassDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { profile } = useAuth()

  const [cls, setCls] = useState<ClassRow | null>(null)
  const [members, setMembers] = useState<Member[]>([])
  const [modules, setModules] = useState<ModuleRow[]>([])
  const [modTitle, setModTitle] = useState('')
  const [modDesc, setModDesc] = useState('')
  const [assignments, setAssignments] = useState<AssignmentSummary[]>([])
  const [quizzes, setQuizzes] = useState<QuizSummary[]>([])
  const [asgTitle, setAsgTitle] = useState('')
  const [asgInstructions, setAsgInstructions] = useState('')
  const [asgDue, setAsgDue] = useState('')
  const [quizTitle, setQuizTitle] = useState('')
  const [sessions, setSessions] = useState<AttendanceSessionSummary[]>([])
  const [attTitle, setAttTitle] = useState('')
  const [attStart, setAttStart] = useState('')
  const [attEnd, setAttEnd] = useState('')
  const [myProgress, setMyProgress] = useState<ProgressItem | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    if (!id) return
    setLoading(true)
    setError('')
    try {
      const result = await api<{ class: ClassRow }>(`/api/classes/${id}`)
      setCls(result.class)

      const moduleResult = await api<{ modules: ModuleRow[] }>(`/api/classes/${id}/modules`)
      setModules(moduleResult.modules)

      const [assignmentResult, quizResult] = await Promise.all([
        api<{ assignments: AssignmentSummary[] }>(`/api/classes/${id}/assignments`),
        api<{ quizzes: QuizSummary[] }>(`/api/classes/${id}/quizzes`),
      ])
      setAssignments(assignmentResult.assignments)
      setQuizzes(quizResult.quizzes)

      const sessionResult = await api<{ sessions: AttendanceSessionSummary[] }>(
        `/api/classes/${id}/attendance-sessions`,
      )
      setSessions(sessionResult.sessions)

      if (profile?.role === 'STUDENT') {
        const progressResult = await api<{ items: ProgressItem[] }>(`/api/classes/${id}/progress`)
        setMyProgress(progressResult.items[0] ?? null)
      }

      const canManage =
        profile?.role === 'ADMIN' || result.class.teacher_id === profile?.id
      if (canManage) {
        const memberResult = await api<{ members: Member[] }>(`/api/classes/${id}/members`)
        setMembers(memberResult.members)
      } else {
        setMembers([])
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat kelas')
    } finally {
      setLoading(false)
    }
  }, [id, profile])

  useEffect(() => {
    void load()
  }, [load])

  const isAdmin = profile?.role === 'ADMIN'
  const canManage = Boolean(cls) && (isAdmin || cls?.teacher_id === profile?.id)

  async function createModule(event: FormEvent) {
    event.preventDefault()
    if (!cls) return
    setBusy(true)
    setError('')
    try {
      await api(`/api/classes/${cls.id}/modules`, {
        method: 'POST',
        body: JSON.stringify({ title: modTitle, description: modDesc }),
      })
      setModTitle('')
      setModDesc('')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat modul')
    } finally {
      setBusy(false)
    }
  }

  async function deleteModule(id: string, title: string) {
    if (!confirm(`Hapus modul "${title}"? Materi di dalamnya ikut terhapus.`)) return
    setBusy(true)
    try {
      await api(`/api/modules/${id}`, { method: 'DELETE' })
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus modul')
    } finally {
      setBusy(false)
    }
  }

  async function moveModule(index: number, direction: -1 | 1) {
    if (!cls) return
    const target = index + direction
    if (target < 0 || target >= modules.length) return
    const next = [...modules]
    ;[next[index], next[target]] = [next[target], next[index]]
    setModules(next)
    setBusy(true)
    try {
      await api(`/api/classes/${cls.id}/modules/order`, {
        method: 'PATCH',
        body: JSON.stringify({ ids: next.map((m) => m.id) }),
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengubah urutan modul')
      await load()
    } finally {
      setBusy(false)
    }
  }

  async function createAssignment(event: FormEvent) {
    event.preventDefault()
    if (!cls) return
    setBusy(true)
    setError('')
    try {
      await api(`/api/classes/${cls.id}/assignments`, {
        method: 'POST',
        body: JSON.stringify({
          title: asgTitle,
          instructions: asgInstructions,
          due_at: asgDue ? new Date(asgDue).toISOString() : null,
        }),
      })
      setAsgTitle('')
      setAsgInstructions('')
      setAsgDue('')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat tugas')
    } finally {
      setBusy(false)
    }
  }

  async function createQuiz(event: FormEvent) {
    event.preventDefault()
    if (!cls) return
    setBusy(true)
    setError('')
    try {
      await api(`/api/classes/${cls.id}/quizzes`, {
        method: 'POST',
        body: JSON.stringify({ title: quizTitle }),
      })
      setQuizTitle('')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat kuis')
    } finally {
      setBusy(false)
    }
  }

  async function deleteAssignment(id: string, title: string) {
    if (!confirm(`Hapus tugas "${title}"? Jawaban peserta ikut terhapus.`)) return
    setBusy(true)
    try {
      await api(`/api/assignments/${id}`, { method: 'DELETE' })
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus tugas')
    } finally {
      setBusy(false)
    }
  }

  async function deleteQuiz(id: string, title: string) {
    if (!confirm(`Hapus kuis "${title}"? Soal dan hasil peserta ikut terhapus.`)) return
    setBusy(true)
    try {
      await api(`/api/quizzes/${id}`, { method: 'DELETE' })
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus kuis')
    } finally {
      setBusy(false)
    }
  }

  async function createAttendance(event: FormEvent) {
    event.preventDefault()
    if (!cls) return
    setBusy(true)
    setError('')
    try {
      await api(`/api/classes/${cls.id}/attendance-sessions`, {
        method: 'POST',
        body: JSON.stringify({
          title: attTitle,
          start_at: new Date(attStart).toISOString(),
          end_at: new Date(attEnd).toISOString(),
        }),
      })
      setAttTitle('')
      setAttStart('')
      setAttEnd('')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat sesi absensi')
    } finally {
      setBusy(false)
    }
  }

  async function deleteSession(id: string, title: string) {
    if (!confirm(`Hapus sesi absensi "${title}"? Catatan kehadiran ikut terhapus.`)) return
    setBusy(true)
    try {
      await api(`/api/attendance-sessions/${id}`, { method: 'DELETE' })
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus sesi absensi')
    } finally {
      setBusy(false)
    }
  }

  async function toggleArchive() {
    if (!cls) return
    const message = cls.is_archived
      ? 'Aktifkan kembali kelas ini? Kelas akan tampil lagi untuk siswa.'
      : 'Arsipkan kelas ini? Kelas disembunyikan dari siswa dan menjadi hanya-baca.'
    if (!confirm(message)) return
    setBusy(true)
    try {
      const result = await api<{ class: ClassRow }>(`/api/classes/${cls.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_archived: !cls.is_archived }),
      })
      setCls(result.class)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengubah status kelas')
    } finally {
      setBusy(false)
    }
  }

  async function deleteClass() {
    if (!cls) return
    if (!confirm('Hapus kelas ini? Modul, tugas, dan data terkait akan ikut terhapus.')) return
    setBusy(true)
    try {
      await api(`/api/classes/${cls.id}`, { method: 'DELETE' })
      navigate('/')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus kelas')
      setBusy(false)
    }
  }

  return (
    <Shell>
      <Link to="/" className="mb-4 inline-block text-sm font-medium text-primary">
        ← Kembali ke daftar kelas
      </Link>

      {error && <p className="mb-4 text-sm font-medium text-danger">{error}</p>}

      {loading ? (
        <p className="text-muted">Memuat…</p>
      ) : !cls ? (
        <p className="text-muted">Kelas tidak ditemukan.</p>
      ) : (
        <div className="space-y-5">
          <section className="rounded-lg bg-surface p-5 shadow-soft">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-extrabold">{cls.name}</h1>
              {cls.is_archived && (
                <span className="rounded-full bg-danger/10 px-3 py-1 text-xs font-medium text-danger">
                  Arsip
                </span>
              )}
            </div>
            <p className="mt-1 text-sm font-medium text-primary">
              {classGroupLabel(cls.target_class_group)}
            </p>
            {(cls.period_start || cls.period_end) && (
              <p className="mt-1 text-sm text-muted">
                {cls.period_start ?? '—'} s/d {cls.period_end ?? '—'}
              </p>
            )}
            {cls.description && <p className="mt-2 text-muted">{cls.description}</p>}
            {canManage && (
              <Link
                to={`/classes/${cls.id}/grades`}
                className="mt-3 inline-block text-sm font-medium text-primary"
              >
                📊 Rekap nilai →
              </Link>
            )}
          </section>

          {profile?.role === 'STUDENT' && myProgress && (
            <section className="rounded-lg bg-surface p-5 shadow-soft">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-heading text-lg font-bold">Progres belajarmu</h2>
                <span className="font-heading text-xl font-extrabold text-primary">
                  {myProgress.percent}%
                </span>
              </div>
              <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${myProgress.percent}%` }}
                />
              </div>
              <ul className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                <li className="rounded-md bg-slate-50 p-2">
                  <p className="font-semibold">
                    {myProgress.materials_done}/{myProgress.materials_total}
                  </p>
                  <p className="text-muted">Materi</p>
                </li>
                <li className="rounded-md bg-slate-50 p-2">
                  <p className="font-semibold">
                    {myProgress.assignments_done}/{myProgress.assignments_total}
                  </p>
                  <p className="text-muted">Tugas</p>
                </li>
                <li className="rounded-md bg-slate-50 p-2">
                  <p className="font-semibold">
                    {myProgress.quizzes_done}/{myProgress.quizzes_total}
                  </p>
                  <p className="text-muted">Kuis</p>
                </li>
              </ul>
            </section>
          )}

          <section className="rounded-lg bg-surface p-5 shadow-soft">
            <h2 className="font-heading text-lg font-bold">Modul pembelajaran</h2>

            {canManage && (
              <form onSubmit={createModule} className="mt-3 space-y-2">
                <input
                  className={inputClass}
                  placeholder="Judul modul (mis. Bab 1: Pecahan)"
                  required
                  value={modTitle}
                  onChange={(e) => setModTitle(e.target.value)}
                />
                <textarea
                  className={inputClass}
                  rows={2}
                  placeholder="Deskripsi singkat (opsional)"
                  value={modDesc}
                  onChange={(e) => setModDesc(e.target.value)}
                />
                <button type="submit" disabled={busy} className={secondaryBtn}>
                  {busy ? 'Menyimpan…' : '+ Tambah modul'}
                </button>
              </form>
            )}

            {modules.length === 0 ? (
              <p className="mt-4 text-sm text-muted">Belum ada modul.</p>
            ) : (
              <ol className="mt-4 space-y-2">
                {modules.map((mod, index) => (
                  <li key={mod.id} className="rounded-md border border-slate-200 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <Link to={`/modules/${mod.id}`} className="flex-1">
                        <p className="font-medium">
                          {index + 1}. {mod.title}
                        </p>
                        <p className="text-xs text-muted">
                          {mod.materials.length} materi
                          {profile?.role === 'STUDENT' &&
                            mod.materials.length > 0 &&
                            ` · ${mod.materials.filter((m) => m.completed).length} selesai`}
                        </p>
                      </Link>
                      {canManage && (
                        <div className="flex gap-1">
                          <button
                            type="button"
                            disabled={busy || index === 0}
                            onClick={() => void moveModule(index, -1)}
                            className="min-h-9 rounded-md border border-slate-300 px-2 text-sm disabled:opacity-30"
                            aria-label="Naikkan modul"
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            disabled={busy || index === modules.length - 1}
                            onClick={() => void moveModule(index, 1)}
                            className="min-h-9 rounded-md border border-slate-300 px-2 text-sm disabled:opacity-30"
                            aria-label="Turunkan modul"
                          >
                            ↓
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void deleteModule(mod.id, mod.title)}
                            className="min-h-9 rounded-md border border-danger/40 px-2 text-sm text-danger"
                            aria-label="Hapus modul"
                          >
                            Hapus
                          </button>
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section className="rounded-lg bg-surface p-5 shadow-soft">
            <h2 className="font-heading text-lg font-bold">Tugas</h2>

            {canManage && (
              <form onSubmit={createAssignment} className="mt-3 space-y-2">
                <input
                  className={inputClass}
                  required
                  placeholder="Judul tugas"
                  value={asgTitle}
                  onChange={(e) => setAsgTitle(e.target.value)}
                />
                <textarea
                  className={inputClass}
                  rows={2}
                  placeholder="Instruksi (opsional)"
                  value={asgInstructions}
                  onChange={(e) => setAsgInstructions(e.target.value)}
                />
                <label className="block text-sm font-medium">
                  Tenggat (opsional)
                  <input
                    className={inputClass}
                    type="datetime-local"
                    value={asgDue}
                    onChange={(e) => setAsgDue(e.target.value)}
                  />
                </label>
                <button type="submit" disabled={busy} className={secondaryBtn}>
                  {busy ? 'Menyimpan…' : '+ Tambah tugas'}
                </button>
              </form>
            )}

            {assignments.length === 0 ? (
              <p className="mt-4 text-sm text-muted">Belum ada tugas.</p>
            ) : (
              <ul className="mt-4 space-y-2">
                {assignments.map((assignment) => (
                  <li key={assignment.id} className="rounded-md border border-slate-200 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <Link to={`/assignments/${assignment.id}`} className="flex-1">
                        <p className="font-medium">{assignment.title}</p>
                        <p className="text-xs text-muted">
                          {assignment.due_at
                            ? `Tenggat ${new Date(assignment.due_at).toLocaleString('id-ID')}`
                            : 'Tanpa tenggat'}
                          {profile?.role === 'STUDENT'
                            ? assignment.submission
                              ? ` · ${submissionStatusLabel(assignment.submission.status)}`
                              : ' · Belum dikumpulkan'
                            : ` · ${assignment.submissionCount} kiriman`}
                        </p>
                      </Link>
                      {canManage && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void deleteAssignment(assignment.id, assignment.title)}
                          className="min-h-9 rounded-md border border-danger/40 px-2 text-sm text-danger"
                        >
                          Hapus
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-lg bg-surface p-5 shadow-soft">
            <h2 className="font-heading text-lg font-bold">Kuis</h2>

            {canManage && (
              <form onSubmit={createQuiz} className="mt-3 space-y-2">
                <input
                  className={inputClass}
                  required
                  placeholder="Judul kuis"
                  value={quizTitle}
                  onChange={(e) => setQuizTitle(e.target.value)}
                />
                <button type="submit" disabled={busy} className={secondaryBtn}>
                  {busy ? 'Menyimpan…' : '+ Tambah kuis'}
                </button>
              </form>
            )}

            {quizzes.length === 0 ? (
              <p className="mt-4 text-sm text-muted">Belum ada kuis.</p>
            ) : (
              <ul className="mt-4 space-y-2">
                {quizzes.map((quiz) => (
                  <li key={quiz.id} className="rounded-md border border-slate-200 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <Link to={`/quizzes/${quiz.id}`} className="flex-1">
                        <p className="font-medium">
                          {quiz.title}
                          {!quiz.is_published && (
                            <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-muted">
                              Draf
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-muted">
                          {quiz.questionCount} soal
                          {profile?.role === 'STUDENT'
                            ? quiz.attempt
                              ? ` · Nilai ${quiz.attempt.score ?? 0}/${quiz.attempt.max_score ?? 0}`
                              : ' · Belum dikerjakan'
                            : quiz.is_published
                              ? ' · Dibuka'
                              : ' · Belum dibuka'}
                        </p>
                      </Link>
                      {canManage && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void deleteQuiz(quiz.id, quiz.title)}
                          className="min-h-9 rounded-md border border-danger/40 px-2 text-sm text-danger"
                        >
                          Hapus
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-lg bg-surface p-5 shadow-soft">
            <h2 className="font-heading text-lg font-bold">Absensi</h2>

            {canManage && (
              <form onSubmit={createAttendance} className="mt-3 space-y-2">
                <input
                  className={inputClass}
                  required
                  placeholder="Judul sesi (mis. Absensi Senin)"
                  value={attTitle}
                  onChange={(e) => setAttTitle(e.target.value)}
                />
                <label className="block text-sm font-medium">
                  Mulai
                  <input
                    className={inputClass}
                    type="datetime-local"
                    required
                    value={attStart}
                    onChange={(e) => setAttStart(e.target.value)}
                  />
                </label>
                <label className="block text-sm font-medium">
                  Selesai
                  <input
                    className={inputClass}
                    type="datetime-local"
                    required
                    value={attEnd}
                    onChange={(e) => setAttEnd(e.target.value)}
                  />
                </label>
                <button type="submit" disabled={busy} className={secondaryBtn}>
                  {busy ? 'Menyimpan…' : '+ Buka sesi absensi'}
                </button>
              </form>
            )}

            {sessions.length === 0 ? (
              <p className="mt-4 text-sm text-muted">Belum ada sesi absensi.</p>
            ) : (
              <ul className="mt-4 space-y-2">
                {sessions.map((item) => (
                  <li key={item.id} className="rounded-md border border-slate-200 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <Link to={`/attendance/${item.id}`} className="flex-1">
                        <p className="font-medium">
                          {item.title}
                          <span
                            className={`ml-2 rounded-full px-2 py-0.5 text-xs font-medium ${
                              item.is_open ? 'bg-success/10 text-success' : 'bg-slate-100 text-muted'
                            }`}
                          >
                            {item.is_open ? 'Dibuka' : 'Ditutup'}
                          </span>
                        </p>
                        <p className="text-xs text-muted">
                          {new Date(item.start_at).toLocaleString('id-ID')} s/d{' '}
                          {new Date(item.end_at).toLocaleString('id-ID')}
                          {profile?.role === 'STUDENT'
                            ? ` · ${attendanceStatusLabel(item.record?.status)}`
                            : ` · ${item.hadirCount} hadir`}
                        </p>
                      </Link>
                      {canManage && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void deleteSession(item.id, item.title)}
                          className="min-h-9 rounded-md border border-danger/40 px-2 text-sm text-danger"
                        >
                          Hapus
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {canManage && (
            <section className="rounded-lg bg-surface p-5 shadow-soft">
              <h2 className="font-heading text-lg font-bold">
                Anggota otomatis ({members.length})
              </h2>
              <p className="mt-1 text-sm text-muted">
                Daftar siswa mengikuti rombel {classGroupLabel(cls.target_class_group)}.
                Ubah rombel siswa lewat menu Kelola Akun.
              </p>
              {members.length === 0 ? (
                <p className="mt-4 text-sm text-muted">Belum ada siswa di rombel ini.</p>
              ) : (
                <ul className="mt-4 divide-y divide-slate-100">
                  {members.map((member) => (
                    <li key={member.user_id} className="flex items-center justify-between gap-3 py-2">
                      <div>
                        <p className="font-medium">{member.full_name || '(tanpa nama)'}</p>
                        <p className="text-sm text-muted">
                          {member.email}
                          {!member.is_active && ' · nonaktif'}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {!canManage && (
            <p className="rounded-lg bg-surface p-4 text-sm text-muted shadow-soft">
              Kamu terdaftar di kelas ini.
            </p>
          )}

          {isAdmin && (
            <section className="rounded-lg bg-surface p-5 shadow-soft">
              <h2 className="font-heading text-lg font-bold">Pengaturan kelas</h2>
              <button
                type="button"
                disabled={busy}
                onClick={() => void toggleArchive()}
                className={`${secondaryBtn} mt-3`}
              >
                {cls.is_archived ? 'Aktifkan kembali kelas' : 'Arsipkan kelas'}
              </button>
            </section>
          )}

          {isAdmin && (
            <section className="rounded-lg border border-danger/30 bg-danger/5 p-5">
              <h2 className="font-heading text-lg font-bold text-danger">Hapus kelas</h2>
              <p className="mt-1 text-sm text-muted">
                Tindakan ini permanen dan memerlukan konfirmasi. Pertimbangkan arsip.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => void deleteClass()}
                className="mt-3 min-h-11 rounded-md bg-danger px-4 py-2 font-semibold text-white disabled:opacity-60"
              >
                Hapus kelas
              </button>
            </section>
          )}


        </div>
      )}
    </Shell>
  )
}
