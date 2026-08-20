/**
 * Authentication Module
 * Handles sign up, sign in, sign out, and auth state management.
 */

import { auth, db, onAuthChange } from './firebase-config.js';
import { 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
  sendPasswordResetEmail,
  updateProfile
} from 'firebase/auth';
import { doc, setDoc, getDoc, serverTimestamp } from 'firebase/firestore';

// Auth Provider for Google Sign-In
const googleProvider = new GoogleAuthProvider();

/**
 * Sign up a new user with email and password
 * @param {string} email - User email
 * @param {string} password - User password
 * @param {string} name - User's full name
 * @returns {Promise<Object>} - User object
 */
export const signUpWithEmail = async (email, password, name) => {
  try {
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    const user = userCredential.user;
    
    // Update profile with display name
    await updateProfile(user, { displayName: name });
    
    // Create user document in Firestore
    await setDoc(doc(db, 'users', user.uid), {
      uid: user.uid,
      name: name,
      email: email,
      createdAt: serverTimestamp(),
      role: 'customer' // default role
    });
    
    return user;
  } catch (error) {
    throw handleAuthError(error);
  }
};

/**
 * Sign in an existing user with email and password
 * @param {string} email - User email
 * @param {string} password - User password
 * @returns {Promise<Object>} - User object
 */
export const signInWithEmail = async (email, password) => {
  try {
    const userCredential = await signInWithEmailAndPassword(auth, email, password);
    return userCredential.user;
  } catch (error) {
    throw handleAuthError(error);
  }
};

/**
 * Sign in or sign up with Google
 * @returns {Promise<Object>} - User object
 */
export const signInWithGoogle = async () => {
  try {
    const userCredential = await signInWithPopup(auth, googleProvider);
    const user = userCredential.user;
    
    // Check if user doc exists, if not create it
    const userRef = doc(db, 'users', user.uid);
    const userSnap = await getDoc(userRef);
    
    if (!userSnap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        name: user.displayName,
        email: user.email,
        photoURL: user.photoURL,
        createdAt: serverTimestamp(),
        role: 'customer'
      });
    }
    
    return user;
  } catch (error) {
    throw handleAuthError(error);
  }
};

/**
 * Sign out the current user
 * @returns {Promise<void>}
 */
export const signOut = async () => {
  try {
    await firebaseSignOut(auth);
  } catch (error) {
    console.error("Error signing out:", error);
    throw error;
  }
};

/**
 * Send password reset email
 * @param {string} email - User email
 * @returns {Promise<void>}
 */
export const resetPassword = async (email) => {
  try {
    await sendPasswordResetEmail(auth, email);
  } catch (error) {
    throw handleAuthError(error);
  }
};

/**
 * Handle Firebase auth errors and return user-friendly messages
 * @param {Error} error - Firebase error object
 * @returns {Error} - Error with friendly message
 */
const handleAuthError = (error) => {
  let message = "An error occurred during authentication.";
  switch (error.code) {
    case 'auth/email-already-in-use':
      message = "This email is already in use.";
      break;
    case 'auth/invalid-email':
      message = "The email address is invalid.";
      break;
    case 'auth/weak-password':
      message = "The password is too weak. Please use a stronger password.";
      break;
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      message = "Invalid email or password.";
      break;
    case 'auth/popup-closed-by-user':
      message = "Sign in popup was closed.";
      break;
  }
  const customError = new Error(message);
  customError.code = error.code;
  return customError;
};

/* =========================================================
   UI HELPERS (DOM interaction for auth)
   ========================================================= */

/**
 * Initialize auth UI state observers
 */
export const initAuthUI = () => {
  const loggedOutViews = document.querySelectorAll('.auth-logged-out');
  const loggedInViews = document.querySelectorAll('.auth-logged-in');
  const userAvatarEls = document.querySelectorAll('.user-avatar-display');
  const userNameEls = document.querySelectorAll('.user-name-display');

  onAuthChange((user) => {
    if (user) {
      // User is signed in
      loggedOutViews.forEach(el => el.classList.add('hidden'));
      loggedInViews.forEach(el => el.classList.remove('hidden'));
      
      // Update user info display
      userNameEls.forEach(el => el.textContent = user.displayName || user.email.split('@')[0]);
      userAvatarEls.forEach(el => {
        if (user.photoURL) {
          el.src = user.photoURL;
        } else {
          // Setup fallback avatar based on name initial
          const initial = (user.displayName || user.email).charAt(0).toUpperCase();
          el.outerHTML = `<div class="avatar-fallback bg-primary text-white rounded-full flex items-center justify-center font-bold" style="width: 32px; height: 32px;">${initial}</div>`;
        }
      });
    } else {
      // User is signed out
      loggedInViews.forEach(el => el.classList.add('hidden'));
      loggedOutViews.forEach(el => el.classList.remove('hidden'));
    }
  });

  // Attach global event listeners for auth buttons if they exist
  document.querySelectorAll('[data-action="logout"]').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.preventDefault();
      try {
        await signOut();
        // Optional: showToast("Successfully logged out", "success");
      } catch (err) {
        console.error(err);
      }
    });
  });

  document.querySelectorAll('[data-action="login-modal"]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      showAuthModal('login');
    });
  });

  document.querySelectorAll('[data-action="signup-modal"]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      showAuthModal('signup');
    });
  });
};

/**
 * Show the authentication modal
 * @param {string} mode - 'login' or 'signup'
 */
export const showAuthModal = (mode = 'login') => {
  const modal = document.getElementById('auth-modal');
  if (!modal) return;
  
  modal.classList.add('show');
  
  // Switch to the correct tab
  const tabs = modal.querySelectorAll('.auth-tab');
  const panes = modal.querySelectorAll('.auth-pane');
  
  tabs.forEach(tab => {
    if (tab.dataset.target === mode) tab.classList.add('active');
    else tab.classList.remove('active');
  });
  
  panes.forEach(pane => {
    if (pane.id === `pane-${mode}`) pane.classList.add('active');
    else pane.classList.remove('active');
  });
};

/**
 * Close the authentication modal
 */
export const closeAuthModal = () => {
  const modal = document.getElementById('auth-modal');
  if (modal) {
    modal.classList.remove('show');
    // Clear forms
    modal.querySelectorAll('form').forEach(form => form.reset());
    modal.querySelectorAll('.invalid-feedback').forEach(el => el.textContent = '');
  }
};
