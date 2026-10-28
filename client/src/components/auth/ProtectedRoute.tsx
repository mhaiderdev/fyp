import { Navigate, useLocation } from 'react-router-dom';
import { Spinner } from '../ui/Spinner';
import { useAuth } from '../../context/AuthContext';
import type { Role } from '../../types/auth';

export function ProtectedRoute({
  children,
  roles,
  permission,
}: {
  children: React.ReactNode;
  roles?: Role[];
  permission?: string;
}) {
  const auth = useAuth();
  const location = useLocation();

  if (auth.status === 'loading') {
    return (
      <div className="py-16">
        <Spinner label="Checking session…" />
      </div>
    );
  }

  if (auth.status !== 'authenticated' || !auth.user) {
    // Keep query string (e.g. /boarding/go?token=…) so QR scan still verifies after login.
    const from = `${location.pathname}${location.search || ''}${location.hash || ''}`;
    // Also stash boarding QR token — survives login even if redirect state is lost.
    if (location.pathname.startsWith('/boarding')) {
      try {
        const token = new URLSearchParams(location.search).get('token');
        if (token) sessionStorage.setItem('lgu_pending_boarding_qr', token);
      } catch {
        // ignore
      }
    }
    return <Navigate to="/login" replace state={{ from }} />;
  }

  if (roles && !roles.includes(auth.user.role)) {
    return <Navigate to="/unauthorized" replace />;
  }

  if (permission && !auth.hasPermission(permission)) {
    return <Navigate to="/unauthorized" replace />;
  }

  return children;
}
