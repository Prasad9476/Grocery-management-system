import { Navigate } from 'react-router-dom';
import { useAuth } from '../utils/helpers';
import { usePermissions } from '../context/PermissionContext';

export const ProtectedRoute = ({ children, requiredRole, requiredPermission }) => {
  const { user, loading } = useAuth();
  const permCtx = usePermissions();
  const hasPermission = permCtx?.hasPermission;
  const permLoading = permCtx?.loading ?? false;

  if (loading || permLoading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-sky-400 border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
          <p className="text-slate-400 text-sm">Loading...</p>
        </div>
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;

  // admin role has unrestricted access
  if (user.role === 'admin') return children;

  // Legacy role check
  if (requiredRole && user.role !== requiredRole) return <Navigate to="/dashboard" replace />;

  // Permission-based RBAC check
  if (requiredPermission && hasPermission && !hasPermission(requiredPermission)) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
};
