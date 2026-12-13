import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import Shell from '../components/Shell'
import { useAuth } from '../contexts/AuthContext'
import { api } from '../lib/api'
import { runViewTransition } from '../lib/viewTransition'
import { attendanceStatusLabel, classGroupLabel, GROUP_EMOJI, submissionStatusLabel, type AssignmentSummary, type AttendanceSessionSummary, type ClassRow, type Member, type ModuleRow, type ProgressItem, type QuizSummary } from '../lib/types'

const inputClass = 'input'
const secondaryBtn = 'btn-secondary'

interface Overview {
  class: ClassRow
  modules: ModuleRow[]
  assignments: AssignmentSummary[]
  quizzes: QuizSummary[]
  sessions: AttendanceSessionSummary[]
  members: Member[]
  progress: {
    materials_done: number
    materials_total: number
    assignments_done: number
    assignments_total: number
    quizzes_done: number
    quizzes_total: number
  } | null
}

type TabKey = 'modules' | 'assignments' | 'quizzes' | 'attendance' | 'members' | 'settings'

export default function ClassDetailPage() {
  const { id } = useParams<{ id: string }>()
  const location = useLocation()
  const navigate = useNavigate()
  const { profile } = useAuth()
  const preview = (location.state as { classPreview?: ClassRow } | null)?.classPreview ?? null

  const [cls, setCls] = useState<ClassRow | null>(preview)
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
  const [tab, setTab] = useState<TabKey>('modules')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    if (!id) return
    setLoading(true)
    setError('')
    try {
      // Satu endpoint: seluruh isi halaman kelas dalam satu permintaan.
      const result = await api<Overview>(`/api/classes/${id}/overview`)
      setCls(result.class)
      setModules(result.modules)
      setAssignments(result.assignments)
      setQuizzes(result.quizzes)
      setSessions(result.sessions)
      setMembers(result.members)

      if (result.progress) {
        const done =
          result.progress.materials_done +
          result.progress.assignments_done +
          result.progress.quizzes_done
        const total =
          result.progress.materials_total +
          result.progress.assignments_total +
          result.progress.quizzes_total
        setMyProgress({
          ...result.progress,
          student_id: profile?.id ?? '',
          full_name: profile?.full_name ?? '',
          percent: total === 0 ? 0 : Math.round((done / total) * 100),
        })
      } else {
        setMyProgress(null)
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

  const tabs: { key: TabKey; label: string }[] = [
    { key: 'modules', label: 'Modul' },
    { key: 'assignments', label: 'Tugas' },
    { key: 'quizzes', label: 'Kuis' },
    { key: 'attendance', label: 'Absensi' },
    ...(canManage ? [{ key: 'members' as TabKey, label: `Anggota (${members.length})` }] : []),
    ...(isAdmin ? [{ key: 'settings' as TabKey, label: 'Pengaturan' }] : []),
  ]
  const activeTab = tabs.some((item) => item.key === tab) ? tab : 'modules'

  return (
    <Shell>
      <Link
        to="/"
        onClick={(event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
          event.preventDefault()
          runViewTransition(() => navigate('/'))
        }}
        className="btn-secondary mb-4 gap-2 text-sm shadow-soft"
      >
        ← Kembali ke daftar kelas
      </Link>

      {error && <p className="mb-4 text-sm font-medium text-danger">{error}</p>}

      {!cls && loading ? (
        <p className="text-muted">Memuat…</p>
      ) : !cls ? (
        <p className="text-muted">Kelas tidak ditemukan.</p>
      ) : (
        <div className="space-y-5">
          <section
            style={{ viewTransitionName: `class-card-${cls.id}` }}
            className="card"
          >
            <div className="flex items-start gap-3">
              <span
                aria-hidden
                style={{ viewTransitionName: `class-icon-${cls.id}` }}
                className="flex h-14 w-14 shrink-0 items-center justify-center rounded-md bg-primary/10 text-3xl"
              >
                {GROUP_EMOJI[cls.target_class_group] ?? '📘'}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1
                    id="class-detail-heading"
                    tabIndex={-1}
                    style={{ viewTransitionName: `class-title-${cls.id}` }}
                    className="page-title w-fit outline-none"
                  >
                    {cls.name}
                  </h1>
                  {cls.is_archived && (
                    <span className="badge bg-danger/10 text-danger">📦 Arsip</span>
                  )}
                </div>
                <p className="mt-1 text-sm font-medium text-primary">
                  {classGroupLabel(cls.target_class_group)}
                  {(cls.period_start || cls.period_end) &&
                    ` · ${cls.period_start ?? '—'} s/d ${cls.period_end ?? '—'}`}
                </p>
              </div>
            </div>
            {cls.description && <p className="mt-3 text-muted">{cls.description}</p>}
            {canManage && (
              <Link
                to={`/classes/${cls.id}/grades`}
                className="btn-secondary mt-4"
              >
                📊 Rekap nilai
              </Link>
            )}
          </section>

          {loading ? (
            <p role="status" className="text-muted">
              Memuat isi kelas…
            </p>
          ) : (
            <>
              {profile?.role === 'STUDENT' && myProgress && (
            <section className="card">
              <div className="flex items-center justify-between gap-2">
                <h2 className="section-title">Progres belajarmu</h2>
                <span className="font-heading text-2xl font-extrabold text-primary">
                  {myProgress.percent}%
                </span>
              </div>
              <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${myProgress.percent}%` }}
                />
              </div>
              <p className="mt-2 text-sm font-medium">
                {myProgress.percent >= 80
                  ? '🌟 Hebat, hampir selesai!'
                  : myProgress.percent >= 40
                    ? '💪 Semangat, terus lanjutkan!'
                    : '🚀 Ayo mulai belajar!'}
              </p>
              <ul className="mt-3 grid grid-cols-3 gap-2 text-center text-sm">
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

          <nav aria-label="Bagian kelas" className="overflow-x-auto">
            <div className="flex w-max min-w-full gap-1 rounded-lg bg-surface p-1 shadow-soft">
              {tabs.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setTab(item.key)}
                  aria-current={activeTab === item.key ? 'page' : undefined}
                  className={`min-h-11 whitespace-nowrap rounded-md px-3 text-sm font-semibold transition-colors ${
                    activeTab === item.key
                      ? 'bg-primary-fill text-white'
                      : 'text-muted hover:bg-slate-50 hover:text-primary'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </nav>

          {activeTab === 'modules' && (
            <section className="card">
              <h2 className="section-title">Modul pembelajaran</h2>
              <p className="mt-1 text-sm text-muted">
                Pelajari materi sesuai urutan, lalu tandai selesai.
              </p>

              {canManage && (
                <details className="disclosure mt-4">
                  <summary>+ Tambah modul</summary>
                  <div>
                    <form onSubmit={createModule} className="space-y-2">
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
                        {busy ? 'Menyimpan…' : 'Simpan modul'}
                      </button>
                    </form>
                  </div>
                </details>
              )}

              {modules.length === 0 ? (
                <p className="empty-state mt-4">
                  {canManage
                    ? '📘 Belum ada modul. Tambahkan modul pertama untuk mulai mengajar.'
                    : '📘 Guru belum memberikan modul ajar. Silakan konfirmasi ke gurumu terlebih dahulu ya.'}
                </p>
              ) : (
                <ol className="mt-4 space-y-2">
                  {modules.map((mod, index) => (
                    <li
                      key={mod.id}
                      style={{ viewTransitionName: `mod-card-${mod.id}` }}
                      className="rounded-md border border-slate-200 p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          to={`/modules/${mod.id}`}
                          onClick={(event) => {
                            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
                            event.preventDefault()
                            runViewTransition(
                              () =>
                                navigate(`/modules/${mod.id}`, {
                                  state: { modulePreview: { module: mod, class: cls } },
                                }),
                              () => document.getElementById('module-detail-heading')?.focus(),
                            )
                          }}
                          className="flex-1"
                        >
                          <p
                            style={{ viewTransitionName: `mod-title-${mod.id}` }}
                            className="w-fit font-medium"
                          >
                            {index + 1}. {mod.title}
                          </p>
                          <p className="text-sm text-muted">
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
                              className="btn-ghost"
                              aria-label="Naikkan modul"
                            >
                              ↑
                            </button>
                            <button
                              type="button"
                              disabled={busy || index === modules.length - 1}
                              onClick={() => void moveModule(index, 1)}
                              className="btn-ghost"
                              aria-label="Turunkan modul"
                            >
                              ↓
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void deleteModule(mod.id, mod.title)}
                              className="btn-ghost-danger"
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
          )}

          {activeTab === 'assignments' && (
            <section className="card">
              <h2 className="section-title">Tugas</h2>
              <p className="mt-1 text-sm text-muted">
                Kumpulkan tugas sebelum tenggat. Kirim ulang masih bisa sebelum dinilai.
              </p>

              {canManage && (
                <details className="disclosure mt-4">
                  <summary>+ Tambah tugas</summary>
                  <div>
                    <form onSubmit={createAssignment} className="space-y-2">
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
                        {busy ? 'Menyimpan…' : 'Simpan tugas'}
                      </button>
                    </form>
                  </div>
                </details>
              )}

              {assignments.length === 0 ? (
                <p className="empty-state mt-4">📝 Belum ada tugas.</p>
              ) : (
                <ul className="mt-4 space-y-2">
                  {assignments.map((assignment) => (
                    <li key={assignment.id} className="rounded-md border border-slate-200 p-3">
                      <div className="flex items-start justify-between gap-2">
                        <Link to={`/assignments/${assignment.id}`} className="flex-1">
                          <p className="font-medium">{assignment.title}</p>
                          <p className="text-sm text-muted">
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
                            className="btn-ghost-danger"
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
          )}

          {activeTab === 'quizzes' && (
            <section className="card">
              <h2 className="section-title">Kuis</h2>
              <p className="mt-1 text-sm text-muted">
                Kuis hanya bisa dikerjakan sekali setelah dibuka.
              </p>

              {canManage && (
                <details className="disclosure mt-4">
                  <summary>+ Tambah kuis</summary>
                  <div>
                    <form onSubmit={createQuiz} className="space-y-2">
                      <input
                        className={inputClass}
                        required
                        placeholder="Judul kuis"
                        value={quizTitle}
                        onChange={(e) => setQuizTitle(e.target.value)}
                      />
                      <button type="submit" disabled={busy} className={secondaryBtn}>
                        {busy ? 'Menyimpan…' : 'Simpan kuis'}
                      </button>
                    </form>
                  </div>
                </details>
              )}

              {quizzes.length === 0 ? (
                <p className="empty-state mt-4">
                  {canManage
                    ? '🎯 Belum ada kuis.'
                    : '🎯 Guru belum memberikan kuis. Silakan konfirmasi ke gurumu terlebih dahulu ya.'}
                </p>
              ) : (
                <ul className="mt-4 space-y-2">
                  {quizzes.map((quiz) => (
                    <li key={quiz.id} className="rounded-md border border-slate-200 p-3">
                      <div className="flex items-start justify-between gap-2">
                        <Link to={`/quizzes/${quiz.id}`} className="flex-1">
                          <p className="font-medium">
                            {quiz.title}
                            {!quiz.is_published && (
                              <span className="badge ml-2 bg-slate-100 text-muted">Draf</span>
                            )}
                          </p>
                          <p className="text-sm text-muted">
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
                            className="btn-ghost-danger"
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
          )}

          {activeTab === 'attendance' && (
            <section className="card">
              <h2 className="section-title">Absensi</h2>
              <p className="mt-1 text-sm text-muted">
                Check-in saat sesi dibuka. Guru bisa mengoreksi status peserta.
              </p>

              {canManage && (
                <details className="disclosure mt-4">
                  <summary>+ Buka sesi absensi</summary>
                  <div>
                    <form onSubmit={createAttendance} className="space-y-2">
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
                        {busy ? 'Menyimpan…' : 'Buka sesi'}
                      </button>
                    </form>
                  </div>
                </details>
              )}

              {sessions.length === 0 ? (
                <p className="empty-state mt-4">🗓️ Belum ada sesi absensi.</p>
              ) : (
                <ul className="mt-4 space-y-2">
                  {sessions.map((item) => (
                    <li key={item.id} className="rounded-md border border-slate-200 p-3">
                      <div className="flex items-start justify-between gap-2">
                        <Link to={`/attendance/${item.id}`} className="flex-1">
                          <p className="font-medium">
                            {item.title}
                            <span
                              className={`ml-2 rounded-full px-2 py-0.5 text-sm font-medium ${
                                item.is_open ? 'bg-success/10 text-success' : 'bg-slate-100 text-muted'
                              }`}
                            >
                              {item.is_open ? 'Dibuka' : 'Ditutup'}
                            </span>
                          </p>
                          <p className="text-sm text-muted">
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
                            className="btn-ghost-danger"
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
          )}

          {activeTab === 'members' && canManage && (
            <section className="card">
              <h2 className="section-title">Anggota otomatis ({members.length})</h2>
              <p className="mt-1 text-sm text-muted">
                Daftar siswa mengikuti rombel {classGroupLabel(cls.target_class_group)}.
                Ubah rombel siswa lewat menu Kelola Akun.
              </p>
              {members.length === 0 ? (
                <p className="empty-state mt-4">👧 Belum ada siswa di rombel ini.</p>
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

          {activeTab === 'settings' && isAdmin && (
            <>
              <section className="card">
                <h2 className="section-title">Pengaturan kelas</h2>
                <p className="mt-1 text-sm text-muted">
                  Kelas yang diarsipkan disembunyikan dari siswa dan menjadi hanya-baca.
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void toggleArchive()}
                  className={`${secondaryBtn} mt-3`}
                >
                  {cls.is_archived ? 'Aktifkan kembali kelas' : 'Arsipkan kelas'}
                </button>
              </section>

              <section className="rounded-lg border border-danger/30 bg-danger/5 p-5">
                <h2 className="section-title text-danger">Hapus kelas</h2>
                <p className="mt-1 text-sm text-muted">
                  Tindakan ini permanen dan memerlukan konfirmasi. Pertimbangkan arsip.
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void deleteClass()}
                  className="btn-danger mt-3"
                >
                  Hapus kelas
                </button>
              </section>
            </>
          )}
            </>
          )}
        </div>
      )}
    </Shell>
  )
}
