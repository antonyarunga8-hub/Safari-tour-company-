/**
 * Lets signed-in staff see unpublished content on the real page: add ?preview=1 to its address.
 * Security rules decide who can read drafts; visitors who try it get the published page.
 */
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db, onAuthChange } from './firebase-config.js';

export const isPreview = new URLSearchParams(window.location.search).get('preview') === '1';

const banner = (text) => {
  let bar = document.getElementById('preview-bar');
  if (!bar) {
    bar = document.createElement('p');
    bar.id = 'preview-bar';
    bar.className = 'preview-bar';
    bar.setAttribute('role', 'status');
    document.body.append(bar);
  }
  bar.textContent = text;
};
let signedIn;
const user = () => {
  signedIn ??= new Promise((resolve) => { onAuthChange(resolve); });
  return signedIn;
};
const read = async (source) => (await getDocs(source)).docs.map((d) => ({ ...d.data(), id: d.id }));

/** Every record of one kind with its unpublished changes applied, or null when this person may not see drafts. */
export const previewRecords = async (type) => {
  if (!isPreview) return null;
  try {
    if (!await user()) throw new Error('Not signed in');
    const [records, drafts] = await Promise.all([read(collection(db, type)), read(query(collection(db, 'contentDrafts'), where('type', '==', type)))]);
    banner('Preview for staff. This includes changes that visitors cannot see yet.');
    return records.map((r) => ({ ...r, ...drafts.find((d) => d.recordId === r.id)?.data, id: r.id }));
  } catch (error) {
    console.warn('No preview:', error.message);
    banner('Sign in to the staff portal with a website role to see the preview. This is the published page.');
    return null;
  }
};
