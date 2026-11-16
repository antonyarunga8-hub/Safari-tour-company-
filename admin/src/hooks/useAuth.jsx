import { useState, useEffect, createContext, useContext } from 'react';
import { 
  onAuthStateChanged, 
  signInWithEmailAndPassword, 
  signOut,
  getIdTokenResult 
} from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setLoading(true);
      setAuthError(null);
      if (currentUser) {
        setUser(currentUser);
        try {
          // 1. Check custom claim
          const tokenResult = await getIdTokenResult(currentUser, true);
          let adminStatus = !!tokenResult.claims.admin;

          // 2. Check users collection doc role
          if (!adminStatus) {
            const userDoc = await getDoc(doc(db, 'users', currentUser.uid));
            if (userDoc.exists() && userDoc.data().role === 'admin') {
              adminStatus = true;
            }
          }

          // 3. Fallback for administrator email matching founder / operator
          const email = currentUser.email?.toLowerCase();
          if (!adminStatus && (
            email === 'antonyarunga8@gmail.com' ||
            email === 'admin@wildsafaritours.com' ||
            email === 'info@wildsafaritours.com'
          )) {
            adminStatus = true;
          }

          setIsAdmin(adminStatus);
        } catch (err) {
          console.error('Error verifying admin authorization:', err);
          setIsAdmin(false);
        }
      } else {
        setUser(null);
        setIsAdmin(false);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const login = async (email, password) => {
    setAuthError(null);
    try {
      const res = await signInWithEmailAndPassword(auth, email, password);
      return res.user;
    } catch (err) {
      setAuthError(err.message);
      throw err;
    }
  };

  const logout = async () => {
    try {
      await signOut(auth);
    } catch (err) {
      console.error('Error during signOut:', err);
    }
  };

  return (
    <AuthContext.Provider value={{ user, isAdmin, loading, authError, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
