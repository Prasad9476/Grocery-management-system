import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import { PermissionContext } from '../context/PermissionContext';
import { ProtectedRoute } from './ProtectedRoute';

const renderWithAuthAndPerms = (
  ui,
  { token, user, loading = false, permissions = [], hasPermission } = {}
) => {
  const permCheck = hasPermission || ((perm) => {
    if (user?.role === 'admin') return true;
    if (permissions.includes('*')) return true;
    return permissions.includes(perm);
  });

  return render(
    <MemoryRouter>
      <AuthContext.Provider value={{ token, user, loading, login: () => {}, logout: () => {} }}>
        <PermissionContext.Provider value={{ permissions, roles: [], loading: false, hasPermission: permCheck }}>
          {ui}
        </PermissionContext.Provider>
      </AuthContext.Provider>
    </MemoryRouter>
  );
};

describe('ProtectedRoute', () => {
  it('shows loading when loading', () => {
    renderWithAuthAndPerms(<ProtectedRoute><div>Content</div></ProtectedRoute>, { loading: true });
    expect(screen.getByText('Loading...')).toBeInTheDocument();
  });

  it('redirects to login when no token', () => {
    renderWithAuthAndPerms(<ProtectedRoute><div>Content</div></ProtectedRoute>, { token: null });
    expect(screen.queryByText('Content')).not.toBeInTheDocument();
  });

  it('renders children when authenticated', () => {
    renderWithAuthAndPerms(<ProtectedRoute><div>Dashboard</div></ProtectedRoute>, {
      token: 'abc',
      user: { role: 'staff' }
    });
    expect(screen.getByText('Dashboard')).toBeInTheDocument();
  });

  it('redirects when requiredRole does not match', () => {
    renderWithAuthAndPerms(<ProtectedRoute requiredRole="admin"><div>Admin Only</div></ProtectedRoute>, {
      token: 'abc',
      user: { role: 'staff' }
    });
    expect(screen.queryByText('Admin Only')).not.toBeInTheDocument();
  });

  it('renders children when requiredRole matches', () => {
    renderWithAuthAndPerms(<ProtectedRoute requiredRole="admin"><div>Admin Page</div></ProtectedRoute>, {
      token: 'abc',
      user: { role: 'admin' }
    });
    expect(screen.getByText('Admin Page')).toBeInTheDocument();
  });

  it('redirects when requiredPermission is missing', () => {
    renderWithAuthAndPerms(
      <ProtectedRoute requiredPermission="reports:anomalies"><div>Anomalies</div></ProtectedRoute>,
      {
        token: 'abc',
        user: { role: 'staff' },
        permissions: ['sales:create']
      }
    );
    expect(screen.queryByText('Anomalies')).not.toBeInTheDocument();
  });

  it('renders children when requiredPermission matches', () => {
    renderWithAuthAndPerms(
      <ProtectedRoute requiredPermission="reports:anomalies"><div>Anomalies</div></ProtectedRoute>,
      {
        token: 'abc',
        user: { role: 'manager' },
        permissions: ['reports:anomalies']
      }
    );
    expect(screen.getByText('Anomalies')).toBeInTheDocument();
  });

  it('renders children for admin even if permission is not explicitly listed', () => {
    renderWithAuthAndPerms(
      <ProtectedRoute requiredPermission="reports:anomalies"><div>Admin Anomalies</div></ProtectedRoute>,
      {
        token: 'abc',
        user: { role: 'admin' },
        permissions: []
      }
    );
    expect(screen.getByText('Admin Anomalies')).toBeInTheDocument();
  });
});
