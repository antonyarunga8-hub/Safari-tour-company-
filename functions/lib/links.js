/**
 * Private links for people without a staff account: a customer's trip page and a supplier's
 * document page. The key travels after "#", so it never reaches server logs or other sites.
 */
const crypto = require('crypto');
const { FieldValue } = require('firebase-admin/firestore');
const { HttpsError } = require('firebase-functions/v2/https');
const { DOC_ID_RE } = require('./validation');

const SITE = 'https://safari-tour-701eb.web.app';
const PAGES = { booking: '/trip.html', supplier: '/partner-documents.html' };
const newKey = () => crypto.randomBytes(24).toString('base64url');
const keyRef = (db, kind, id) => db.collection('accessKeys').doc(`${kind}_${id}`);
const keyRecord = (key) => ({ key, createdAt: FieldValue.serverTimestamp() });
const same = (a, b) => {
  const [x, y] = [Buffer.from(String(a)), Buffer.from(String(b))];
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

/** The link stays the same, so one that was emailed earlier keeps working. */
const linkFor = async (db, kind, id) => {
  const ref = keyRef(db, kind, id);
  await ref.create(keyRecord(newKey())).catch((error) => { if (error.code !== 6) throw error; });
  return `${SITE}${PAGES[kind]}#${id}.${(await ref.get()).data().key}`;
};
/** For a link that reached the wrong person: the old one stops working at once. */
const replaceLink = async (db, kind, id) => {
  await keyRef(db, kind, id).set(keyRecord(newKey()));
  return linkFor(db, kind, id);
};

const NOT_FOUND = 'This link is not valid any more. Please contact us and we will send you a new one.';
/** Returns the id, or the same answer for every wrong link so ids cannot be guessed. */
const requireKey = async (db, kind, { id, key }) => {
  const known = typeof id === 'string' && DOC_ID_RE.test(id) && typeof key === 'string' && key.length < 100 && (await keyRef(db, kind, id).get()).data();
  if (!known || !same(known.key, key)) throw new HttpsError('not-found', NOT_FOUND);
  return id;
};

module.exports = { SITE, NOT_FOUND, newKey, keyRef, keyRecord, linkFor, replaceLink, requireKey };
