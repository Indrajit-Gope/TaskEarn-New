import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, setAuthToken } from '../services/api';
import type { NotificationItem, UserProfile } from '../types';
import { useLanguage } from './LanguageContext';
import { useTheme } from './ThemeContext';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  notifications: NotificationItem[];
  unreadCount: number;
  login: (email: string, password: string) => Promise<UserProfile>;
  register: (payload: {
    email: string;
    password: string;
    fullName: string;
    phone?: string;
    role: 'worker' | 'client';
    referralCode?: string;
  }) => Promise<UserProfile>;
  claimOwner: (payload: {
    email: string;
    fullName: string;
    password: string;
    setupPasscode?: string;
  }) => Promise<UserProfile>;
  logout: () => void;
  refreshUser: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const { setTheme } = useTheme();
  const { setLanguage } = useLanguage();

  const applyPreferences = useCallback(
    (u: UserProfile) => {
      if (u.theme === 'dark' || u.theme === 'light') setTheme(u.theme);
      if (u.language === 'en' || u.language === 'bn') setLanguage(u.language);
    },
    [setLanguage, setTheme]
  );

  const refreshNotifications = useCallback(async () => {
    try {
      const data = await apiRequest<{ notifications: NotificationItem[]; unreadCount: number }>('/api/notifications');
      setNotifications(data.notifications);
      setUnreadCount(data.unreadCount);
    } catch {
      // Ignore if signed out
    }
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      setLoading(true);
      const data = await apiRequest<{ user: UserProfile }>('/api/auth/me');
      setUser(data.user);
      applyPreferences(data.user);
      await refreshNotifications();
    } catch {
      setUser(null);
      setAuthToken(null);
    } finally {
      setLoading(false);
    }
  }, [applyPreferences, refreshNotifications]);

  useEffect(() => {
    if (!user) return;
    const timer = window.setInterval(() => {
      void refreshNotifications();
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [user, refreshNotifications]);

  const login = async (email: string, password: string) => {
    const data = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setAuthToken(data.token);
    setUser(data.user);
    applyPreferences(data.user);
    await refreshNotifications();
    return data.user;
  };

  const register = async (payload: {
    email: string;
    password: string;
    fullName: string;
    phone?: string;
    role: 'worker' | 'client';
    referralCode?: string;
  }) => {
    const data = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setAuthToken(data.token);
    setUser(data.user);
    applyPreferences(data.user);
    await refreshNotifications();
    return data.user;
  };

  const claimOwner = async (payload: {
    email: string;
    fullName: string;
    password: string;
    setupPasscode?: string;
  }) => {
    const data = await apiRequest<{ token: string; user: UserProfile }>('/api/auth/owner-claim', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setAuthToken(data.token);
    setUser(data.user);
    applyPreferences(data.user);
    await refreshNotifications();
    return data.user;
  };

  const logout = () => {
    setAuthToken(null);
    setUser(null);
    setNotifications([]);
    setUnreadCount(0);
  };

  const markNotificationRead = async (id: string) => {
    await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' });
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n)));
    setUnreadCount((prev) => Math.max(0, prev - 1));
  };

  const markAllNotificationsRead = async () => {
    await apiRequest('/api/notifications/read-all', { method: 'POST' });
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
    setUnreadCount(0);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        notifications,
        unreadCount,
        login,
        register,
        claimOwner,
        logout,
        refreshUser,
        refreshNotifications,
        markNotificationRead,
        markAllNotificationsRead,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
