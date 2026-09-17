import { createContext, useState, useEffect, useContext } from 'react';
import { AuthContext } from './AuthContext';
import api from '../services/api';

export const PermissionContext = createContext();

export const PermissionProvider = ({ children }) => {
  const { user, token } = useContext(AuthContext);
  const [permissions, setPermissions] = useState([]);
  const [roles, setRoles] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!token) { setPermissions([]); setRoles([]); setLoading(false); return; }

    // If user is admin, give a wildcard: admin always has every permission
    if (user?.role === 'admin') {
      setPermissions(['*']);
      setRoles(user.roleNames || [{ name: 'admin', is_system: true, description: 'Full system access' }]);
      setLoading(false);
      return;
    }

    if (user?.permissions) {
      setPermissions(user.permissions);
      setRoles(user.roleNames || [user.role]);
      setLoading(false);
      return;
    }

    setLoading(true);
    api.get('/roles')
      .then(res => {
        const roleList = res.data.data || [];
        setRoles(roleList);
        const matched = roleList.find(r => r.name === user?.role);
        if (matched?.permissions) {
          setPermissions(matched.permissions.map(p => p.name || p));
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [user, token]);

  const hasPermission = (perm) => {
    if (!perm) return true;
    if (user?.role === 'admin') return true;
    if (permissions.includes('*')) return true;
    if (Array.isArray(perm)) {
      return perm.some(p => permissions.includes(p));
    }
    return permissions.includes(perm);
  };

  return (
    <PermissionContext.Provider value={{ permissions, roles, loading, hasPermission }}>
      {children}
    </PermissionContext.Provider>
  );
};

export const usePermissions = () => useContext(PermissionContext);
