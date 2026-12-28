import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onIdTokenChanged, sendPasswordResetEmail, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { auth } from '../firebase';

const AuthContext = createContext(null);

/**
 * Access follows the `admin` claim in the signed token, the same thing the security rules
 * and functions check. Nothing in the browser can grant it.
 */
export function AuthProvider({ children }) {
  const [state, setState] = useState({ user: null, isAdmin: false, loading: true });

  useEffect(() => onIdTokenChanged(auth, async (user) => {
    if (!user) {
      setState({ user: null, isAdmin: false, loading: false });
      return;
    }
    try {
      const { claims } = await user.getIdTokenResult();
      setState({ user, isAdmin: claims.admin === true, loading: false });
    } catch (error) {
      console.error('Could not read access rights', error);
      setState({ user, isAdmin: false, loading: false });
    }
  }), []);

  const login = useCallback(async (email, password) => {
    const { user } = await signInWithEmailAndPassword(auth, email, password);
    await user.getIdToken(true);
  }, []);
  const recheck = useCallback(() => auth.currentUser?.getIdToken(true), []);
  const logout = useCallback(() => signOut(auth), []);
  const resetPassword = useCallback((email) => sendPasswordResetEmail(auth, email), []);

  return <AuthContext.Provider value={{ ...state, login, logout, recheck, resetPassword }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
