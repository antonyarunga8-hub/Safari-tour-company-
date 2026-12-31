/**
 * Firebase setup. Pages need the import map in their <head> (see any page).
 *
 * On localhost everything talks to the Firebase emulators (`npm run dev`) under a
 * demo project, so local work can never touch live data.
 */
import { initializeApp } from 'firebase/app';
import { getAuth, onAuthStateChanged, connectAuthEmulator } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';
import { getFunctions, httpsCallable, connectFunctionsEmulator } from 'firebase/functions';

const isLocal = ['localhost', '127.0.0.1'].includes(window.location.hostname);

// These values identify the project; they are not secrets. Access is decided by security rules.
const firebaseConfig = {
  apiKey: 'AIzaSyATltO71GcuDOtntDSEygyFFLGBUI_Z2D8',
  authDomain: 'safari-tour-701eb.firebaseapp.com',
  projectId: 'safari-tour-701eb',
  storageBucket: 'safari-tour-701eb.firebasestorage.app',
  messagingSenderId: '864650556642',
  appId: '1:864650556642:web:9ee5f62923a34b7b371abb',
  measurementId: 'G-006JL37Z5Y',
};

const app = initializeApp(isLocal ? { ...firebaseConfig, projectId: 'demo-wild-safari' } : firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
const functions = getFunctions(app);

if (isLocal) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9299', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8280);
  connectFunctionsEmulator(functions, '127.0.0.1', 5201);
}

export const callFunction = async (name, data, timeout = 30000) => (await httpsCallable(functions, name, { timeout })(data)).data;

/** Our functions send messages written for customers; anything else gets a plain explanation. */
export const functionErrorMessage = (error) => {
  const code = String(error?.code || '').replace('functions/', '');
  if (['invalid-argument', 'failed-precondition', 'resource-exhausted', 'permission-denied'].includes(code) && error.message) {
    return error.message;
  }
  if (code === 'deadline-exceeded') return 'This is taking longer than usual and may still arrive. Please reload the page and check before you send it again.';
  return 'We could not send this. Nothing was submitted. Please try again, or contact us by phone, WhatsApp or email.';
};

export const onAuthChange = (callback) => onAuthStateChanged(auth, callback);
