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
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (roles && !roles.includes(auth.user.role)) {
    return <Navigate to="/unauthorized" replace />;
  }

  if (permission && !auth.hasPermission(permission)) {
    return <Navigate to="/unauthorized" replace />;
  }

  return children;
}
