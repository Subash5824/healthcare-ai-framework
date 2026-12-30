import React, { createContext, useContext, useEffect, useState } from 'react';
import { getStoredToken, getStoredUser, TOKEN_KEY, USER_KEY } from './api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => getStoredToken());
  const [user, setUser] = useState(() => getStoredUser());
  const [installPrompt, setInstallPrompt] = useState(null);

  useEffect(() => {
    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
  }, []);

  const saveAuth = ({ token: nextToken, user: nextUser, keepSignedIn = true }) => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);

    const storage = keepSignedIn ? localStorage : sessionStorage;
    if (nextToken) {
      storage.setItem(TOKEN_KEY, nextToken);
    }
    if (nextUser) {
      storage.setItem(USER_KEY, JSON.stringify(nextUser));
    }
    setToken(nextToken || null);
    setUser(nextUser || null);
  };

  const updateUser = (partial) => {
    if (!user) return;
    const updated = { ...user, ...partial };
    const storage = localStorage.getItem(TOKEN_KEY) ? localStorage : sessionStorage;
    storage.setItem(USER_KEY, JSON.stringify(updated));
    setUser(updated);
  };

  const logout = () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
    sessionStorage.removeItem('matched_specialty');
    setToken(null);
    setUser(null);
  };

  const triggerInstall = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  };

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        isAuthenticated: Boolean(token && user),
        saveAuth,
        updateUser,
        logout,
        canInstall: Boolean(installPrompt),
        triggerInstall,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
