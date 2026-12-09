import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'

export default function ProtectedRoute() {
  const { profile, loading } = useAuth()

  if (loading) {
    return <div className="p-8 text-center text-muted">Memuat…</div>
  }
  if (!profile) {
    return <Navigate to="/login" replace />
  }
  return <Outlet />
}
