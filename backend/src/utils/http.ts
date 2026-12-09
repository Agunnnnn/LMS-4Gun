import type { RequestHandler } from 'express'
import { CLASS_GROUPS, type ClassGroup } from '../types.js'

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

// Express 4 tidak menangkap error dari handler async secara otomatis.
export function asyncHandler(
  fn: RequestHandler,
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next)
  }
}

export function requiredString(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new HttpError(400, `${field} wajib diisi`)
  }
  return value.trim()
}

export function optionalString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null
}

export function parseRole(value: unknown): 'ADMIN' | 'TEACHER' | 'STUDENT' {
  if (value === 'ADMIN' || value === 'TEACHER' || value === 'STUDENT') return value
  throw new HttpError(400, 'Role tidak valid')
}

export function parseClassGroup(value: unknown): ClassGroup {
  if (typeof value === 'string' && (CLASS_GROUPS as readonly string[]).includes(value)) {
    return value as ClassGroup
  }
  throw new HttpError(400, 'Rombel tidak valid')
}

export function optionalClassGroup(value: unknown): ClassGroup | null {
  if (value === null || value === undefined) return null
  return parseClassGroup(value)
}
