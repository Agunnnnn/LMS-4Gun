import { supabaseAdmin } from './supabase.js'
import { HttpError } from '../utils/http.js'
import type { ClassRow, Profile } from '../types.js'

export const CLASS_FIELDS =
  'id, name, description, period_start, period_end, teacher_id, target_class_group, is_archived, created_at'

export async function getClass(id: string): Promise<ClassRow> {
  const { data, error } = await supabaseAdmin
    .from('classes')
    .select(CLASS_FIELDS)
    .eq('id', id)
    .maybeSingle()

  if (error) throw new HttpError(500, 'Gagal mengambil kelas')
  if (!data) throw new HttpError(404, 'Kelas tidak ditemukan')
  return data as ClassRow
}

// Peserta: rombel akun harus cocok dengan rombel sasaran kelas (kelas arsip tertutup).
export function ensureAccess(cls: ClassRow, profile: Profile): void {
  if (profile.role === 'ADMIN' || cls.teacher_id === profile.id) return
  if (
    profile.role === 'STUDENT' &&
    !cls.is_archived &&
    profile.class_group !== null &&
    profile.class_group === cls.target_class_group
  ) {
    return
  }
  throw new HttpError(403, 'Akses ditolak')
}

// Isi kelas: admin atau pengajar pengampu.
export function ensureManage(cls: ClassRow, profile: Profile): void {
  if (profile.role === 'ADMIN' || cls.teacher_id === profile.id) return
  throw new HttpError(403, 'Hanya pengajar kelas atau admin yang boleh melakukan ini')
}

export function ensureAdmin(profile: Profile): void {
  if (profile.role !== 'ADMIN') throw new HttpError(403, 'Hanya admin yang boleh melakukan ini')
}

// Pengajar pengampu harus akun TEACHER yang aktif.
export async function resolveTeacher(id: string): Promise<string> {
  const { data, error } = await supabaseAdmin
    .from('profiles')
    .select('id, role, is_active')
    .eq('id', id)
    .maybeSingle()

  if (error) throw new HttpError(500, 'Gagal memeriksa pengajar')
  if (!data || data.role !== 'TEACHER') throw new HttpError(400, 'Pengajar tidak valid')
  if (!data.is_active) throw new HttpError(400, 'Akun pengajar dinonaktifkan')
  return data.id as string
}
