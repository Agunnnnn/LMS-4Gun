import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { supabase } from '../lib/supabase'
import { api } from '../lib/api'
import type { Profile } from '../lib/types'

interface AuthContextValue {
  profile: Profile | null
  loading: boolean
  login: (email: string, password: string) => Promise<void>
  loginAs: (email: string, hint?: Omit<Profile, 'id' | 'is_active'>) => Promise<void>
  logout: () => Promise<void>
  refreshProfile: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  // Login dan onAuthStateChange bisa memanggil refresh bersamaan; satu permintaan saja.
  const pendingProfile = useRef<Promise<void> | null>(null)

  const refreshProfile = useCallback(async () => {
    if (pendingProfile.current) return pendingProfile.current
    const run = (async () => {
      try {
        const me = await api<Profile>('/api/me')
        setProfile(me)
      } catch {
        setProfile(null)
        await supabase?.auth.signOut()
      } finally {
        pendingProfile.current = null
      }
    })()
    pendingProfile.current = run
    return run
  }, [])

  useEffect(() => {
    if (!supabase) {
      setLoading(false)
      return
    }

    let active = true

    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return
      if (data.session) await refreshProfile()
      setLoading(false)
    })

    const { data: subscription } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (!active) return
      if (session) await refreshProfile()
      else setProfile(null)
    })

    return () => {
      active = false
      subscription.subscription.unsubscribe()
    }
  }, [refreshProfile])

  const login = useCallback(
    async (email: string, password: string) => {
      if (!supabase) throw new Error('Supabase belum dikonfigurasi.')
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) throw new Error('Email atau password salah.')
      await refreshProfile()
    },
    [refreshProfile],
  )

  // shortc: login cepat mode dev lewat magic link, hanya dipakai halaman login dev
  const loginAs = useCallback(
    async (email: string, hint?: Omit<Profile, 'id' | 'is_active'>) => {
      if (!supabase) throw new Error('Supabase belum dikonfigurasi.')
      const { token_hash } = await api<{ token_hash: string }>('/dev/login', {
        method: 'POST',
        body: JSON.stringify({ email }),
      })
      const { data, error } = await supabase.auth.verifyOtp({ token_hash, type: 'magiclink' })
      if (error || !data.user) throw new Error('Gagal masuk sebagai akun uji.')
      // Data akun demo sudah diketahui: tampilkan langsung, lalu segarkan di latar belakang.
      if (hint) setProfile({ ...hint, id: data.user.id, is_active: true })
      await refreshProfile()
    },
    [refreshProfile],
  )

  const logout = useCallback(async () => {
    await supabase?.auth.signOut()
    setProfile(null)
  }, [])

  return (
    <AuthContext.Provider value={{ profile, loading, login, loginAs, logout, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth harus dipakai di dalam AuthProvider')
  return context
}
