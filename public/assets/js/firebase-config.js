/**
 * Firebase SDK configuration and initialization.
 * 
 * IMPORTANT: This module requires an importmap in the head of your HTML files:
 * 
 * <script type="importmap">
 * {
 *   "imports": {
 *     "firebase/app": "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js",
 *     "firebase/auth": "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js",
 *     "firebase/firestore": "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js",
 *     "firebase/storage": "https://www.gstatic.com/firebasejs/10.12.0/firebase-storage.js"
 *   }
 * }
 * </script>
 */

import { initializeApp } from "firebase/app";
import { getAuth, onAuthStateChanged, connectAuthEmulator } from "firebase/auth";
import { getFirestore, connectFirestoreEmulator } from "firebase/firestore";
import { getStorage, connectStorageEmulator } from "firebase/storage";

// Firebase project configuration — safari-tour-701eb
const firebaseConfig = {
  apiKey: "AIzaSyATltO71GcuDOtntDSEygyFFLGBUI_Z2D8",
  authDomain: "safari-tour-701eb.firebaseapp.com",
  projectId: "safari-tour-701eb",
  storageBucket: "safari-tour-701eb.firebasestorage.app",
  messagingSenderId: "864650556642",
  appId: "1:864650556642:web:9ee5f62923a34b7b371abb",
  measurementId: "G-006JL37Z5Y"
};

// Initialize Firebase App
const app = initializeApp(firebaseConfig);

// Initialize Firebase services
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);

// Check if running on localhost to connect to emulators (optional, for development)
const isLocalhost = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
if (isLocalhost) {
  // Uncomment the following lines if you are using Firebase emulators
  // connectAuthEmulator(auth, "http://localhost:9099");
  // connectFirestoreEmulator(db, "localhost", 8080);
  // connectStorageEmulator(storage, "localhost", 9199);
}

/**
 * Wrapper for Firebase onAuthStateChanged
 * @param {Function} callback - Function to execute on auth state change
 * @returns {Function} - Unsubscribe function
 */
export const onAuthChange = (callback) => {
  return onAuthStateChanged(auth, callback);
};

/**
 * Get current authenticated user
 * @returns {Object|null} - Current user object or null if not logged in
 */
export const getCurrentUser = () => {
  return auth.currentUser;
};

/**
 * Check if a user has admin privileges based on custom claims
 * @param {Object} user - Firebase user object
 * @returns {Promise<boolean>} - True if admin
 */
export const isAdmin = async (user) => {
  if (!user) return false;
  try {
    const idTokenResult = await user.getIdTokenResult();
    return !!idTokenResult.claims.admin;
  } catch (error) {
    console.error("Error checking admin status:", error);
    return false;
  }
};

/**
 * Format a Firestore Timestamp into a readable date string
 * @param {Object} timestamp - Firestore Timestamp
 * @param {Object} options - Intl.DateTimeFormat options
 * @returns {string} - Formatted date string
 */
export const formatTimestamp = (timestamp, options = { year: 'numeric', month: 'long', day: 'numeric' }) => {
  if (!timestamp || !timestamp.toDate) return "";
  return timestamp.toDate().toLocaleDateString(undefined, options);
};

/**
 * Generate a simple unique identifier
 * @returns {string} - Unique ID string
 */
export const generateId = () => {
  return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
};
