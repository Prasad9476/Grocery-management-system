import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import { OfflineProvider } from '../context/OfflineContext';
import { Layout } from './Layout';

const renderLayout = (children) => {
  return render(
    <MemoryRouter>
      <AuthContext.Provider value={{ user: { username: 'test', role: 'staff', store_name: 'Test Store' }, token: 'abc', loading: false }}>
        <OfflineProvider>
          <Layout>{children}</Layout>
        </OfflineProvider>
      </AuthContext.Provider>
    </MemoryRouter>
  );
};

describe('Layout', () => {
  it('renders children', () => {
    renderLayout(<div>Page Content</div>);
    expect(screen.getByText('Page Content')).toBeInTheDocument();
  });

  it('renders navbar elements', () => {
    renderLayout(<div>Test</div>);
    expect(screen.getByText('groceryOS')).toBeInTheDocument();
    expect(screen.getByText('staff')).toBeInTheDocument();
  });

  it('renders sidebar navigation', () => {
    renderLayout(<div>Test</div>);
    expect(screen.getByText('Dashboard')).toBeInTheDocument();
    expect(screen.getByText('POS')).toBeInTheDocument();
    expect(screen.getByText('Products')).toBeInTheDocument();
  });
});
