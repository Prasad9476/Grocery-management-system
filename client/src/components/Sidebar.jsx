import { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../utils/helpers';
import { usePermissions } from '../context/PermissionContext';

const links = [
  { to: '/dashboard', label: 'Dashboard', icon: '📊', permission: null },
  { to: '/pos', label: 'POS', icon: '🛒', permission: 'sales:create' },
  { to: '/products', label: 'Products', icon: '📦', permission: 'products:read' },
  { to: '/categories', label: 'Categories', icon: '🏷️', permission: 'categories:read' },
  { to: '/sales', label: 'Sales', icon: '📋', permission: 'sales:read' },
  { to: '/reconciliation', label: 'Reconciliation', icon: '🧮', permission: 'reconciliations:read' },
  { to: '/stock-adjustments', label: 'Adjustments', icon: '🔧', permission: 'stock-adjustments:read' },
  { to: '/purchases', label: 'Purchases', icon: '📥', permission: 'purchases:read' },
  { to: '/suppliers', label: 'Suppliers', icon: '🏭', permission: 'suppliers:read' },
  { to: '/transfers', label: 'Transfers', icon: '🔄', permission: 'stores:transfer' },
  { to: '/po-suggestions', label: 'PO Suggestions', icon: '💡', permission: 'reports:po-suggestions' },
  { to: '/whatsapp', label: 'WhatsApp', icon: '💬', permission: 'whatsapp:send' },
  { to: '/ai', label: 'AI Assistant', icon: '✨', permission: 'reports:read' },
  { to: '/reports', label: 'Reports', icon: '📈', permission: 'reports:read' },
  { to: '/anomalies', label: 'Anomalies', icon: '🚨', permission: 'reports:anomalies' },
  { to: '/stores', label: 'Stores', icon: '🏪', permission: 'stores:read' },
  { to: '/users', label: 'Users', icon: '👥', permission: 'users:read' },
  { to: '/roles', label: 'Roles', icon: '🔑', permission: 'roles:read' },
];

export const Sidebar = ({ collapsed, setCollapsed }) => {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const permCtx = usePermissions();
  const hasPermission = permCtx?.hasPermission;
  const [hovered, setHovered] = useState(false);

  const visibleLinks = links.filter(link => {
    if (!link.permission && !link.roles) return true;
    if (user?.role === 'admin') return true;
    if (link.roles && !link.roles.includes(user?.role)) return false;
    if (link.permission && hasPermission && !hasPermission(link.permission)) return false;
    return true;
  });

  return (
    <aside
      className={`relative flex-shrink-0 transition-all duration-300 h-screen sticky top-0 z-30 bg-slate-900/95 backdrop-blur-xl border-r border-white/5 ${collapsed ? 'w-16' : 'w-56'}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <button
        onClick={() => setCollapsed(c => !c)}
        className="absolute top-4 right-3 p-1 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 text-xs transition-colors z-50"
        title={collapsed ? 'Expand' : 'Collapse'}
      >
        {collapsed ? '›' : '‹'}
      </button>

      <div className={`pt-16 pb-4 px-2 space-y-1 h-full overflow-y-auto scrollbar-thin`}>
        {visibleLinks.map(link => {
          const active = pathname === link.to;
          const showLabel = hovered && collapsed;
          return (
            <Link
              key={link.to}
              to={link.to}
              className={`group relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all
                ${active
                  ? 'bg-sky-500/20 text-sky-300 border border-sky-500/20'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-white/5 border border-transparent'
                }`}
              title={collapsed ? link.label : ''}
            >
              <span className="text-lg">{link.icon}</span>
              <span className={`whitespace-nowrap overflow-hidden transition-all duration-200 ${collapsed && !showLabel ? 'w-0 opacity-0' : 'w-auto opacity-100'}`}>
                {link.label}
              </span>
            </Link>
          );
        })}
      </div>
    </aside>
  );
};
