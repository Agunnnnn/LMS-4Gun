import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import Shell from '../components/Shell'
import { useAuth } from '../contexts/AuthContext'
import { api } from '../lib/api'
import { supabase } from '../lib/supabase'
import type { ClassRow, MaterialSummary } from '../lib/types'

const inputClass =
  'w-full rounded-md border border-slate-300 bg-surface px-3 py-2 text-base outline-none focus:border-primary'
const primaryBtn =
  'min-h-11 rounded-md bg-primary px-4 py-2 font-semibold text-white shadow-soft disabled:opacity-60'
const secondaryBtn =
  'min-h-11 rounded-md border border-slate-300 bg-surface px-4 py-2 font-medium disabled:opacity-60'

const MAX_FILE_BYTES = 20 * 1024 * 1024

interface ModuleDetail {
  module: { id: string; class_id: string; title: string; description: string | null }
  class: ClassRow
  materials: MaterialSummary[]
}

export default function ModulePage() {
  const { id } = useParams<{ id: string }>()
  const { profile } = useAuth()

  const [data, setData] = useState<ModuleDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const [linkTitle, setLinkTitle] = useState('')
  const [linkUrl, setLinkUrl] = useState('')
  const [fileTitle, setFileTitle] = useState('')
  const [file, setFile] = useState<File | null>(null)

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
        className="mb-4 inline-block text-sm font-medium text-primary"
      >
        ← Kembali ke kelas
      </Link>

      {error && <p className="mb-4 text-sm font-medium text-danger">{error}</p>}

      {loading ? (
        <p className="text-muted">Memuat…</p>
      ) : !data ? (
        <p className="text-muted">Modul tidak ditemukan.</p>
      ) : (
        <div className="space-y-5">
          <section className="rounded-lg bg-surface p-5 shadow-soft">
            <p className="text-xs font-medium text-primary">{data.class.name}</p>
            <h1 className="text-2xl font-extrabold">{data.module.title}</h1>
            {data.module.description && <p className="mt-2 text-muted">{data.module.description}</p>}
          </section>

          <section className="rounded-lg bg-surface p-5 shadow-soft">
            <h2 className="font-heading text-lg font-bold">Materi</h2>

            {data.materials.length === 0 ? (
              <p className="mt-3 text-sm text-muted">Belum ada materi.</p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100">
                {data.materials.map((material) => (
                  <li key={material.id} className="flex items-start justify-between gap-3 py-3">
                    <div className="flex-1">
                      <p className="font-medium">
                        {material.type === 'FILE' ? '📄' : '🔗'} {material.title}
                      </p>
                      {material.completed && (
                        <p className="text-xs font-medium text-success">Selesai</p>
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
                          className="min-h-11 rounded-md border border-danger/40 px-3 text-sm font-medium text-danger"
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
            <>
              <section className="rounded-lg bg-surface p-5 shadow-soft">
                <h2 className="font-heading text-lg font-bold">Tambah tautan</h2>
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

              <section className="rounded-lg bg-surface p-5 shadow-soft">
                <h2 className="font-heading text-lg font-bold">Unggah file</h2>
                <p className="mt-1 text-xs text-muted">Maksimal 20 MB. File hanya bisa dibuka lewat aplikasi.</p>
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
