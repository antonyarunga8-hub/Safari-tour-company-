/**
 * Every change the portal makes. Almost all go through Cloud Functions. Review moderation, message
 * status, the exchange rate and reading a notification are direct writes that security rules check.
 */
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { getBlob, getDownloadURL, listAll, ref, uploadBytes } from 'firebase/storage';
import { auth, callFunction, db, storage } from '../firebase';
import { saveFile } from './format';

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
export const checkConnections = () => callFunction('checkConnections');
export const emailAction = (data) => callFunction('emailAction', data);
export const campaignReport = (period = {}) => callFunction('campaignReport', period);
export const recordPayment = (data) => callFunction('recordPayment', data);
export const voidPayment = (data) => callFunction('voidPayment', data);
export const refundAction = (data) => callFunction('refundAction', data);
export const reconcilePayments = (data) => callFunction('reconcilePayments', data);
export const publishSocial = (data) => callFunction('publishSocial', data);
export const runAutomation = () => callFunction('runAutomation');
export const syncCrm = () => callFunction('syncCrm');

export const sendQuote = (data) => callFunction('sendQuote', data);
export const tripLink = (bookingId, replace = false) => callFunction('tripLink', { bookingId, ...(replace ? { replace } : {}) });
export const amendBooking = (data) => callFunction('amendBooking', data);
export const declineRequest = (data) => callFunction('declineRequest', data);
export const mergeCustomers = (keepId, removeId) => callFunction('mergeCustomers', { keepId, removeId });
export const exportRecords = (data) => callFunction('exportRecords', data);
export const eraseCustomer = (data) => callFunction('eraseCustomer', data);
export const supplierContact = (data) => callFunction('supplierContact', data);
export const reviewSupplierDocument = (data) => callFunction('reviewSupplierDocument', data);

/** Website content. Changes to something public wait in a draft until they are published. */
export const contentAction = (type, id, action, data = {}) => callFunction('contentAction', { type, id, action, ...data });
export const restoreContent = (revisionId) => callFunction('restoreContent', { revisionId });

export const markRead = (id) => updateDoc(doc(db, 'notifications', id), { readAt: serverTimestamp() });

export const moderateReview = (id, status) => updateDoc(doc(db, 'reviews', id), { status, moderatedAt: serverTimestamp(), ...stamp() });
export const setInquiryStatus = (id, status) => updateDoc(doc(db, 'inquiries', id), { status, ...stamp() });
export const saveKesRate = (usdToKes) => setDoc(doc(db, 'settings', 'public'), { usdToKes, ...stamp() });

const refuseFile = (message) => {
  const error = new Error(message);
  error.code = 'invalid-argument';
  throw error;
};
/** Supplier papers. Private: read through the signed-in session, never through a public link. */
export const uploadDocument = async (supplierId, file, { kind, expiryDate }) => {
  if (!['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)) refuseFile('Use a PDF, JPEG or PNG file.');
  if (file.size >= 10 * 1024 * 1024) refuseFile('Documents must be smaller than 10 MB.');
  const fileName = file.name.replace(/[^A-Za-z0-9._-]+/g, '-').slice(-80);
  const path = `supplier-docs/${supplierId}/${new Date().toISOString().replace(/\D/g, '')}-${fileName}`;
  await uploadBytes(ref(storage, path), file, { contentType: file.type });
  return callFunction('addSupplierDocument', { supplierId, kind, path, fileName, ...(expiryDate ? { expiryDate } : {}) });
};
export const downloadDocument = async ({ path, fileName }) => saveFile(await getBlob(ref(storage, path)), fileName);
/** Files uploaded before documents were recorded one by one. */
export const listDocuments = async (supplierId) => (await listAll(ref(storage, `supplier-docs/${supplierId}`))).items.map((item) => ({ path: item.fullPath, fileName: item.name }));

/** Every photo in storage, without the smaller copies the server makes. */
export const listImages = async (folders) => {
  const found = await Promise.all(folders.map(async (folder) => (await listAll(ref(storage, folder))).items));
  const items = found.flat().filter((item) => !/_(thumb|medium|full)\.webp$/.test(item.name));
  return Promise.all(items.map(async (item) => ({ path: item.fullPath, folder: item.fullPath.split('/')[0], url: await getDownloadURL(item) })));
};

const IMAGE_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
export const uploadImage = async (folder, file) => {
  const extension = IMAGE_TYPES[file.type];
  const problem = !extension ? 'Use a JPEG, PNG or WebP image.' : file.size >= 10 * 1024 * 1024 && 'Images must be smaller than 10 MB.';
  if (problem) refuseFile(problem);
  const target = ref(storage, `${folder}/${crypto.randomUUID()}.${extension}`);
  await uploadBytes(target, file, { contentType: file.type, cacheControl: 'public, max-age=31536000' });
  return getDownloadURL(target);
};
