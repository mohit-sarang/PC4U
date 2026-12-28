import { API_URL } from '../utils/api.js';
/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, useEffect, useCallback } from 'react';

const TOKEN_KEY = 'pc4u_token';
const USER_KEY = 'pc4u_user';
const GUEST_KEY = 'pc4u_guest_session';

const AuthContext = createContext(null);

function readStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function readGuestSession() {
  try {
    return sessionStorage.getItem(GUEST_KEY) === 'true';
  } catch {
    return false;
  }
}

export function clearAllBuildStorage() {
  const exactKeys = [
    'pc4u_build',
    'pc4u_cart',
    'pc4u_active_saved_id',
    'pc4u_active_build_name',
    'selectedComponents',
    'activeBuildName',
    'activeSavedBuildId',
  ];

  const sweep = (storage) => {
    try {
      const toRemove = [];
      for (let i = 0; i < storage.length; i += 1) {
        const key = storage.key(i);
        if (!key) continue;
        if (
          key.startsWith('pc4u_build') ||
          key.startsWith('pc4u_cart') ||
          key.startsWith('pc4u_active_') ||
          exactKeys.includes(key)
        ) {
          toRemove.push(key);
        }
      }
      for (const k of toRemove) {
        storage.removeItem(k);
      }
    } catch {
      // Ignore storage errors
    }
  };

  sweep(localStorage);
  sweep(sessionStorage);
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) || '');
  const [user, setUser] = useState(() => readStoredUser());
  const [isGuest, setIsGuest] = useState(() => {
    const hasUser = Boolean(localStorage.getItem(TOKEN_KEY) && readStoredUser());
    return hasUser ? false : readGuestSession();
  });
  const [authLoading, setAuthLoading] = useState(() => Boolean(localStorage.getItem(TOKEN_KEY)));

  const persistSession = useCallback((nextToken, nextUser) => {
    setToken(nextToken);
    setUser(nextUser);
    if (nextToken && nextUser) {
      setIsGuest(false);
    }
    try {
      if (nextToken) {
        localStorage.setItem(TOKEN_KEY, nextToken);
      } else {
        localStorage.removeItem(TOKEN_KEY);
      }
      if (nextUser) {
        localStorage.setItem(USER_KEY, JSON.stringify(nextUser));
        sessionStorage.removeItem(GUEST_KEY);
      } else {
        localStorage.removeItem(USER_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const exitGuest = useCallback(() => {
    setIsGuest(false);
    try {
      sessionStorage.removeItem(GUEST_KEY);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const logout = useCallback(() => {
    persistSession('', null);
    exitGuest();
    clearAllBuildStorage();
  }, [persistSession, exitGuest]);

  useEffect(() => {
    const storedToken = localStorage.getItem(TOKEN_KEY);
    if (!storedToken) return;

    let isMounted = true;
    fetch(`${API_URL}/api/users/profile`, {
      headers: { Authorization: `Bearer ${storedToken}` },
    })
      .then(async (res) => {
        if (!isMounted) return;
        if (res.status === 401) {
          logout();
          return;
        }
        if (res.ok) {
          const freshUser = await res.json().catch(() => null);
          if (isMounted && freshUser && freshUser.email) {
            persistSession(storedToken, freshUser);
          }
        }
      })
      .catch(() => {
        // Keep cached session if server is offline
      })
      .finally(() => {
        if (isMounted) setAuthLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [logout, persistSession]);

  const login = async (email, password) => {
    const res = await fetch(`${API_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (!res.ok) {
      const err = new Error(data?.error || data?.message || 'Failed to sign in.');
      if (data?.errors) err.fieldErrors = data.errors;
      throw err;
    }
    persistSession(data.token, data.user);
    return data.user;
  };

  const register = async (name, email, password) => {
    const res = await fetch(`${API_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password }),
    });
    const data = await res.json();
    if (!res.ok) {
      const err = new Error(data?.error || data?.message || 'Failed to create account.');
      if (data?.errors) err.fieldErrors = data.errors;
      throw err;
    }
    persistSession(data.token, data.user);
    return data.user;
  };

  const continueAsGuest = () => {
    persistSession('', null);
    setIsGuest(true);
    try {
      sessionStorage.setItem(GUEST_KEY, 'true');
    } catch {
      // Ignore storage errors
    }
  };

  const updateUser = (nextUser) => {
    setUser(nextUser);
    try {
      if (nextUser) {
        localStorage.setItem(USER_KEY, JSON.stringify(nextUser));
      } else {
        localStorage.removeItem(USER_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  };

  const isAuthenticated = Boolean(token && user);

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        isGuest,
        authLoading,
        isAuthenticated,
        hasSiteAccess: Boolean(isAuthenticated || isGuest),
        login,
        register,
        continueAsGuest,
        exitGuest,
        logout,
        updateUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
