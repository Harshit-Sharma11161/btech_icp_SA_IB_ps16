import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './components/AuthContext.jsx';
import { ToastProvider } from './components/ToastContext.jsx';
import Navbar from './components/Navbar.jsx';
import LoginPage from './pages/LoginPage.jsx';
import CandidateExamsPage from './pages/candidate/CandidateExamsPage.jsx';
import CandidateExamPage from './pages/candidate/CandidateExamPage.jsx';
import ProctorConsolePage from './pages/proctor/ProctorConsolePage.jsx';
import ProctorSessionPage from './pages/proctor/ProctorSessionPage.jsx';
import AdminDashboardPage from './pages/admin/AdminDashboardPage.jsx';
import ReportsPage from './pages/reports/ReportsPage.jsx';

function ProtectedRoute({ roles, children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div
        data-proctor="1"
        className="min-h-screen flex items-center justify-center text-sm text-slate-400"
      >
        Loading session...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) {
    const fallback =
      user.role === 'ADMIN' ? '/admin' : user.role === 'PROCTOR' ? '/proctor' : '/candidate';
    return <Navigate to={fallback} replace />;
  }
  return children;
}

function AppRoutes() {
  const { user } = useAuth();
  const homePath = !user
    ? '/login'
    : user.role === 'ADMIN'
      ? '/admin'
      : user.role === 'PROCTOR'
        ? '/proctor'
        : '/candidate';

  return (
    <div data-proctor="1" className="min-h-screen bg-[#0F172A] text-[#E2E8F0]">
      <Navbar />
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/candidate"
          element={
            <ProtectedRoute roles={['CANDIDATE']}>
              <CandidateExamsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/candidate/exam/:examId"
          element={
            <ProtectedRoute roles={['CANDIDATE']}>
              <CandidateExamPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/proctor"
          element={
            <ProtectedRoute roles={['PROCTOR', 'ADMIN']}>
              <ProctorConsolePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/proctor/session/:sessionId"
          element={
            <ProtectedRoute roles={['PROCTOR', 'ADMIN']}>
              <ProctorSessionPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin"
          element={
            <ProtectedRoute roles={['ADMIN']}>
              <AdminDashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/reports"
          element={
            <ProtectedRoute roles={['PROCTOR', 'ADMIN']}>
              <ReportsPage />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to={homePath} replace />} />
      </Routes>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <AppRoutes />
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
