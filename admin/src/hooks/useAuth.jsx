import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onIdTokenChanged, sendPasswordResetEmail, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { auth } from '../firebase';

const AuthContext = createContext(null);

/**
 * Access follows the `admin` and `roles` claims in the signed token, the same thing the security rules
 * and functions check. Nothing in the browser can grant it.
 */
export function AuthProvider({ children }) {
  const [state, setState] = useState({ user: null, isAdmin: false, roles: [], loading: true });

  useEffect(() => onIdTokenChanged(auth, async (user) => {
    if (!user) {
      setState({ user: null, isAdmin: false, roles: [], loading: false });
      return;
    }
    try {
      const { claims } = await user.getIdTokenResult();
      setState({ user, isAdmin: claims.admin === true, roles: Array.isArray(claims.roles) ? claims.roles : [], loading: false });
    } catch (error) {
      console.error('Could not read access rights', error);
      setState({ user, isAdmin: false, roles: [], loading: false });
    }
  }), []);

  const login = useCallback(async (email, password) => {
    const { user } = await signInWithEmailAndPassword(auth, email, password);
    await user.getIdToken(true);
  }, []);
  const recheck = useCallback(() => auth.currentUser?.getIdToken(true), []);
  const logout = useCallback(() => signOut(auth), []);
  const resetPassword = useCallback((email) => sendPasswordResetEmail(auth, email), []);

  const { isAdmin, roles } = state;
  const access = useMemo(() => {
    const areas = new Set(roles.map((role) => (role === 'marketing_lead' ? 'marketing' : role)));
    return {
      isStaff: isAdmin || areas.size > 0,
      can: (area) => isAdmin || areas.has(area),
      canApprove: isAdmin || roles.includes('marketing_lead'),
    };
  }, [isAdmin, roles]);

  return <AuthContext.Provider value={{ ...state, ...access, login, logout, recheck, resetPassword }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
