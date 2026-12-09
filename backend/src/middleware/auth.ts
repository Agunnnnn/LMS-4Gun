import type { NextFunction, Request, Response } from 'express'
import { supabaseAdmin } from '../lib/supabase.js'
import type { Profile, Role } from '../types.js'

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      profile?: Profile
    }
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization
  const token = header?.startsWith('Bearer ') ? header.slice(7) : null

  if (!token) {
    return res.status(401).json({ error: 'Tidak ada sesi. Silakan login.' })
  }

  const { data, error } = await supabaseAdmin.auth.getUser(token)
  if (error || !data.user) {
    return res.status(401).json({ error: 'Sesi tidak valid atau sudah berakhir.' })
  }

  const { data: profile, error: profileError } = await supabaseAdmin
    .from('profiles')
    .select('id, full_name, email, role, class_group, is_active')
    .eq('id', data.user.id)
    .single()

  if (profileError || !profile) {
    return res.status(403).json({ error: 'Profil tidak ditemukan.' })
  }

  if (!profile.is_active) {
    return res.status(403).json({ error: 'Akun dinonaktifkan.' })
  }

  req.profile = profile as Profile
  next()
}

export function requireRole(...roles: Role[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.profile || !roles.includes(req.profile.role)) {
      return res.status(403).json({ error: 'Akses ditolak.' })
    }
    next()
  }
}
