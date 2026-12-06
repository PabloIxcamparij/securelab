import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';

import { api, type User } from './api';

interface AuthState {
  user: User | null;
  loading: boolean;
  login(email: string, password: string): Promise<void>;
  logout(): Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({
  children
}: {
  children: ReactNode
}) {

  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  // Comprobar si existe una sesión activa al cargar la aplicación.
  useEffect(() => {

    let cancelled = false;

    api.me()
      .then((r) => {
        if (!cancelled) setUser(r.user);
      })
      .catch(() => {
        if (!cancelled) setUser(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };

  }, []);

  const value: AuthState = {

    user,
    loading,

    async login(email, password) {

      const r = await api.login(email, password);

      setUser(r.user);
    },

    async logout() {

      // Primero confirmar la revocación en el servidor.
      await api.logout();

      // Después eliminar el estado local de autenticación.
      setUser(null);
    },
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {

  const ctx = useContext(AuthContext);

  if (!ctx) {
    throw new Error('useAuth fuera de AuthProvider');
  }

  return ctx;
}