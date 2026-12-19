/**
 * auth.jsx
 * -----------------------------------------------------------------------------
 * Purpose: hold the signed-in user for the whole app, and the actions that
 * change it (sign in, register, sign out).
 *
 * Why a context: every page needs to know who is signed in and which role they
 * have. Passing that down through props would mean threading it through every
 * component; a context makes it one hook: `const { user } = useAuth()`.
 *
 * On page load the saved token is checked against /api/auth/me, so a reload keeps
 * the session and an expired token is cleared before any page renders.
 */

import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { endpoints, getToken, setToken } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  // user: the signed-in account, or null. loading: are we still checking a token?
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(getToken()));

  // On first render, if a token exists, ask the server who it belongs to.
  useEffect(() => {
    let cancelled = false;

    async function restoreSession() {
      if (!getToken()) {
        setLoading(false);
        return;
      }
      try {
        const data = await endpoints.me();
        if (!cancelled) setUser(data.user);
      } catch {
        // A bad or expired token is simply a signed-out visitor.
        setToken(null);
        if (!cancelled) setUser(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    restoreSession();
    return () => {
      cancelled = true;
    };
  }, []);

  /** Sign in and store the token. Throws ApiError so the form can show why. */
  async function login(email, password) {
    const data = await endpoints.login({ email, password });
    setToken(data.token);
    setUser(data.user);
    return data.user;
  }

  /**
   * Create a patient account. The server returns the generated patient ID and
   * does NOT sign the patient in, so this only returns the response: the caller
   * shows the ID and sends them to the sign-in page.
   */
  async function register(form) {
    return endpoints.register(form);
  }

  /** Drop the token locally and tell the server (which does not keep sessions). */
  async function logout() {
    try {
      await endpoints.logout();
    } catch {
      // The token may already be expired; the local sign-out still has to happen.
    }
    setToken(null);
    setUser(null);
  }

  /** Re-read the profile after an edit, so the header name updates too. */
  function updateUser(nextUser) {
    setUser(nextUser);
  }

  // Memoised so consumers do not re-render on every parent render.
  const value = useMemo(
    () => ({ user, loading, login, register, logout, updateUser }),
    [user, loading]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** The one hook pages use to read the session. */
export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}
