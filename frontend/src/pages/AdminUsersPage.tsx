import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import Shell from '../components/Shell'
import { useAuth } from '../contexts/AuthContext'
import { api } from '../lib/api'
import { CLASS_GROUPS, classGroupLabel, roleLabel, type ClassGroup, type Profile, type Role } from '../lib/types'
import { isDev, normalizeEmail } from '../lib/devEmail'

const inputClass =
  'w-full rounded-md border border-slate-300 bg-surface px-3 py-2 text-base outline-none focus:border-primary'
const primaryBtn =
  'min-h-11 rounded-md bg-primary px-4 py-2 font-semibold text-white shadow-soft disabled:opacity-60'
const secondaryBtn =
  'min-h-11 rounded-md border border-slate-300 bg-surface px-3 py-2 text-sm font-medium disabled:opacity-60'

function UserRow({
  user,
  isSelf,
  onUpdated,
}: {
  user: Profile
  isSelf: boolean
  onUpdated: (next: Profile) => void
}) {
  const [role, setRole] = useState<Role>(user.role)
  const [group, setGroup] = useState<ClassGroup | ''>(user.class_group ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function saveRole() {
    setBusy(true)
    setError('')
    try {
      const result = await api<{ user: Profile }>(`/api/admin/users/${user.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          role,
          class_group: role === 'STUDENT' ? group || null : null,
        }),
      })
      onUpdated(result.user)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan role')
    } finally {
      setBusy(false)
    }
  }

  async function toggleActive() {
    const message = user.is_active
      ? `Nonaktifkan akun ${user.full_name}? Akun tidak bisa login, data historis tetap tersimpan.`
      : `Aktifkan kembali akun ${user.full_name}?`
    if (!confirm(message)) return
    setBusy(true)
    setError('')
    try {
      const result = await api<{ user: Profile }>(`/api/admin/users/${user.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !user.is_active }),
      })
      onUpdated(result.user)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengubah status akun')
    } finally {
      setBusy(false)
    }
  }

  const roleChanged = role !== user.role
  const groupChanged = (group || null) !== user.class_group
  const dirty = roleChanged || (role === 'STUDENT' && groupChanged)

  return (
    <li className="rounded-lg bg-surface p-4 shadow-soft">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-heading font-bold">
            {user.full_name || '(tanpa nama)'} {isSelf && <span className="text-muted">(kamu)</span>}
          </p>
          <p className="text-sm text-muted">{user.email}</p>
          <p className={`mt-1 text-sm font-medium ${user.is_active ? 'text-success' : 'text-danger'}`}>
            {user.is_active ? 'Aktif' : 'Nonaktif'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            className={`${inputClass} w-auto`}
            value={role}
            disabled={isSelf || busy}
            onChange={(e) => setRole(e.target.value as Role)}
            aria-label={`Role untuk ${user.full_name}`}
          >
            <option value="STUDENT">Peserta</option>
            <option value="TEACHER">Pengajar</option>
            <option value="ADMIN">Admin</option>
          </select>
          {role === 'STUDENT' && (
            <select
              className={`${inputClass} w-auto`}
              value={group}
              disabled={busy}
              onChange={(e) => setGroup(e.target.value as ClassGroup | '')}
              aria-label={`Rombel untuk ${user.full_name}`}
            >
              <option value="">Belum ada rombel</option>
              {CLASS_GROUPS.map((item) => (
                <option key={item} value={item}>
                  {classGroupLabel(item)}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            disabled={!dirty || busy}
            onClick={() => void saveRole()}
            className={secondaryBtn}
          >
            Simpan
          </button>
          <button
            type="button"
            disabled={isSelf || busy}
            onClick={() => void toggleActive()}
            className="min-h-11 rounded-md border border-danger/40 px-3 py-2 text-sm font-medium text-danger disabled:opacity-40"
          >
            {user.is_active ? 'Nonaktifkan' : 'Aktifkan'}
          </button>
        </div>
      </div>
      <p className="mt-1 text-xs text-muted">
        Role saat ini: {roleLabel(user.role)}
        {user.role === 'STUDENT' && ` · ${classGroupLabel(user.class_group)}`}
      </p>
      {error && <p className="mt-2 text-sm font-medium text-danger">{error}</p>}
    </li>
  )
}

export default function AdminUsersPage() {
  const { profile } = useAuth()
  const [users, setUsers] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const [email, setEmail] = useState('')
  const [fullName, setFullName] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<Role>('STUDENT')
  const [group, setGroup] = useState<ClassGroup | ''>('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const result = await api<{ users: Profile[] }>('/api/admin/users')
      setUsers(result.users)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat pengguna')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  if (profile && profile.role !== 'ADMIN') {
    return <Navigate to="/" replace />
  }

  async function createUser(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          email: normalizeEmail(email),
          full_name: fullName,
          password,
          role,
          class_group: role === 'STUDENT' ? group || null : null,
        }),
      })
      setEmail('')
      setFullName('')
      setPassword('')
      setRole('STUDENT')
      setGroup('')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat akun')
    } finally {
      setBusy(false)
    }
  }

  function replaceUser(next: Profile) {
    setUsers((current) => current.map((item) => (item.id === next.id ? next : item)))
  }

  return (
    <Shell>
      <h1 className="mb-4 text-2xl font-extrabold">Kelola Akun</h1>

      {error && <p className="mb-4 text-sm font-medium text-danger">{error}</p>}

      <form onSubmit={createUser} className="mb-6 space-y-3 rounded-lg bg-surface p-4 shadow-soft">
        <h2 className="font-heading text-lg font-bold">Buat akun baru</h2>
        <p className="text-sm text-muted">
          Akun dibuat langsung oleh admin. Tidak ada pendaftaran bebas.
        </p>
        <input
          className={inputClass}
          type={isDev ? 'text' : 'email'}
          required
          placeholder={isDev ? 'Email atau nama pendek (mis. guru)' : 'Email'}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <input
          className={inputClass}
          required
          placeholder="Nama lengkap"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
        />
        <input
          className={inputClass}
          type="password"
          required
          minLength={6}
          placeholder="Password awal (min. 6 karakter)"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <select className={inputClass} value={role} onChange={(e) => setRole(e.target.value as Role)}>
          <option value="STUDENT">Peserta</option>
          <option value="TEACHER">Pengajar</option>
          <option value="ADMIN">Admin</option>
        </select>
        {role === 'STUDENT' && (
          <select
            className={inputClass}
            value={group}
            onChange={(e) => setGroup(e.target.value as ClassGroup | '')}
            aria-label="Rombel peserta"
          >
            <option value="">Rombel: belum ditentukan</option>
            {CLASS_GROUPS.map((item) => (
              <option key={item} value={item}>
                Rombel: {classGroupLabel(item)}
              </option>
            ))}
          </select>
        )}
        <button type="submit" disabled={busy} className={primaryBtn}>
          {busy ? 'Menyimpan…' : 'Buat akun'}
        </button>
      </form>

      <h2 className="mb-2 font-heading text-lg font-bold">Daftar pengguna</h2>
      {loading ? (
        <p className="text-muted">Memuat…</p>
      ) : users.length === 0 ? (
        <p className="rounded-lg bg-surface p-4 text-muted shadow-soft">Belum ada pengguna.</p>
      ) : (
        <ul className="space-y-3">
          {users.map((user) => (
            <UserRow
              key={user.id}
              user={user}
              isSelf={user.id === profile?.id}
              onUpdated={replaceUser}
            />
          ))}
        </ul>
      )}
    </Shell>
  )
}
