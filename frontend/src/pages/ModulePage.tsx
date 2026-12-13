import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import Shell from '../components/Shell'
import { useAuth } from '../contexts/AuthContext'
import { api } from '../lib/api'
import { supabase } from '../lib/supabase'
import { runViewTransition } from '../lib/viewTransition'
import { submissionStatusLabel, type AssignmentSummary, type ClassRow, type MaterialSummary, type ModuleRow, type QuizSummary } from '../lib/types'

const inputClass = 'input'
const primaryBtn = 'btn-primary'
const secondaryBtn = 'btn-secondary'

const MAX_FILE_BYTES = 20 * 1024 * 1024

interface ModuleDetail {
  module: { id: string; class_id: string; title: string; description: string | null }
  class: ClassRow
  teacherName?: string | null
  materials: MaterialSummary[]
  assignments?: AssignmentSummary[]
  quizzes?: QuizSummary[]
}

function StudentEmptyNotice({
  icon,
  item,
  teacherName,
}: {
  icon: string
  item: string
  teacherName?: string | null
}) {
  const teacherLabel = teacherName ? `Guru (${teacherName})` : 'Guru'
  const confirmTarget = teacherName ? `Guru ${teacherName}` : 'gurumu'
  return (
    <div
      role="status"
      className="mt-3 flex items-start gap-3 rounded-xl border border-warning/30 bg-warning/10 p-4 text-sm text-ink"
    >
      <span aria-hidden className="text-xl leading-none">
        {icon}
      </span>
      <div>
        <p className="font-semibold text-warning">
          {teacherLabel} belum memberikan {item} di pertemuan ini
        </p>
        <p className="mt-0.5 text-muted">
          Silakan konfirmasi ke {confirmTarget} terlebih dahulu ya.
        </p>
      </div>
    </div>
  )
}

export default function ModulePage() {
  const { id } = useParams<{ id: string }>()
  const location = useLocation()
  const navigate = useNavigate()
  const { profile } = useAuth()
  const preview = (location.state as { modulePreview?: { module: ModuleRow; class: ClassRow } } | null)
    ?.modulePreview

  const [data, setData] = useState<ModuleDetail | null>(
    preview
      ? {
          class: preview.class,
          module: preview.module,
          materials: preview.module.materials ?? [],
        }
      : null,
  )
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const [linkTitle, setLinkTitle] = useState('')
  const [linkUrl, setLinkUrl] = useState('')
  const [fileTitle, setFileTitle] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [asgTitle, setAsgTitle] = useState('')
  const [asgInstructions, setAsgInstructions] = useState('')
  const [asgDue, setAsgDue] = useState('')
  const [quizTitle, setQuizTitle] = useState('')

  const load = useCallback(async () => {
    if (!id) return
    setLoading(true)
    setError('')
    try {
      const result = await api<ModuleDetail>(`/api/modules/${id}`)
      setData(result)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat modul')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    void load()
  }, [load])

  const canManage =
    Boolean(data) &&
    (profile?.role === 'ADMIN' || data?.class.teacher_id === profile?.id)
  const isStudent = profile?.role === 'STUDENT'

  async function openMaterial(material: MaterialSummary) {
    setError('')
    try {
      if (material.type === 'LINK') {
        if (material.external_url) window.open(material.external_url, '_blank', 'noopener')
        return
      }
      const result = await api<{ url: string }>(`/api/materials/${material.id}/file`)
      window.open(result.url, '_blank', 'noopener')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuka materi')
    }
  }

  async function markComplete(material: MaterialSummary) {
    setBusy(true)
    setError('')
    try {
      await api(`/api/materials/${material.id}/complete`, { method: 'POST' })
      setData((current) =>
        current
          ? {
              ...current,
              materials: current.materials.map((m) =>
                m.id === material.id ? { ...m, completed: true } : m,
              ),
            }
          : current,
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menandai selesai')
    } finally {
      setBusy(false)
    }
  }

  async function addLink(event: FormEvent) {
    event.preventDefault()
    if (!data) return
    setBusy(true)
    setError('')
    try {
      await api(`/api/modules/${data.module.id}/materials`, {
        method: 'POST',
        body: JSON.stringify({ title: linkTitle, type: 'LINK', external_url: linkUrl }),
      })
      setLinkTitle('')
      setLinkUrl('')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menambah tautan')
    } finally {
      setBusy(false)
    }
  }

  async function uploadFile(event: FormEvent) {
    event.preventDefault()
    if (!data || !file) return
    if (!supabase) {
      setError('Supabase belum dikonfigurasi')
      return
    }
    if (file.size > MAX_FILE_BYTES) {
      setError('Ukuran file maksimal 20 MB')
      return
    }

    setBusy(true)
    setError('')
    try {
      const upload = await api<{ path: string; token: string }>(
        `/api/classes/${data.class.id}/materials/upload-url`,
        { method: 'POST', body: JSON.stringify({ filename: file.name, size: file.size }) },
      )

      const { error: uploadError } = await supabase.storage
        .from('nextlearn-files')
        .uploadToSignedUrl(upload.path, upload.token, file)
      if (uploadError) throw new Error('Gagal mengunggah file')

      await api(`/api/modules/${data.module.id}/materials`, {
        method: 'POST',
        body: JSON.stringify({ title: fileTitle, type: 'FILE', file_path: upload.path }),
      })
      setFileTitle('')
      setFile(null)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunggah materi')
    } finally {
      setBusy(false)
    }
  }

  async function createAssignment(event: FormEvent) {
    event.preventDefault()
    if (!data) return
    setBusy(true)
    setError('')
    try {
      await api(`/api/classes/${data.class.id}/assignments`, {
        method: 'POST',
        body: JSON.stringify({
          title: asgTitle,
          instructions: asgInstructions,
          due_at: asgDue ? new Date(asgDue).toISOString() : null,
          module_id: data.module.id,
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
    if (!data) return
    setBusy(true)
    setError('')
    try {
      await api(`/api/classes/${data.class.id}/quizzes`, {
        method: 'POST',
        body: JSON.stringify({ title: quizTitle, module_id: data.module.id }),
      })
      setQuizTitle('')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat kuis')
    } finally {
      setBusy(false)
    }
  }

  async function deleteMaterial(material: MaterialSummary) {
    if (!confirm(`Hapus materi "${material.title}"?`)) return
    setBusy(true)
    try {
      await api(`/api/materials/${material.id}`, { method: 'DELETE' })
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus materi')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Shell>
      <Link
        to={data ? `/classes/${data.class.id}` : '/'}
        onClick={(event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
          event.preventDefault()
          runViewTransition(() =>
            navigate(data ? `/classes/${data.class.id}` : '/', {
              state: data ? { classPreview: data.class } : undefined,
            }),
          )
        }}
        className="btn-secondary mb-4 gap-2 text-sm shadow-soft"
      >
        ← Kembali ke kelas
      </Link>

      {error && <p className="mb-4 text-sm font-medium text-danger">{error}</p>}

      {!data && loading ? (
        <p className="text-muted">Memuat…</p>
      ) : !data ? (
        <p className="text-muted">Modul tidak ditemukan.</p>
      ) : (
        <div className="space-y-5">
          <section
            style={{ viewTransitionName: `mod-card-${data.module.id}` }}
            className="card"
          >
            <p className="text-sm font-medium text-primary">{data.class.name}</p>
            <h1
              id="module-detail-heading"
              tabIndex={-1}
              style={{ viewTransitionName: `mod-title-${data.module.id}` }}
              className="page-title w-fit outline-none"
            >
              {data.module.title}
            </h1>
            {data.module.description && <p className="mt-2 text-muted">{data.module.description}</p>}
          </section>

          <section className="card">
            <h2 className="section-title">Materi</h2>

            {loading && data.materials.length === 0 ? (
              <p role="status" className="mt-3 text-muted">
                Memuat materi…
              </p>
            ) : data.materials.length === 0 ? (
              !canManage ? (
                <StudentEmptyNotice
                  icon="🔔"
                  item="modul ajar"
                  teacherName={data.teacherName}
                />
              ) : (
                <p className="empty-state mt-3">
                  📄 Belum ada materi di pertemuan ini. Tambahkan tautan atau unggah file di bawah.
                </p>
              )
            ) : (
              <ul className="mt-3 divide-y divide-slate-100">
                {data.materials.map((material) => (
                  <li key={material.id} className="flex items-start justify-between gap-3 py-3">
                    <div className="flex-1">
                      <p className="font-medium">
                        {material.type === 'FILE' ? '📄' : '🔗'} {material.title}
                      </p>
                      {material.completed && (
                        <p className="text-sm font-medium text-success">Selesai</p>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void openMaterial(material)}
                        className={secondaryBtn}
                      >
                        Buka
                      </button>
                      {isStudent && !material.completed && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void markComplete(material)}
                          className={primaryBtn}
                        >
                          Selesai
                        </button>
                      )}
                      {canManage && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void deleteMaterial(material)}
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

          <section className="card">
            <h2 className="section-title">Tugas</h2>
            {(data.assignments ?? []).length === 0 ? (
              !canManage ? (
                <StudentEmptyNotice
                  icon="📝"
                  item="tugas"
                  teacherName={data.teacherName}
                />
              ) : (
                <p className="empty-state mt-3">📝 Belum ada tugas di pertemuan ini.</p>
              )
            ) : (
              <ul className="mt-3 space-y-2">
                {(data.assignments ?? []).map((assignment) => (
                  <li key={assignment.id} className="rounded-md border border-slate-200 p-3">
                    <Link to={`/assignments/${assignment.id}`} className="block">
                      <p className="font-medium">{assignment.title}</p>
                      <p className="text-sm text-muted">
                        {assignment.due_at
                          ? `Tenggat ${new Date(assignment.due_at).toLocaleString('id-ID')}`
                          : 'Tanpa tenggat'}
                        {isStudent
                          ? assignment.submission
                            ? ` · ${submissionStatusLabel(assignment.submission.status)}`
                            : ' · Belum dikumpulkan'
                          : ` · ${assignment.submissionCount} kiriman`}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}

            {canManage && (
              <details className="disclosure mt-4">
                <summary>+ Tambah tugas di pertemuan ini</summary>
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
          </section>

          <section className="card">
            <h2 className="section-title">Kuis</h2>
            {(data.quizzes ?? []).length === 0 ? (
              !canManage ? (
                <StudentEmptyNotice
                  icon="🎯"
                  item="kuis"
                  teacherName={data.teacherName}
                />
              ) : (
                <p className="empty-state mt-3">🎯 Belum ada kuis di pertemuan ini.</p>
              )
            ) : (
              <ul className="mt-3 space-y-2">
                {(data.quizzes ?? []).map((quiz) => (
                  <li key={quiz.id} className="rounded-md border border-slate-200 p-3">
                    <Link to={`/quizzes/${quiz.id}`} className="block">
                      <p className="font-medium">
                        {quiz.title}
                        {!quiz.is_published && (
                          <span className="badge ml-2 bg-slate-100 text-muted">Draf</span>
                        )}
                      </p>
                      <p className="text-sm text-muted">
                        {quiz.questionCount} soal
                        {isStudent
                          ? quiz.attempt
                            ? ` · Nilai ${quiz.attempt.score ?? 0}/${quiz.attempt.max_score ?? 0}`
                            : ' · Belum dikerjakan'
                          : quiz.is_published
                            ? ' · Dibuka'
                            : ' · Belum dibuka'}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}

            {canManage && (
              <details className="disclosure mt-4">
                <summary>+ Tambah kuis di pertemuan ini</summary>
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
          </section>

          {canManage && (
            <>
              <section className="card">
                <h2 className="section-title">Tambah tautan</h2>
                <form onSubmit={addLink} className="mt-3 space-y-2">
                  <input
                    className={inputClass}
                    required
                    placeholder="Judul materi"
                    value={linkTitle}
                    onChange={(e) => setLinkTitle(e.target.value)}
                  />
                  <input
                    className={inputClass}
                    required
                    type="url"
                    placeholder="https://…"
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                  />
                  <button type="submit" disabled={busy} className={primaryBtn}>
                    {busy ? 'Menyimpan…' : 'Tambah tautan'}
                  </button>
                </form>
              </section>

              <section className="card">
                <h2 className="section-title">Unggah file</h2>
                <p className="mt-1 text-sm text-muted">Maksimal 20 MB. File hanya bisa dibuka lewat aplikasi.</p>
                <form onSubmit={uploadFile} className="mt-3 space-y-2">
                  <input
                    className={inputClass}
                    required
                    placeholder="Judul materi"
                    value={fileTitle}
                    onChange={(e) => setFileTitle(e.target.value)}
                  />
                  <input
                    className={inputClass}
                    required
                    type="file"
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  />
                  <button type="submit" disabled={busy || !file} className={primaryBtn}>
                    {busy ? 'Mengunggah…' : 'Unggah'}
                  </button>
                </form>
              </section>
            </>
          )}
        </div>
      )}
    </Shell>
  )
}
