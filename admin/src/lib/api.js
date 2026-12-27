/**
 * Every change the portal makes. Bookings, deletions and access go through Cloud Functions;
 * the rest are direct writes that security rules check and triggers record in the audit log.
 */
import { addDoc, collection, doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { auth, callFunction, db, storage } from '../firebase';
import { slugify } from './format';

const stamp = () => ({ updatedBy: auth.currentUser.uid, updatedAt: serverTimestamp() });

export const updateBooking = (bookingId, changes) => callFunction('updateBooking', { bookingId, ...changes });
export const deleteRecord = (collectionName, id) => callFunction('deleteRecord', { collection: collectionName, id });
export const setAdminRole = (email, admin) => callFunction('setAdminRole', { email, admin });

export const createPackage = async (data) => {
  const slug = slugify(data.title);
  const target = doc(db, 'packages', `package-${slug}`);
  if (!slug || (await getDoc(target)).exists()) {
    const error = new Error('A package with this title already exists. Choose a different title.');
    error.code = 'failed-precondition';
    throw error;
  }
  await setDoc(target, { ...data, slug, createdAt: serverTimestamp(), ...stamp() });
};
export const updatePackage = (id, data) => updateDoc(doc(db, 'packages', id), { ...data, ...stamp() });

export const savePhoto = (id, data) => (id
  ? updateDoc(doc(db, 'gallery', id), { ...data, ...stamp() })
  : addDoc(collection(db, 'gallery'), { ...data, createdAt: serverTimestamp(), ...stamp() }));

export const moderateReview = (id, status) => updateDoc(doc(db, 'reviews', id), { status, moderatedAt: serverTimestamp(), ...stamp() });
export const setInquiryStatus = (id, status) => updateDoc(doc(db, 'inquiries', id), { status, ...stamp() });
export const saveKesRate = (usdToKes) => setDoc(doc(db, 'settings', 'public'), { usdToKes, ...stamp() });

const IMAGE_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
export const uploadImage = async (folder, file) => {
  const extension = IMAGE_TYPES[file.type];
  const problem = !extension ? 'Use a JPEG, PNG or WebP image.' : file.size >= 10 * 1024 * 1024 && 'Images must be smaller than 10 MB.';
  if (problem) {
    const error = new Error(problem);
    error.code = 'invalid-argument';
    throw error;
  }
  const target = ref(storage, `${folder}/${crypto.randomUUID()}.${extension}`);
  await uploadBytes(target, file, { contentType: file.type, cacheControl: 'public, max-age=31536000' });
  return getDownloadURL(target);
};
