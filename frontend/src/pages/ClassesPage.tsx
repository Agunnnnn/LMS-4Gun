import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import Shell from '../components/Shell'
import { useAuth } from '../contexts/AuthContext'
import { api } from '../lib/api'
import { CLASS_GROUPS, classGroupLabel, type ClassGroup, type ClassRow, type Profile } from '../lib/types'

const inputClass =
  'w-full rounded-md border border-slate-300 bg-surface px-3 py-2 text-base outline-none focus:border-primary'
const primaryBtn =
  'min-h-11 rounded-md bg-primary px-4 py-2 font-semibold text-white shadow-soft disabled:opacity-60'

interface Stats {
  role: 'ADMIN' | 'TEACHER'
  students: number
  teachers?: number
  classes: number
  archived?: number
  ungradedSubmissions: number
  openSessions?: number
}

export default function ClassesPage() {  const { profile } = useAuth()
  const isAdmin = profile?.role === 'ADMIN'

  const [classes, setClasses] = useState<ClassRow[]>([])
  const [teachers, setTeachers] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [periodStart, setPeriodStart] = useState('')
  const [periodEnd, setPeriodEnd] = useState('')
  const [targetGroup, setTargetGroup] = useState<ClassGroup>('KELAS_1')
  const [teacherId, setTeacherId] = useState('')
  const [stats, setStats] = useState<Stats | null>(null)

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
    if (!profile || profile.role === 'STUDENT') return
    api<Stats>('/api/dashboard')
      .then(setStats)
      .catch(() => setStats(null))
  }, [profile])

  async function createClass(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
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
      setError(err instanceof Error ? err.message : 'Gagal membuat kelas')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Shell>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-extrabold">Kelas</h1>
      </div>

      {error && <p className="mb-4 text-sm font-medium text-danger">{error}</p>}

      {stats && (
        <section className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {stats.role === 'ADMIN' ? (
            <>
              <StatCard label="Peserta" value={stats.students} />
              <StatCard label="Pengajar" value={stats.teachers ?? 0} />
              <StatCard label="Kelas aktif" value={stats.classes - (stats.archived ?? 0)} />
              <StatCard label="Belum dinilai" value={stats.ungradedSubmissions} />
            </>
          ) : (
            <>
              <StatCard label="Kelas diampu" value={stats.classes} />
              <StatCard label="Peserta" value={stats.students} />
              <StatCard label="Belum dinilai" value={stats.ungradedSubmissions} />
              <StatCard label="Sesi absensi dibuka" value={stats.openSessions ?? 0} />
            </>
          )}
        </section>
      )}

      {profile?.role === 'STUDENT' && (
        <p className="mb-4 rounded-lg bg-surface p-4 text-sm text-muted shadow-soft">
          Kelas muncul otomatis sesuai rombelmu
          {profile.class_group ? ` (${classGroupLabel(profile.class_group)})` : ''}.
          {!profile.class_group && ' Hubungi admin sekolah untuk mengatur rombel akunmu.'}
        </p>
      )}

      {isAdmin && (
        <form onSubmit={createClass} className="mb-6 space-y-3 rounded-lg bg-surface p-4 shadow-soft">
          <h2 className="font-heading text-lg font-bold">Buat kelas baru</h2>
          <input
            className={inputClass}
            placeholder="Nama kelas (mis. Matematika Kelas 4)"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <textarea
            className={inputClass}
            placeholder="Deskripsi (opsional)"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              className={inputClass}
              type="date"
              value={periodStart}
              onChange={(e) => setPeriodStart(e.target.value)}
            />
            <input
              className={inputClass}
              type="date"
              value={periodEnd}
              onChange={(e) => setPeriodEnd(e.target.value)}
            />
          </div>
          <select
            className={inputClass}
            required
            value={targetGroup}
            onChange={(e) => setTargetGroup(e.target.value as ClassGroup)}
            aria-label="Rombel sasaran"
          >
            {CLASS_GROUPS.map((group) => (
              <option key={group} value={group}>
                Rombel: {classGroupLabel(group)}
              </option>
            ))}
          </select>
          <select
            className={inputClass}
            required
            value={teacherId}
            onChange={(e) => setTeacherId(e.target.value)}
            aria-label="Pengajar pengampu"
          >
            <option value="">Pilih pengajar pengampu…</option>
            {teachers.map((teacher) => (
              <option key={teacher.id} value={teacher.id}>
                {teacher.full_name}
              </option>
            ))}
          </select>
          <button type="submit" disabled={busy || !teacherId} className={primaryBtn}>
            {busy ? 'Menyimpan…' : 'Buat kelas'}
          </button>
        </form>
      )}

      {loading ? (
        <p className="text-muted">Memuat…</p>
      ) : classes.length === 0 ? (
        <p className="rounded-lg bg-surface p-4 text-muted shadow-soft">Belum ada kelas.</p>
      ) : (
        <ul className="space-y-3">
          {classes.map((item) => (
            <li key={item.id}>
              <Link
                to={`/classes/${item.id}`}
                className="block rounded-lg bg-surface p-4 shadow-soft hover:shadow-brutal"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-heading text-lg font-bold">{item.name}</h3>
                  {item.is_archived && (
                    <span className="rounded-full bg-danger/10 px-3 py-1 text-xs font-medium text-danger">
                      Arsip
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm text-muted">
                  {classGroupLabel(item.target_class_group)}
                  {(item.period_start || item.period_end) &&
                    ` · ${item.period_start ?? '—'} s/d ${item.period_end ?? '—'}`}
                </p>
                {item.description && <p className="mt-1 text-sm text-muted">{item.description}</p>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Shell>
  )
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg bg-surface p-4 shadow-soft">
      <p className="font-heading text-2xl font-extrabold text-primary">{value}</p>
      <p className="mt-1 text-xs text-muted">{label}</p>
    </div>
  )
}
