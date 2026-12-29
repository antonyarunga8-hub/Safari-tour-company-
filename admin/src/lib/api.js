/**
 * Every change the portal makes. Bookings, deletions and access go through Cloud Functions;
 * the rest are direct writes that security rules check and triggers record in the audit log.
 */
import { addDoc, collection, doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { getBlob, getDownloadURL, listAll, ref, uploadBytes } from 'firebase/storage';
import { auth, callFunction, db, storage } from '../firebase';
import { saveFile, slugify } from './format';

const stamp = () => ({ updatedBy: auth.currentUser.uid, updatedAt: serverTimestamp() });

export const updateBooking = (bookingId, changes) => callFunction('updateBooking', { bookingId, ...changes });
export const deleteRecord = (collectionName, id) => callFunction('deleteRecord', { collection: collectionName, id });
export const setAdminRole = (email, admin) => callFunction('setAdminRole', { email, admin });

/** Creates or changes an operating record. The server checks the role, the values and the allowed steps. */
export const saveRecord = (type, data, id) => callFunction('saveRecord', { type, data, ...(id ? { id } : {}) });
export const setStaffAccess = (data) => callFunction('setStaffAccess', data);
export const logInteraction = (data) => callFunction('logInteraction', data);
export const careMessage = (data) => callFunction('careMessage', data);
export const importStarter = (data) => callFunction('importStarter', data);
export const integrationStatus = () => callFunction('integrationStatus');
export const campaignReport = () => callFunction('campaignReport');
export const runAutomation = () => callFunction('runAutomation');
export const syncCrm = () => callFunction('syncCrm');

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

const refuseFile = (message) => {
  const error = new Error(message);
  error.code = 'invalid-argument';
  throw error;
};
/** Supplier papers. Private: read through the signed-in session, never through a public link. */
export const listDocuments = async (supplierId) => (await listAll(ref(storage, `supplier-docs/${supplierId}`))).items;
export const uploadDocument = (supplierId, file) => {
  if (!['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)) refuseFile('Use a PDF, JPEG or PNG file.');
  if (file.size >= 10 * 1024 * 1024) refuseFile('Documents must be smaller than 10 MB.');
  const name = file.name.replace(/[^A-Za-z0-9._-]+/g, '-').slice(-80);
  return uploadBytes(ref(storage, `supplier-docs/${supplierId}/${new Date().toISOString().slice(0, 19).replace(/\D/g, '')}-${name}`), file, { contentType: file.type });
};
export const downloadDocument = async (item) => saveFile(await getBlob(item), item.name);

const IMAGE_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
export const uploadImage = async (folder, file) => {
  const extension = IMAGE_TYPES[file.type];
  const problem = !extension ? 'Use a JPEG, PNG or WebP image.' : file.size >= 10 * 1024 * 1024 && 'Images must be smaller than 10 MB.';
  if (problem) refuseFile(problem);
  const target = ref(storage, `${folder}/${crypto.randomUUID()}.${extension}`);
  await uploadBytes(target, file, { contentType: file.type, cacheControl: 'public, max-age=31536000' });
  return getDownloadURL(target);
};
