import { Navigate, useLocation } from 'react-router-dom';
import { getDashboardPath, useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ allowedRoles, children }) {
  const { user, loading, isAuthenticated } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <main id="main-content" className="mx-auto max-w-4xl px-4 py-16 text-center">
        <p className="text-base font-medium text-slate-700">Verifying your session…</p>
        <progress className="mt-4 h-2 w-48" aria-label="Verifying authentication" />
      </main>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={getDashboardPath(user.role)} replace />;
  }

  return children;
}
