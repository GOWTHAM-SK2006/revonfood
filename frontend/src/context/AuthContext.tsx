import React, { createContext, useContext, useEffect, useState } from 'react';
import { api, getRefreshToken, getToken, setTokens } from '../lib/api';
import { AuthConfig, User } from '../types';

interface AuthContextValue {
  user: User | null;
  authConfig: AuthConfig;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (payload: {
    full_name: string;
    email: string;
    phone?: string;
    password: string;
    role?: string;
    privacy_consent?: boolean;
  }) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const DEFAULT_CONFIG: AuthConfig = {
  demo_login_enabled: false,
  environment: 'production',
  razorpay_enabled: false,
  razorpay_key_id: null,
  maps_enabled: false,
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authConfig, setAuthConfig] = useState<AuthConfig>(DEFAULT_CONFIG);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get<AuthConfig>('/auth/config').then(setAuthConfig).catch(() => {});
    if (!getToken()) {
      setLoading(false);
      return;
    }
    api
      .get<User>('/auth/me')
      .then(setUser)
      .catch(() => setTokens(null, null))
      .finally(() => setLoading(false));
  }, []);

  const refreshUser = async () => {
    if (!getToken()) return;
    const me = await api.get<User>('/auth/me');
    setUser(me);
  };

  const login = async (email: string, password: string) => {
    const data = await api.post<{
      access_token: string;
      refresh_token: string;
      user: User;
    }>('/auth/login', { email, password });
    setTokens(data.access_token, data.refresh_token);
    setUser(data.user);
    return data.user;
  };

  const register = async (payload: {
    full_name: string;
    email: string;
    phone?: string;
    password: string;
    role?: string;
    privacy_consent?: boolean;
  }) => {
    const data = await api.post<{
      access_token: string;
      refresh_token: string;
      user: User;
    }>('/auth/register', { ...payload, privacy_consent: payload.privacy_consent ?? true });
    setTokens(data.access_token, data.refresh_token);
    setUser(data.user);
    return data.user;
  };

  const logout = async () => {
    const rt = getRefreshToken();
    try {
      await api.post('/auth/logout', { refresh_token: rt });
    } catch {
      // Clear local session regardless of network response
    }
    setTokens(null, null);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, authConfig, loading, login, register, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
