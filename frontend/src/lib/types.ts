export type Role = 'ADMIN' | 'TEACHER' | 'STUDENT'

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

export interface Member {
  user_id: string
  full_name: string
  email: string
  is_active: boolean
}

export interface MaterialSummary {
  id: string
  title: string
  type: 'FILE' | 'LINK'
  position: number
  external_url?: string | null
  completed: boolean
}

export interface ModuleRow {
  id: string
  class_id: string
  title: string
  description: string | null
  position: number
  materials: MaterialSummary[]
}

export interface SubmissionSummary {
  id: string
  status: 'SUBMITTED' | 'LATE' | 'GRADED'
  score: number | null
  feedback: string | null
  content_text: string | null
  file_path: string | null
  link_url: string | null
  submitted_at: string
  student_name?: string
  student_email?: string
}

export interface AssignmentSummary {
  id: string
  class_id: string
  title: string
  instructions: string | null
  due_at: string | null
  allow_resubmission: boolean
  submission: SubmissionSummary | null
  submissionCount: number
}

export interface QuizSummary {
  id: string
  class_id: string
  title: string
  description: string | null
  due_at: string | null
  is_published: boolean
  questionCount: number
  attempt: { score: number | null; max_score: number | null; status: string } | null
}

export function submissionStatusLabel(status: SubmissionSummary['status']): string {
  if (status === 'GRADED') return '★ Sudah dinilai'
  if (status === 'LATE') return '⏰ Terlambat'
  return '✓ Terkumpul'
}

export type AttendanceStatus = 'HADIR' | 'IZIN' | 'SAKIT' | 'ALPA'

export interface AttendanceRecord {
  id: string
  student_id: string
  status: AttendanceStatus
  is_auto: boolean
  recorded_at: string
}

export interface AttendanceSessionSummary {
  id: string
  class_id: string
  title: string
  start_at: string
  end_at: string
  is_open: boolean
  record: AttendanceRecord | null
  hadirCount: number
}

export function attendanceStatusLabel(status?: AttendanceStatus | null): string {
  if (status === 'HADIR') return 'Hadir'
  if (status === 'IZIN') return 'Izin'
  if (status === 'SAKIT') return 'Sakit'
  if (status === 'ALPA') return 'Alpa'
  return 'Belum absen'
}

export interface ProgressItem {
  student_id: string
  full_name: string
  materials_done: number
  materials_total: number
  assignments_done: number
  assignments_total: number
  quizzes_done: number
  quizzes_total: number
  percent: number
}

export function classGroupLabel(group?: ClassGroup | null): string {
  if (!group) return '—'
  return `Kelas ${group.replace('KELAS_', '')}`
}

// Emoji rombel untuk header kartu kelas (playful, bukan data).
export const GROUP_EMOJI: Record<string, string> = {
  KELAS_1: '🐣',
  KELAS_2: '🌱',
  KELAS_3: '🚀',
  KELAS_4: '🎨',
  KELAS_5: '🔭',
  KELAS_6: '🎓',
}

export function roleLabel(role?: Role): string {
  if (role === 'ADMIN') return 'Admin'
  if (role === 'TEACHER') return 'Pengajar'
  if (role === 'STUDENT') return 'Peserta'
  return ''
}
