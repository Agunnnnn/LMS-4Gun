# 4Gun NextLearn

**NextLearn** adalah sistem manajemen pembelajaran (*Learning Management System* / LMS) ringan, *mobile-first*, dan ramah anak untuk **Sekolah Dasar (Kelas 1–6)**. Dirancang dengan pendekatan **Playful Professional** agar menyenangkan bagi siswa SD namun tetap rapi dan terstruktur untuk guru dan admin sekolah.

---

## Fitur Utama

### 1. Peran & Hak Akses (*Role-Based Access Control*)
- **Admin (`ADMIN`)**: mengelola akun pengguna, peran (`ADMIN`, `TEACHER`, `STUDENT`), rombel siswa (`KELAS_1`–`KELAS_6`), kelas mata pelajaran, serta ringkasan laporan.
- **Pengajar (`TEACHER`)**: mengelola kelas yang diampu, menyusun pertemuan/modul, mengunggah materi, membuat tugas & kuis, mengelola sesi absensi, serta memberi nilai dan *feedback*.
- **Peserta (`STUDENT`)**: mengakses kelas sesuai rombelnya, membaca materi per pertemuan, mengerjakan tugas & kuis, melihat progres belajar (%), dan memantau nilai.

### 2. Pembelajaran Terstruktur per Pertemuan
- **Kelas & Mata Pelajaran**: mendukung pengelolaan kelas per tingkat **Kelas 1 – Kelas 6** (mis. Bahasa Indonesia, Matematika, Pendidikan Pancasila).
- **Pertemuan 1–5**: setiap kelas memiliki daftar pertemuan berurutan yang berisi:
  - **Materi** (tautan eksternal atau unggahan file privat hingga 20 MB melalui Supabase Storage *private bucket* dengan *signed URL*).
  - **Tugas** (dukungan tenggat, status *Terkumpul* / *Terlambat* / *Dinilai*, dan kirim ulang sebelum dinilai).
  - **Kuis Pilihan Ganda** (penilaian otomatis setelah dikerjakan).
- **Notifikasi Ramah Siswa**: jika guru pengampu belum menambahkan modul ajar, tugas, atau kuis di suatu pertemuan, siswa langsung mendapat pemberitahuan yang menyebutkan nama guru pengampu untuk konfirmasi.

### 3. Progres, Penilaian, & Absensi
- **Pelacakan Progres Belajar (%)**: menghitung otomatis penyelesaian materi, tugas, dan kuis per siswa.
- **Absensi Sesi**: mencatat kehadiran otomatis saat siswa menyelesaikan aktivitas dalam rentang waktu sesi, serta mendukung pembaruan manual oleh pengajar.
- **Rekap Nilai & Audit Log**: pengajar/admin dapat melihat rekap nilai kelas, dengan pencatatan audit untuk perubahan nilai dan status absensi.

### 4. Antarmuka Mobile-First & Aksesibilitas
- **Navigasi Mobile**: *Bottom Navigation Bar* dengan target sentuh minimal `44×44px` agar nyaman dijangkau di layar ponsel.
- **Light & Dark Mode**: sakelar tema beranimasi siang–malam (versi pil penuh di desktop/login dan versi ringkas di bottom bar mobile).
- **Animasi Transisi**: transisi *shared element* berbasis **View Transitions API** saat berpindah dari daftar kelas ke detail kelas maupun ke halaman pertemuan (otomatis menghormati `prefers-reduced-motion`).
- **Halaman Login**: dilengkapi mode **Pilih Cepat Akun Demo** (mode development) dengan pop-up indikator loading agar mudah diuji oleh guru maupun pengembang.

---

## Tech Stack

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, React Router v6
- **Backend**: Node.js, Express, TypeScript (`tsx` untuk development)
- **Database, Auth & Storage**: Supabase (Managed PostgreSQL + RLS, Supabase Auth, Private Storage Bucket)
- **Containerization**: Docker & Docker Compose

---

## Struktur Direktori

```text
NextLearn/
├── backend/                  # Express + TypeScript API server (port 3000)
│   └── src/
│       ├── lib/              # Konfigurasi env, Supabase admin client, validasi akses kelas
│       ├── middleware/       # Autentikasi JWT Supabase & validasi profil
│       ├── routes/           # Endpoint API (classes, modules, assignments, quizzes, attendance, dll.)
│       └── utils/            # Helper HTTP & error handling
├── frontend/                 # React + Vite SPA (port 5173)
│   ├── public/               # Aset statis (logo & favicon)
│   └── src/
│       ├── components/       # Shell layout, ThemeToggle, ProtectedRoute
│       ├── contexts/         # AuthContext (Supabase Auth + profil)
│       ├── lib/              # API client, theme helper, View Transitions helper, types
│       └── pages/            # Halaman Login, Classes, ClassDetail, Module, Assignment, Quiz, Grades, Attendance, AdminUsers
├── supabase/
│   ├── schema.sql            # Skema database utama + enum + RLS policies
│   └── migrations/           # Migrasi tambahan (rombel, material progress)
├── docker-compose.yml        # Orkestrasi container frontend & backend
├── PRD-NextLearn-v1-20261208.md
├── design.md                 # Pedoman UI/UX ("Playful Professional")
└── tech_stack.md             # Acuan arsitektur & teknis
```

---

## Cara Menjalankan Project

### 1. Siapkan Database Supabase
1. Buat project baru di [Supabase](https://supabase.com/).
2. Jalankan SQL dari [`supabase/schema.sql`](supabase/schema.sql) di **Supabase SQL Editor**, lalu jalankan file di [`supabase/migrations/`](supabase/migrations/).
3. Buat *Private Storage Bucket* bernama `nextlearn-files` di Supabase Storage.

### 2. Konfigurasi Variabel Lingkungan (`.env`)
Buat file `.env` di root direktori project:

```env
NODE_ENV=development
PORT=3000
FRONTEND_ORIGIN=http://localhost:5173

# Supabase Configuration
SUPABASE_URL=https://your-project-id.supabase.co
SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
SUPABASE_STORAGE_BUCKET=nextlearn-files

# Frontend Vite Env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

> **Catatan keamanan:** Jangan pernah membagikan atau meng-commit `SUPABASE_SERVICE_ROLE_KEY` ke repositori. Kunci ini hanya digunakan oleh backend.

### 3. Jalankan dengan Docker (Disarankan)

```bash
# Build image dan jalankan backend + frontend
docker compose up --build

# Jalankan di latar belakang
docker compose up -d

# Lihat log
docker compose logs -f

# Hentikan container
docker compose down
```

Setelah berjalan:
- **Frontend**: `http://localhost:5173`
- **Backend API**: `http://localhost:3000` (`GET /health` untuk cek status server)

### 4. Atau Jalankan Tanpa Docker

```bash
# Terminal 1 — Backend
cd backend
npm install
npm run dev

# Terminal 2 — Frontend
cd frontend
npm install
npm run dev
```

---

## Verifikasi Build

```bash
# Build TypeScript backend
cd backend && npm run build

# Typecheck & production build frontend
cd frontend && npm run build
```

---

Dibuat oleh **4Gunn** — [github.com/Agunnnnn](https://github.com/Agunnnnn)
