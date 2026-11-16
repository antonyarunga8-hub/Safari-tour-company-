import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: "AIzaSyATltO71GcuDOtntDSEygyFFLGBUI_Z2D8",
  authDomain: "safari-tour-701eb.firebaseapp.com",
  projectId: "safari-tour-701eb",
  storageBucket: "safari-tour-701eb.firebasestorage.app",
  messagingSenderId: "864650556642",
  appId: "1:864650556642:web:9ee5f62923a34b7b371abb",
  measurementId: "G-006JL37Z5Y"
};

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
export default app;
