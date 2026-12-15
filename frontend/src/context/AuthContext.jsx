import React, { createContext, useContext, useEffect, useState } from 'react';
import api from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('sentinelrisk_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [token, setToken] = useState(() => localStorage.getItem('sentinelrisk_token') || '');
  const [loading, setLoading] = useState(Boolean(localStorage.getItem('sentinelrisk_token')));

  useEffect(() => {
    let active = true;
    async function verifySession() {
      if (!token) {
        setLoading(false);
        return;
      }
      try {
        const res = await api.get('/auth/me');
        if (active) {
          setUser(res.data.user);
          localStorage.setItem('sentinelrisk_user', JSON.stringify(res.data.user));
        }
      } catch {
        if (active) {
          setUser(null);
          setToken('');
          localStorage.removeItem('sentinelrisk_token');
          localStorage.removeItem('sentinelrisk_user');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    verifySession();
    return () => {
      active = false;
    };
  }, [token]);

  async function login(email, password) {
    const res = await api.post('/auth/login', { email, password });
    const { token: newToken, user: loggedUser } = res.data;
    localStorage.setItem('sentinelrisk_token', newToken);
    localStorage.setItem('sentinelrisk_user', JSON.stringify(loggedUser));
    setToken(newToken);
    setUser(loggedUser);
    return loggedUser;
  }

  async function logout() {
    try {
      if (token) {
        await api.post('/auth/logout');
      }
    } catch {
      // ignore network failure during logout
    } finally {
      localStorage.removeItem('sentinelrisk_token');
      localStorage.removeItem('sentinelrisk_user');
      setToken('');
      setUser(null);
    }
  }

  return (
    <AuthContext.Provider value={{ user, token, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
