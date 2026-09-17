import { useState, useEffect, useRef, useContext } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../utils/helpers';
import { AuthContext } from '../context/AuthContext';
import { useOffline } from '../context/OfflineContext';
import { Badge } from './FormElements';
import api from '../services/api';

export const Navbar = ({ onMenuToggle }) => {
  const { user, logout } = useAuth();
  const { storeId, switchStore } = useContext(AuthContext);
  const { isOnline, pending } = useOffline();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [storeMenuOpen, setStoreMenuOpen] = useState(false);
  const [stores, setStores] = useState([]);
  const dropdownRef = useRef(null);

  useEffect(() => {
    if (!user) return;
    api.get('/stores/active').then(res => setStores(res.data.data)).catch(() => {});
  }, [user]);

  useEffect(() => {
    const handleClick = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  if (!user) return null;

  const currentStore = stores.find(s => s.id === storeId);

  return (
    <nav className="h-14 bg-slate-900/95 backdrop-blur-xl border-b border-white/5 flex items-center justify-between px-4 md:px-6 sticky top-0 z-40">
      <div className="flex items-center gap-3">
        <button onClick={onMenuToggle} className="text-slate-400 hover:text-white text-xl md:hidden">☰</button>
        <h1 className="text-lg font-semibold text-white tracking-tight">groceryOS</h1>
      </div>

      <div className="flex items-center gap-4">
        {/* Store switcher badge */}
        {currentStore && stores.length > 1 && (
          <div className="relative">
            <button
              onClick={() => setStoreMenuOpen(o => !o)}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-sky-500/10 border border-sky-500/20 text-xs text-sky-300 hover:bg-sky-500/20 transition-colors"
            >
              🏪 {currentStore.name}
              <span className="text-[10px]">▼</span>
            </button>
            {storeMenuOpen && (
              <div className="absolute right-0 top-full mt-1 w-44 bg-slate-900 border border-white/10 rounded-xl shadow-lg overflow-hidden z-50">
                <div className="p-2">
                  <p className="px-2 py-1 text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Switch store</p>
                  {stores.map(s => (
                    <button key={s.id}
                      onClick={() => { switchStore(s.id); setStoreMenuOpen(false); }}
                      className={`w-full text-left px-3 py-2 text-sm rounded-lg transition-colors ${
                        s.id === storeId
                          ? 'bg-sky-500/15 text-sky-200 font-semibold'
                          : 'text-slate-300 hover:bg-white/5'
                      }`}
                    >
                      {s.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {stores.length === 1 && currentStore && (
          <span className="px-2.5 py-1 rounded-xl bg-sky-500/10 border border-sky-500/20 text-xs text-sky-300 font-semibold">🏪 {currentStore.name}</span>
        )}

        <Badge variant={user.role === 'admin' ? 'info' : 'success'}>{user.role}</Badge>

        {/* Online / offline + pending sync indicator */}
        {!isOnline && (
          <span className="px-2.5 py-1 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300 font-semibold flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
            Offline
            {pending > 0 && ` · ${pending} queued`}
          </span>
        )}
        {isOnline && pending > 0 && (
          <span className="px-2.5 py-1 rounded-xl bg-sky-500/10 border border-sky-500/30 text-xs text-sky-300 font-semibold flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse" />
            Syncing {pending}
          </span>
        )}

        <div className="relative" ref={dropdownRef}>
          <button
            onClick={() => setDropdownOpen(d => !d)}
            className="w-8 h-8 rounded-full bg-gradient-to-br from-sky-500 to-cyan-400 flex items-center justify-center text-sm font-semibold text-white"
          >
            {user.name ? user.name.charAt(0).toUpperCase() : 'U'}
          </button>
          {dropdownOpen && (
            <div className="absolute right-0 top-full mt-2 w-48 bg-slate-900 border border-white/10 rounded-xl shadow-lg overflow-hidden z-50">
              <div className="p-3 border-b border-white/5">
                <p className="text-sm font-medium text-white">{user.name}</p>
                <p className="text-xs text-slate-400">{user.email}</p>
              </div>
              <button onClick={logout} className="w-full text-left px-3 py-2.5 text-sm text-rose-400 hover:bg-white/5">
                Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </nav>
  );
};
