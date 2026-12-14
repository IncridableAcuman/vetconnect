import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  ApiClientError,
  clearLocalSession,
  getAccessToken,
  onSessionChange,
  postAuth,
  refreshSession,
  setAccessToken,
} from '@/shared/api/apiClient';
import type {
  AuthSessionData,
  LoginInput,
  RegisterInput,
} from '@/shared/types/auth';
import type { UserProfile } from '@/entities/user/model';
import { updateCurrentUser } from '@/entities/user/api';

type AuthStatus = 'authenticated' | 'anonymous';

export interface AuthContextValue {
  user: UserProfile | null;
  status: AuthStatus;
  isRestoring: boolean;
  login: (input: LoginInput) => Promise<UserProfile>;
  register: (input: RegisterInput) => Promise<UserProfile>;
  logout: () => Promise<void>;
  ensureSession: () => Promise<boolean>;
  updateProfile: (input: {
    firstName: string;
    lastName: string;
    email?: string;
  }) => Promise<UserProfile>;
  setUser: (user: UserProfile | null) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);
  const restorePromise = useRef<Promise<boolean> | null>(null);

  useEffect(() => {
    return onSessionChange((session: AuthSessionData | null) => {
      setUser(session?.user ?? null);
    });
  }, []);

  const login = useCallback(async (input: LoginInput) => {
    const session = await postAuth<AuthSessionData>('/auth/login', input);
    setUser(session.user);
    return session.user;
  }, []);

  const register = useCallback(async (input: RegisterInput) => {
    const session = await postAuth<AuthSessionData>('/auth/register', input);
    setUser(session.user);
    return session.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await postAuth<void>('/auth/logout');
    } catch (error) {
      if (!(error instanceof ApiClientError) || error.status >= 500) {
        // Local state is still cleared so the user always leaves the session.
        // eslint-disable-next-line no-console
        console.warn('Logout request failed', error);
      }
    } finally {
      clearLocalSession();
      setAccessToken(null);
      setUser(null);
    }
  }, []);

  const ensureSession = useCallback(async () => {
    if (user && getAccessToken()) {
      return true;
    }
    if (restorePromise.current) {
      return restorePromise.current;
    }

    setIsRestoring(true);
    restorePromise.current = refreshSession()
      .then((session) => {
        if (session) {
          setUser(session.user);
          return true;
        }
        setUser(null);
        return false;
      })
      .finally(() => {
        restorePromise.current = null;
        setIsRestoring(false);
      });

    return restorePromise.current;
  }, [user]);

  const updateProfile = useCallback(
    async (input: { firstName: string; lastName: string; email?: string }) => {
      const updated = await updateCurrentUser(input);
      setUser(updated);
      return updated;
    },
    [],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      status: user ? 'authenticated' : 'anonymous',
      isRestoring,
      login,
      register,
      logout,
      ensureSession,
      updateProfile,
      setUser,
    }),
    [user, isRestoring, login, register, logout, ensureSession, updateProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return context;
}

/**
 * Context access for presentational widgets that must also render in isolated
 * tests or outside the authenticated shell. Returns null when no provider is
 * mounted instead of throwing.
 */
export function useOptionalAuth(): AuthContextValue | null {
  return useContext(AuthContext);
}
