import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { ApiError } from '../services/apiClient';
import * as authService from '../services/authService';
import type { AuthUser, Role } from '../types/auth';

type AuthStatus = 'loading' | 'authenticated' | 'anonymous';

type AuthContextValue = {
  status: AuthStatus;
  user: AuthUser | null;
  permissions: string[];
  login: (email: string, password: string) => Promise<void>;
  applySession: (data: { user: AuthUser; permissions: string[] }) => void;
  logout: () => Promise<void>;
  hasPermission: (permission: string) => boolean;
  hasRole: (...roles: Role[]) => boolean;
  refresh: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);

  const refresh = useCallback(async () => {
    try {
      const data = await authService.fetchCurrentUser();
      setUser(data.user);
      setPermissions(data.permissions);
      setStatus('authenticated');
    } catch (error) {
      setUser(null);
      setPermissions([]);
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        setStatus('anonymous');
        return;
      }
      setStatus('anonymous');
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const applySession = useCallback((data: { user: AuthUser; permissions: string[] }) => {
    setUser(data.user);
    setPermissions(data.permissions);
    setStatus('authenticated');
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const data = await authService.login(email, password);
    applySession(data);
  }, [applySession]);

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } finally {
      setUser(null);
      setPermissions([]);
      setStatus('anonymous');
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      permissions,
      login,
      applySession,
      logout,
      refresh,
      hasPermission: (permission: string) => permissions.includes(permission),
      hasRole: (...roles: Role[]) => (user ? roles.includes(user.role) : false),
    }),
    [status, user, permissions, login, applySession, logout, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
