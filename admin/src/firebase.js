import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';
import { getFunctions, httpsCallable, connectFunctionsEmulator } from 'firebase/functions';
import { getStorage, connectStorageEmulator } from 'firebase/storage';

// On localhost the portal always uses the emulators and a demo project, never live data.
export const isLocal = ['localhost', '127.0.0.1'].includes(window.location.hostname);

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

const app = initializeApp(isLocal
  ? { ...firebaseConfig, projectId: 'demo-wild-safari', storageBucket: 'demo-wild-safari.appspot.com' }
  : firebaseConfig);

export const projectId = app.options.projectId;
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
const functions = getFunctions(app);

if (isLocal) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9299', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8280);
  connectFunctionsEmulator(functions, '127.0.0.1', 5201);
  connectStorageEmulator(storage, '127.0.0.1', 9399);
}

/** Work on many records. The server allows this long, so the portal has to wait as long. */
const SLOW = { eraseCustomer: 300000, mergeCustomers: 300000, runAutomation: 300000, syncCrm: 540000, exportRecords: 60000 };
export const callFunction = async (name, data) => (await httpsCallable(functions, name, { timeout: SLOW[name] || 30000 })(data)).data;
