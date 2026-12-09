import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './contexts/AuthContext'
import ProtectedRoute from './components/ProtectedRoute'
import LoginPage from './pages/LoginPage'
import ClassesPage from './pages/ClassesPage'
import ClassDetailPage from './pages/ClassDetailPage'
import ModulePage from './pages/ModulePage'
import AssignmentPage from './pages/AssignmentPage'
import QuizPage from './pages/QuizPage'
import GradesPage from './pages/GradesPage'
import AttendancePage from './pages/AttendancePage'
import AdminUsersPage from './pages/AdminUsersPage'

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<ProtectedRoute />}>
            <Route path="/" element={<ClassesPage />} />
            <Route path="/classes/:id" element={<ClassDetailPage />} />
            <Route path="/classes/:id/grades" element={<GradesPage />} />
            <Route path="/attendance/:id" element={<AttendancePage />} />
            <Route path="/modules/:id" element={<ModulePage />} />
            <Route path="/assignments/:id" element={<AssignmentPage />} />
            <Route path="/quizzes/:id" element={<QuizPage />} />
            <Route path="/admin/users" element={<AdminUsersPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
