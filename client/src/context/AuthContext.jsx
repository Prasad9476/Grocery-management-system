import { createContext, useState, useEffect } from 'react';
import api from '../services/api';

export const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem('token'));
  const [storeId, setStoreId] = useState(() => localStorage.getItem('storeId') || null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (token) {
      api.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      setLoading(true);
      api.get('/auth/me')
        .then(res => {
          if (res.data.success) {
            const u = res.data.data;
            setUser(u);
            // On first login, set storeId to user's assigned store (UUID string;
            // store ids are UUIDs, never numeric — do not parseInt them).
            const savedStore = localStorage.getItem('storeId');
            const initialStoreId = savedStore || u.store_id || null;
            setStoreId(initialStoreId);
            localStorage.setItem('storeId', initialStoreId);
            if (initialStoreId) {
              api.defaults.headers.common['X-Store-Id'] = String(initialStoreId);
            } else {
              delete api.defaults.headers.common['X-Store-Id'];
            }
          } else {
            logout();
          }
        })
        .catch(() => logout())
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, []);

  const switchStore = (newStoreId) => {
    setStoreId(newStoreId);
    localStorage.setItem('storeId', newStoreId);
    api.defaults.headers.common['X-Store-Id'] = String(newStoreId);
  };

  const login = async (credentials) => {
    const response = await api.post('/auth/login', credentials);
    if (response.data.success) {
      // The login endpoint returns the user fields directly on data (no nested
      // `user` object), alongside the JWT.
      const u = response.data.data;
      const newToken = u.token;
      setToken(newToken);
      localStorage.setItem('token', newToken);
      setUser(u);
      const initialStoreId = u.store_id || null;
      setStoreId(initialStoreId);
      localStorage.setItem('storeId', initialStoreId);
      api.defaults.headers.common['Authorization'] = `Bearer ${newToken}`;
      if (initialStoreId) {
        api.defaults.headers.common['X-Store-Id'] = String(initialStoreId);
      } else {
        delete api.defaults.headers.common['X-Store-Id'];
      }
    }
    return response.data;
  };

  const logout = () => {
    setUser(null);
    setToken(null);
    setStoreId(null);
    localStorage.removeItem('token');
    localStorage.removeItem('storeId');
    delete api.defaults.headers.common['Authorization'];
    delete api.defaults.headers.common['X-Store-Id'];
  };

  return (
    <AuthContext.Provider value={{ user, token, storeId, switchStore, login, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
};
