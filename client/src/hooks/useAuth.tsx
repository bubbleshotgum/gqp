import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { api, tokenStore } from '../api/client';
import type { AuthResponse, User } from '../types';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login(email: string, password: string): Promise<void>;
  register(input: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
    passwordConfirm: string;
    role?: 'patient' | 'doctor';
    specialtyCode?: string;
    experienceYears?: number;
  }): Promise<void>;
  logout(): Promise<void>;
  refreshUser(): Promise<void>;
  setUser(user: User): void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const bootstrap = async () => {
      if (!tokenStore.access) {
        setLoading(false);
        return;
      }
      try {
        const { user: current } = await api.me();
        setUserState(current);
      } catch {
        tokenStore.clear();
      } finally {
        setLoading(false);
      }
    };
    void bootstrap();
  }, []);

  const storeSession = useCallback((data: AuthResponse) => {
    tokenStore.set(data.accessToken, data.refreshToken);
    setUserState(data.user);
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const data = await api.login({ email, password });
      storeSession(data);
    },
    [storeSession],
  );

  const register = useCallback(
    async (input: {
      firstName: string;
      lastName: string;
      email: string;
      password: string;
      passwordConfirm: string;
      role?: 'patient' | 'doctor';
      specialtyCode?: string;
      experienceYears?: number;
    }) => {
      const data = await api.register(input);
      storeSession(data);
    },
    [storeSession],
  );

  const logout = useCallback(async () => {
    const refreshToken = tokenStore.refresh;
    if (refreshToken) {
      try {
        await api.logout(refreshToken);
      } catch {
        /* сессия уже завершена на сервере */
      }
    }
    tokenStore.clear();
    setUserState(null);
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const { user: current } = await api.me();
      setUserState(current);
    } catch {
      setUserState(null);
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      login,
      register,
      logout,
      refreshUser,
      setUser: setUserState,
    }),
    [user, loading, login, register, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth должен использоваться внутри AuthProvider');
  }
  return context;
}
