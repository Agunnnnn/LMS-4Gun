import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Shell from '../components/Shell'
import { useAuth } from '../contexts/AuthContext'
import { api } from '../lib/api'
import { runViewTransition } from '../lib/viewTransition'
import { CLASS_GROUPS, classGroupLabel, GROUP_EMOJI, type ClassGroup, type ClassRow, type Profile } from '../lib/types'

const inputClass = 'input'
const primaryBtn = 'btn-primary'
interface Stats {
  role: 'ADMIN' | 'TEACHER'
  students: number
  teachers?: number
  classes: number
  archived?: number
  ungradedSubmissions: number
  openSessions?: number
}

export default function ClassesPage() {
  const navigate = useNavigate()
  const { profile } = useAuth()
  const isAdmin = profile?.role === 'ADMIN'

  const [classes, setClasses] = useState<ClassRow[]>([])
  const [teachers, setTeachers] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [formError, setFormError] = useState('')
  const [busy, setBusy] = useState(false)

  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [periodStart, setPeriodStart] = useState('')
  const [periodEnd, setPeriodEnd] = useState('')
  const [targetGroup, setTargetGroup] = useState<ClassGroup>('KELAS_1')
  const [teacherId, setTeacherId] = useState('')
  const [stats, setStats] = useState<Stats | null>(null)
  const [statsLoading, setStatsLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const result = await api<{ classes: ClassRow[] }>('/api/classes')
      setClasses(result.classes)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat kelas')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!isAdmin) return
    api<{ users: Profile[] }>('/api/admin/users?role=TEACHER')
      .then((result) => setTeachers(result.users.filter((u) => u.is_active)))
      .catch(() => setTeachers([]))
  }, [isAdmin])

  useEffect(() => {
    if (!profile || profile.role === 'STUDENT') {
      setStatsLoading(false)
      return
    }
    setStatsLoading(true)
    api<Stats>('/api/dashboard')
      .then(setStats)
      .catch(() => setStats(null))
      .finally(() => setStatsLoading(false))
  }, [profile])

  async function createClass(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setFormError('')
    try {
      await api<{ class: ClassRow }>('/api/classes', {
        method: 'POST',
        body: JSON.stringify({
          name,
          description,
          period_start: periodStart,
          period_end: periodEnd,
          target_class_group: targetGroup,
          teacher_id: teacherId,
        }),
      })
      setName('')
      setDescription('')
      setPeriodStart('')
      setPeriodEnd('')
      setTargetGroup('KELAS_1')
      setTeacherId('')
      await load()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal membuat kelas')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Shell>
      {profile?.role === 'STUDENT' ? (
        <section className="mb-6 flex items-center gap-4 rounded-lg bg-primary/5 p-5">
          <span aria-hidden className="text-4xl">
            🎒
          </span>
          <div className="min-w-0">
            <h1 className="text-2xl font-extrabold sm:text-3xl">
              Halo, {profile.full_name?.split(' ')[0] ?? 'teman'} 👋
            </h1>
            <p className="mt-1 text-base text-muted">
              {profile.class_group
                ? `Kamu di ${classGroupLabel(profile.class_group)}. Ini kelas yang bisa kamu pelajari.`
                : 'Hubungi admin sekolah untuk mengatur rombel akunmu.'}
            </p>
          </div>
        </section>
      ) : (
        <div className="mb-4">
          <h1 className="page-title">Kelas</h1>
          <p className="mt-1 text-base text-muted">Ringkasan dan daftar kelas.</p>
        </div>
      )}

      {error && (
        <p role="alert" className="mb-4 text-base font-medium text-danger">
          ⚠️ {error}
        </p>
      )}

      {profile && profile.role !== 'STUDENT' && statsLoading && (
        <section
          aria-label="Memuat ringkasan"
          aria-busy="true"
          className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4"
        >
          {[0, 1, 2, 3].map((item) => (
            <div key={item} aria-hidden className="rounded-lg bg-surface p-4 shadow-soft">
              <div className="h-6 w-20 animate-pulse rounded-full bg-slate-100 motion-reduce:animate-none" />
              <div className="mt-3 h-7 w-10 animate-pulse rounded-md bg-slate-100 motion-reduce:animate-none" />
            </div>
          ))}
        </section>
      )}

      {!statsLoading && stats && (
        <section aria-label="Ringkasan" className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {stats.role === 'ADMIN' ? (
            <>
              <StatCard label="Peserta" value={stats.students} tone="primary" />
              <StatCard label="Pengajar" value={stats.teachers ?? 0} tone="accent" />
              <StatCard label="Kelas aktif" value={stats.classes - (stats.archived ?? 0)} tone="success" />
              <StatCard label="Belum dinilai" value={stats.ungradedSubmissions} tone="coral" />
            </>
          ) : (
            <>
              <StatCard label="Kelas diampu" value={stats.classes} tone="primary" />
              <StatCard label="Peserta" value={stats.students} tone="accent" />
              <StatCard label="Belum dinilai" value={stats.ungradedSubmissions} tone="coral" />
              <StatCard label="Sesi absensi dibuka" value={stats.openSessions ?? 0} tone="success" />
            </>
          )}
        </section>
      )}

      {isAdmin && (
        <details className="disclosure mb-6">
          <summary className="font-heading text-base font-bold">
            <span aria-hidden className="mr-1.5">➕</span>Buat kelas baru
          </summary>
          <form onSubmit={createClass} className="space-y-3 p-4">
            <div>
              <label htmlFor="class-name" className="label">
                Nama kelas
              </label>
              <input
                id="class-name"
                className={inputClass}
                placeholder="Mis. Matematika Kelas 4"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="class-description" className="label">
                Deskripsi <span className="font-normal text-muted">(opsional)</span>
              </label>
              <textarea
                id="class-description"
                className={inputClass}
                placeholder="Ringkasan singkat kelas"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <fieldset className="grid grid-cols-2 gap-3">
              <legend className="label col-span-2">Periode kelas</legend>
              <div>
                <label htmlFor="class-start" className="label">
                  Mulai
                </label>
                <input
                  id="class-start"
                  className={inputClass}
                  type="date"
                  value={periodStart}
                  onChange={(e) => setPeriodStart(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="class-end" className="label">
                  Selesai
                </label>
                <input
                  id="class-end"
                  className={inputClass}
                  type="date"
                  value={periodEnd}
                  onChange={(e) => setPeriodEnd(e.target.value)}
                />
              </div>
            </fieldset>
            <div>
              <label htmlFor="class-group" className="label">
                Rombel sasaran
              </label>
              <select
                id="class-group"
                className={inputClass}
                required
                value={targetGroup}
                onChange={(e) => setTargetGroup(e.target.value as ClassGroup)}
              >
                {CLASS_GROUPS.map((group) => (
                  <option key={group} value={group}>
                    Rombel: {classGroupLabel(group)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="class-teacher" className="label">
                Pengajar pengampu
              </label>
              <select
                id="class-teacher"
                className={inputClass}
                required
                value={teacherId}
                onChange={(e) => setTeacherId(e.target.value)}
              >
                <option value="">Pilih pengajar pengampu…</option>
                {teachers.map((teacher) => (
                  <option key={teacher.id} value={teacher.id}>
                    {teacher.full_name}
                  </option>
                ))}
              </select>
            </div>
            {formError && (
              <p role="alert" className="text-base font-medium text-danger">
                ⚠️ {formError}
              </p>
            )}
            <button type="submit" disabled={busy || !teacherId} className={`${primaryBtn} w-full sm:w-auto`}>
              {busy ? 'Menyimpan…' : 'Buat kelas'}
            </button>
          </form>
        </details>
      )}

      {loading ? (
        <p role="status" className="text-base text-muted">
          Memuat kelas…
        </p>
      ) : classes.length === 0 ? (
        <div className="empty-state text-base">
          <p className="text-2xl" aria-hidden>
            📚
          </p>
          <p className="mt-2 font-medium text-ink">Belum ada kelas</p>
          <p className="mt-1">
            {isAdmin
              ? 'Buka “Buat kelas baru” di atas untuk membuat kelas pertama.'
              : 'Belum ada kelas untuk rombelmu. Cek lagi nanti ya.'}
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {classes.map((item) => (
            <li key={item.id}>
              <Link
                to={`/classes/${item.id}`}
                onClick={(event) => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
                  event.preventDefault()
                  runViewTransition(
                    () => navigate(`/classes/${item.id}`, { state: { classPreview: item } }),
                    () => document.getElementById('class-detail-heading')?.focus(),
                  )
                }}
                style={{ viewTransitionName: `class-card-${item.id}` }}
                className="group flex items-start gap-3 rounded-lg bg-surface p-4 shadow-soft transition-all hover:-translate-y-0.5 hover:shadow-brutal focus-visible:-translate-y-0.5 focus-visible:shadow-brutal"
              >
                <span
                  aria-hidden
                  style={{ viewTransitionName: `class-icon-${item.id}` }}
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-primary/10 text-2xl"
                >
                  {GROUP_EMOJI[item.target_class_group] ?? '📘'}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2
                      style={{ viewTransitionName: `class-title-${item.id}` }}
                      className="w-fit font-heading text-lg font-bold group-hover:text-primary"
                    >
                      {item.name}
                    </h2>
                    {item.is_archived && (
                      <span className="badge bg-danger/10 text-danger">Arsip</span>
                    )}
                  </div>
                  <p className="mt-1 text-base text-muted">
                    {classGroupLabel(item.target_class_group)}
                    {(item.period_start || item.period_end) &&
                      ` · ${item.period_start ?? '—'} s/d ${item.period_end ?? '—'}`}
                  </p>
                  {item.description && (
                    <p className="mt-1 line-clamp-2 text-base text-muted">{item.description}</p>
                  )}
                </div>
                <span aria-hidden className="self-center text-muted transition-transform group-hover:translate-x-0.5">
                  →
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Shell>
  )
}

function StatCard({
  label,
  value,
  tone = 'primary',
}: {
  label: string
  value: number
  tone?: 'primary' | 'accent' | 'success' | 'coral'
}) {
  const tones = {
    primary: 'bg-primary/10 text-primary',
    accent: 'bg-accent/25 text-ink',
    success: 'bg-success/10 text-success',
    coral: 'bg-coral/10 text-ink',
  }
  return (
    <div className="flex h-full flex-col rounded-lg bg-surface p-4 shadow-soft">
      <span className={`badge px-2.5 ${tones[tone]}`}>{label}</span>
      <p className="mt-auto pt-2 font-heading text-2xl font-extrabold">{value}</p>
    </div>
  )
}
