export type Role = 'ADMIN' | 'TEACHER' | 'STUDENT'

// Rombel SD. Urutan ini juga dipakai frontend untuk pilihan dropdown.
export const CLASS_GROUPS = [
  'KELAS_1',
  'KELAS_2',
  'KELAS_3',
  'KELAS_4',
  'KELAS_5',
  'KELAS_6',
] as const

export type ClassGroup = (typeof CLASS_GROUPS)[number]

export interface Profile {
  id: string
  full_name: string
  email: string
  role: Role
  class_group: ClassGroup | null
  is_active: boolean
}

export interface ClassRow {
  id: string
  name: string
  description: string | null
  period_start: string | null
  period_end: string | null
  teacher_id: string
  target_class_group: ClassGroup
  is_archived: boolean
  created_at: string
}
