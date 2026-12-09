import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import Shell from '../components/Shell'
import { useAuth } from '../contexts/AuthContext'
import { api } from '../lib/api'
import { supabase } from '../lib/supabase'
import {
  submissionStatusLabel,
  type AssignmentSummary,
  type ClassRow,
  type SubmissionSummary,
} from '../lib/types'

const inputClass =
  'w-full rounded-md border border-slate-300 bg-surface px-3 py-2 text-base outline-none focus:border-primary'
const primaryBtn =
  'min-h-11 rounded-md bg-primary px-4 py-2 font-semibold text-white shadow-soft disabled:opacity-60'

const MAX_FILE_BYTES = 20 * 1024 * 1024

interface Detail {
  assignment: AssignmentSummary
  class: ClassRow
  submission?: SubmissionSummary | null
  submissions?: SubmissionSummary[]
}

export default function AssignmentPage() {
  const { id } = useParams<{ id: string }>()
  const { profile } = useAuth()

  const [data, setData] = useState<Detail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const [content, setContent] = useState('')
  const [link, setLink] = useState('')
  const [file, setFile] = useState<File | null>(null)

  const load = useCallback(async () => {
    if (!id) return
    setLoading(true)
    setError('')
    try {
      const result = await api<Detail>(`/api/assignments/${id}`)
      setData(result)
      setContent(result.submission?.content_text ?? '')
      setLink(result.submission?.link_url ?? '')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat tugas')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    void load()
  }, [load])

  const isStudent = profile?.role === 'STUDENT'
  const canManage =
    Boolean(data) &&
    (profile?.role === 'ADMIN' || data?.class.teacher_id === profile?.id)

  async function openFile(submission: SubmissionSummary) {
    setError('')
    try {
      const result = await api<{ url: string }>(`/api/submissions/${submission.id}/file`)
      window.open(result.url, '_blank', 'noopener')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuka file')
    }
  }

  async function submitAnswer(event: FormEvent) {
    event.preventDefault()
    if (!data || !supabase) return
    setBusy(true)
    setError('')
    try {
      let filePath: string | null = null
      if (file) {
        if (file.size > MAX_FILE_BYTES) throw new Error('Ukuran file maksimal 20 MB')
        const upload = await api<{ path: string; token: string }>(
          `/api/classes/${data.class.id}/submissions/upload-url`,
          { method: 'POST', body: JSON.stringify({ filename: file.name, size: file.size }) },
        )
        const { error: uploadError } = await supabase.storage
          .from('nextlearn-files')
          .uploadToSignedUrl(upload.path, upload.token, file)
        if (uploadError) throw new Error('Gagal mengunggah file')
        filePath = upload.path
      }

      await api(`/api/assignments/${data.assignment.id}/submit`, {
        method: 'POST',
        body: JSON.stringify({
          content_text: content,
          link_url: link,
          file_path: filePath ?? data.submission?.file_path ?? null,
        }),
      })
      setFile(null)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengumpulkan tugas')
    } finally {
      setBusy(false)
    }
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
        <p className="text-muted">Tugas tidak ditemukan.</p>
      ) : (
        <div className="space-y-5">
          <section className="rounded-lg bg-surface p-5 shadow-soft">
            <p className="text-xs font-medium text-primary">{data.class.name}</p>
            <h1 className="text-2xl font-extrabold">{data.assignment.title}</h1>
            <p className="mt-1 text-sm text-muted">
              {data.assignment.due_at
                ? `Tenggat ${new Date(data.assignment.due_at).toLocaleString('id-ID')}`
                : 'Tanpa tenggat'}
            </p>
            {data.assignment.instructions && (
              <p className="mt-3 whitespace-pre-line">{data.assignment.instructions}</p>
            )}
          </section>

          {isStudent && (
            <section className="rounded-lg bg-surface p-5 shadow-soft">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-heading text-lg font-bold">Jawabanmu</h2>
                {data.submission && (
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium">
                    {submissionStatusLabel(data.submission.status)}
                  </span>
                )}
              </div>

              {data.submission?.status === 'GRADED' ? (
                <div className="mt-3 space-y-2 text-sm">
                  <p className="font-semibold text-primary">
                    Nilai {data.submission.score ?? 0}
                  </p>
                  {data.submission.feedback && (
                    <p className="text-muted">Catatan: {data.submission.feedback}</p>
                  )}
                </div>
              ) : (
                <form onSubmit={submitAnswer} className="mt-3 space-y-2">
                  <textarea
                    className={inputClass}
                    rows={4}
                    placeholder="Tulis jawabanmu di sini (opsional)"
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                  />
                  <input
                    className={inputClass}
                    type="url"
                    placeholder="Tautan jawaban (opsional)"
                    value={link}
                    onChange={(e) => setLink(e.target.value)}
                  />
                  <input
                    className={inputClass}
                    type="file"
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  />
                  {data.submission?.file_path && !file && (
                    <p className="text-xs text-muted">File sebelumnya tetap tersimpan bila tidak diganti.</p>
                  )}
                  <button type="submit" disabled={busy} className={primaryBtn}>
                    {busy
                      ? 'Mengirim…'
                      : data.submission
                        ? 'Kirim ulang'
                        : 'Kumpulkan tugas'}
                  </button>
                </form>
              )}

              {data.submission?.file_path && (
                <button
                  type="button"
                  onClick={() => void openFile(data.submission!)}
                  className="mt-3 text-sm font-medium text-primary"
                >
                  Buka file jawaban
                </button>
              )}
            </section>
          )}

          {canManage && (
            <section className="rounded-lg bg-surface p-5 shadow-soft">
              <h2 className="font-heading text-lg font-bold">
                Kiriman peserta ({data.submissions?.length ?? 0})
              </h2>
              {(data.submissions?.length ?? 0) === 0 ? (
                <p className="mt-3 text-sm text-muted">Belum ada yang mengumpulkan.</p>
              ) : (
                <ul className="mt-3 divide-y divide-slate-100">
                  {data.submissions!.map((submission) => (
                    <li key={submission.id} className="py-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="font-medium">{submission.student_name}</p>
                          <p className="text-xs text-muted">
                            {submission.student_email} ·{' '}
                            {new Date(submission.submitted_at).toLocaleString('id-ID')} ·{' '}
                            {submissionStatusLabel(submission.status)}
                          </p>
                        </div>
                        {submission.file_path && (
                          <button
                            type="button"
                            onClick={() => void openFile(submission)}
                            className="text-sm font-medium text-primary"
                          >
                            Buka file
                          </button>
                        )}
                      </div>
                      {submission.content_text && (
                        <p className="mt-2 whitespace-pre-line text-sm">{submission.content_text}</p>
                      )}
                      {submission.link_url && (
                        <a
                          href={submission.link_url}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-block text-sm font-medium text-primary"
                        >
                          {submission.link_url}
                        </a>
                      )}
                      <GradeForm
                        submission={submission}
                        onSaved={() => void load()}
                      />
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

function GradeForm({
  submission,
  onSaved,
}: {
  submission: SubmissionSummary
  onSaved: () => void
}) {
  const [score, setScore] = useState(submission.score?.toString() ?? '')
  const [feedback, setFeedback] = useState(submission.feedback ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api(`/api/submissions/${submission.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ score: Number(score), feedback }),
      })
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan nilai')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={save} className="mt-2 space-y-2 rounded-md bg-slate-50 p-2">
      <div className="flex items-center gap-2">
        <label className="text-sm font-medium" htmlFor={`score-${submission.id}`}>
          Nilai
        </label>
        <input
          id={`score-${submission.id}`}
          className="w-24 rounded-md border border-slate-300 px-2 py-1 text-sm"
          type="number"
          min={0}
          max={100}
          required
          value={score}
          onChange={(e) => setScore(e.target.value)}
        />
        <span className="text-xs text-muted">0–100</span>
      </div>
      <input
        className="w-full rounded-md border border-slate-300 px-2 py-1 text-sm"
        placeholder="Catatan untuk peserta (opsional)"
        value={feedback}
        onChange={(e) => setFeedback(e.target.value)}
      />
      {error && <p className="text-xs font-medium text-danger">{error}</p>}
      <button
        type="submit"
        disabled={busy}
        className="rounded-md bg-primary px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-60"
      >
        {busy ? 'Menyimpan…' : submission.status === 'GRADED' ? 'Ubah nilai' : 'Beri nilai'}
      </button>
    </form>
  )
}
