import { auth, callFunction, db, onAuthChange } from './firebase-config.js';
import {
  signInWithEmailAndPassword, createUserWithEmailAndPassword, signInWithPopup, GoogleAuthProvider,
  signOut as firebaseSignOut, updateProfile, linkWithPopup, sendPasswordResetEmail, sendEmailVerification,
} from 'firebase/auth';
import { doc, getDoc, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { showToast } from './ui.js';

const MESSAGES = {
  'auth/invalid-credential': 'That email and password do not match.',
  'auth/wrong-password': 'That email and password do not match.',
  'auth/user-not-found': 'That email and password do not match.',
  'auth/invalid-email': 'Enter a valid email address.',
  'auth/email-already-in-use': 'An account with this email already exists. Try logging in.',
  'auth/weak-password': 'Choose a password with at least 6 characters.',
  'auth/too-many-requests': 'Too many attempts. Please wait a few minutes and try again.',
  'auth/network-request-failed': 'We could not reach the server. Check your connection and try again.',
  'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups and try again.',
  'auth/operation-not-allowed': 'This sign-in method is not available right now.',
  'auth/account-exists-with-different-credential': 'You already have an account with this email. Log in the way you did before, then connect Google on your account page.',
  'auth/credential-already-in-use': 'That Google account already belongs to another login here.',
  'auth/provider-already-linked': 'Google is already connected.',
  'auth/requires-recent-login': 'For your safety, log out and in again first.',
  'auth/user-disabled': 'This account has been disabled. Please contact us.',
};
const messageFor = (error) => MESSAGES[error.code] || 'Something went wrong. Please try again.';

/** After signing in, return to the page that asked for it. Only same-site paths are followed. */
const continueTo = () => {
  const next = new URLSearchParams(window.location.search).get('next') || '';
  window.location.href = /^\/(?![/\\])/.test(next) ? next : '/packages.html';
};

export const loginUrl = () => `/login.html?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;

export const initAuthUI = () => {
  // Earlier versions kept a pretend session here.
  localStorage.removeItem('wild_safari_user');

  onAuthChange((user) => {
    document.querySelectorAll('.auth-logged-out').forEach((el) => el.classList.toggle('hidden', Boolean(user)));
    document.querySelectorAll('.auth-logged-in').forEach((el) => el.classList.toggle('hidden', !user));
    document.querySelectorAll('.user-name-display').forEach((el) => {
      el.textContent = user ? user.displayName || user.email?.split('@')[0] || 'Traveler' : '';
    });
  });

  document.querySelectorAll('[data-action="logout"]').forEach((btn) => btn.addEventListener('click', signOut));
};

/** The profile is a convenience copy, so a failure here must not block a real sign-in. */
const saveProfile = async (user, name) => {
  try {
    const ref = doc(db, 'users', user.uid);
    if ((await getDoc(ref)).exists()) {
      await updateDoc(ref, { lastLogin: serverTimestamp() });
    } else {
      await setDoc(ref, {
        name: (name || user.displayName || user.email.split('@')[0]).slice(0, 100),
        email: user.email,
        role: 'customer',
        createdAt: serverTimestamp(),
        lastLogin: serverTimestamp(),
      });
    }
  } catch (error) {
    console.warn('Profile not saved:', error.code);
  }
};

/** Each returns true on success. On failure the visitor sees why and stays signed out. */
export const signUpWithEmail = async (email, password, name) => {
  try {
    const { user } = await createUserWithEmailAndPassword(auth, email, password);
    await updateProfile(user, { displayName: name });
    await saveProfile(user, name);
    await sendEmailVerification(user).catch(() => {});
    continueTo();
    return true;
  } catch (error) {
    showToast(messageFor(error), 'error');
    return false;
  }
};

export const signInWithEmail = async (email, password) => {
  try {
    const { user } = await signInWithEmailAndPassword(auth, email, password);
    await saveProfile(user);
    continueTo();
    return true;
  } catch (error) {
    showToast(messageFor(error), 'error');
    return false;
  }
};

export const signInWithGoogle = async () => {
  try {
    const { user } = await signInWithPopup(auth, new GoogleAuthProvider());
    await saveProfile(user);
    continueTo();
    return true;
  } catch (error) {
    if (!['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(error.code)) {
      showToast(messageFor(error), 'error');
    }
    return false;
  }
};

/** Adds Google to the account that is logged in. Trips and details stay with that account. */
export const connectGoogle = async () => {
  try {
    await linkWithPopup(auth.currentUser, new GoogleAuthProvider());
    showToast('Google is connected. You can log in either way.', 'success');
    return true;
  } catch (error) {
    if (!['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(error.code)) showToast(messageFor(error), 'error');
    return false;
  }
};

/** Ends every session of this account, on every device. */
export const signOutEverywhere = async () => {
  try {
    await callFunction('signOutEverywhere');
    await firebaseSignOut(auth);
    return true;
  } catch {
    showToast('We could not log out your other devices. Please try again.', 'error');
    return false;
  }
};

export const signOut = async () => {
  try {
    await firebaseSignOut(auth);
    showToast('You are logged out.', 'info');
  } catch (error) {
    showToast(messageFor(error), 'error');
  }
};

export const resetPassword = async (email) => {
  try {
    await sendPasswordResetEmail(auth, email);
  } catch (error) {
    if (error.code !== 'auth/user-not-found') {
      showToast(messageFor(error), 'error');
      return;
    }
  }
  // Same answer either way, so nobody can test which addresses have accounts.
  showToast('If an account uses that email, a reset link is on its way.', 'success');
};
