import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import Shell from '../components/Shell'
import { useAuth } from '../contexts/AuthContext'
import { api } from '../lib/api'
import {
  attendanceStatusLabel,
  type AttendanceRecord,
  type AttendanceStatus,
  type ClassRow,
} from '../lib/types'

const ATTENDANCE_STATUSES: AttendanceStatus[] = ['HADIR', 'IZIN', 'SAKIT', 'ALPA']

interface StaffDetail {
  session: { id: string; title: string; start_at: string; end_at: string }
  class: ClassRow
  is_open: boolean
  students: {
    id: string
    full_name: string
    email: string
    record: AttendanceRecord | null
  }[]
}

interface StudentDetail {
  session: { id: string; title: string; start_at: string; end_at: string }
  class: ClassRow
  is_open: boolean
  record: AttendanceRecord | null
}

export default function AttendancePage() {
  const { id } = useParams<{ id: string }>()
  const { profile } = useAuth()
  const isStudent = profile?.role === 'STUDENT'

  const [staff, setStaff] = useState<StaffDetail | null>(null)
  const [student, setStudent] = useState<StudentDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    if (!id) return
    setLoading(true)
    setError('')
    try {
      const result = await api<StaffDetail | StudentDetail>(`/api/attendance-sessions/${id}`)
      if (isStudent) setStudent(result as StudentDetail)
      else setStaff(result as StaffDetail)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat sesi absensi')
    } finally {
      setLoading(false)
    }
  }, [id, isStudent])

  useEffect(() => {
    void load()
  }, [load])

  const cls = staff?.class ?? student?.class
  const session = staff?.session ?? student?.session
  const isOpen = staff?.is_open ?? student?.is_open ?? false

  async function checkIn() {
    if (!id) return
    setBusy(true)
    setError('')
    try {
      await api(`/api/attendance-sessions/${id}/check-in`, { method: 'POST' })
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal absen')
    } finally {
      setBusy(false)
    }
  }

  async function setStatus(studentId: string, status: AttendanceStatus) {
    if (!id) return
    setBusy(true)
    setError('')
    try {
      await api(`/api/attendance-sessions/${id}/records/${studentId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      })
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan kehadiran')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Shell>
      <Link
        to={cls ? `/classes/${cls.id}` : '/'}
        className="mb-4 inline-block text-sm font-medium text-primary"
      >
        ← Kembali ke kelas
      </Link>

      {error && <p className="mb-4 text-sm font-medium text-danger">{error}</p>}

      {loading ? (
        <p className="text-muted">Memuat…</p>
      ) : !session || !cls ? (
        <p className="text-muted">Sesi absensi tidak ditemukan.</p>
      ) : (
        <div className="space-y-5">
          <section className="rounded-lg bg-surface p-5 shadow-soft">
            <p className="text-xs font-medium text-primary">{cls.name}</p>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-extrabold">{session.title}</h1>
              <span
                className={`rounded-full px-3 py-1 text-xs font-medium ${
                  isOpen ? 'bg-success/10 text-success' : 'bg-slate-100 text-muted'
                }`}
              >
                {isOpen ? 'Dibuka' : 'Ditutup'}
              </span>
            </div>
            <p className="mt-1 text-sm text-muted">
              {new Date(session.start_at).toLocaleString('id-ID')} s/d{' '}
              {new Date(session.end_at).toLocaleString('id-ID')}
            </p>
          </section>

          {isStudent && student && (
            <section className="rounded-lg bg-surface p-5 shadow-soft">
              <h2 className="font-heading text-lg font-bold">Kehadiranmu</h2>
              <p className="mt-2 text-xl font-extrabold text-primary">
                {attendanceStatusLabel(student.record?.status)}
              </p>
              {student.record?.recorded_at && (
                <p className="text-xs text-muted">
                  Dicatat {new Date(student.record.recorded_at).toLocaleString('id-ID')}
                  {student.record.is_auto ? ' (otomatis)' : ''}
                </p>
              )}
              {!student.record && isOpen && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void checkIn()}
                  className="mt-3 min-h-11 rounded-md bg-primary px-4 py-2 font-semibold text-white shadow-soft disabled:opacity-60"
                >
                  {busy ? 'Menyimpan…' : 'Absen sekarang'}
                </button>
              )}
              {!student.record && !isOpen && (
                <p className="mt-2 text-sm text-muted">Sesi belum dibuka atau sudah ditutup.</p>
              )}
            </section>
          )}

          {staff && (
            <section className="rounded-lg bg-surface p-5 shadow-soft">
              <h2 className="font-heading text-lg font-bold">
                Kehadiran peserta ({staff.students.filter((s) => s.record?.status === 'HADIR').length}/
                {staff.students.length} hadir)
              </h2>
              {staff.students.length === 0 ? (
                <p className="mt-3 text-sm text-muted">Belum ada peserta di rombel ini.</p>
              ) : (
                <ul className="mt-3 divide-y divide-slate-100">
                  {staff.students.map((row) => (
                    <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                      <div>
                        <p className="font-medium">{row.full_name || row.email}</p>
                        <p className="text-xs text-muted">
                          {attendanceStatusLabel(row.record?.status)}
                          {row.record?.is_auto ? ' · otomatis' : ''}
                        </p>
                      </div>
                      <select
                        className="min-h-9 rounded-md border border-slate-300 bg-surface px-2 text-sm"
                        disabled={busy}
                        value={row.record?.status ?? ''}
                        onChange={(e) =>
                          void setStatus(row.id, e.target.value as AttendanceStatus)
                        }
                      >
                        <option value="" disabled>
                          Pilih status
                        </option>
                        {ATTENDANCE_STATUSES.map((status) => (
                          <option key={status} value={status}>
                            {attendanceStatusLabel(status)}
                          </option>
                        ))}
                      </select>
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
