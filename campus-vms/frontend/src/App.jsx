import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import Navbar from './components/Navbar';
import ProtectedRoute from './components/ProtectedRoute';
import Home from './pages/public/Home';
import SelfRegister from './pages/public/SelfRegister';
import DigitalPass from './pages/public/DigitalPass';
import Login from './pages/Login';
import AdminDashboard from './pages/admin/AdminDashboard';
import StaffDashboard from './pages/staff/StaffDashboard';
import GateDashboard from './pages/security/GateDashboard';

const PAGE_TITLES = {
  '/': 'Home | Campus VMS',
  '/register': 'Register Visit | Campus VMS',
  '/login': 'Sign In | Campus VMS',
  '/admin': 'Admin Dashboard | Campus VMS',
  '/staff': 'Staff Portal | Campus VMS',
  '/security': 'Gate Dashboard | Campus VMS',
};

export default function App() {
  const location = useLocation();

  useEffect(() => {
    if (location.pathname.startsWith('/pass/')) {
      document.title = 'Digital Visitor Pass | Campus VMS';
      return;
    }
    document.title = PAGE_TITLES[location.pathname] || 'Campus VMS';
  }, [location.pathname]);

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900">
      <Navbar />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/register" element={<SelfRegister />} />
        <Route path="/pass/:id" element={<DigitalPass />} />
        <Route path="/login" element={<Login />} />
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <AdminDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/staff"
          element={
            <ProtectedRoute allowedRoles={['STAFF']}>
              <StaffDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/security"
          element={
            <ProtectedRoute allowedRoles={['SECURITY', 'ADMIN']}>
              <GateDashboard />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  );
}
