/** Reads public content from Firestore and converts it to the shape the pages use. */
import { db } from './firebase-config.js';
import { collection, doc, getDoc, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { previewRecords } from './preview.js';
import { staticPackages } from './catalog-data.js';
import { safeImageUrl } from './ui.js';

const TIMEOUT_MS = 6000;
const withTimeout = (promise) => Promise.race([
  promise,
  new Promise((_, reject) => { setTimeout(() => reject(new Error('Timed out')), TIMEOUT_MS); }),
]);

const usable = (url) => {
  const safe = safeImageUrl(url);
  return safe && !safe.startsWith('https://placehold.co/') ? safe : '';
};

export const toPackage = (id, data) => {
  const slug = data.slug || id.replace(/^package-/, '');
  const known = staticPackages.find((p) => p.slug === slug);
  const images = [data.heroImage, ...(Array.isArray(data.images) ? data.images : [])].map(usable).filter(Boolean);
  const unique = [...new Set(images)];
  const gallery = unique.length ? unique : known?.images || ['/assets/images/hero-safari.jpg'];
  return {
    id,
    slug,
    title: data.title || known?.title || 'Safari',
    destination: data.location || data.destination || '',
    duration: Number(data.durationDays || data.duration) || 1,
    price: Number(data.priceFrom || data.price) || 0,
    maxGuests: Number(data.maxGuests) || 20,
    rating: Number(data.rating) || 0,
    reviews: Number(data.reviewCount) || 0,
    seoTitle: data.seoTitle || '',
    seoDescription: data.seoDescription || '',
    socialTitle: data.socialTitle || '',
    socialDescription: data.socialDescription || '',
    socialImage: usable(data.socialImage),
    extras: data.extras || [],
    unavailable: data.unavailable || [],
    description: data.description || known?.description || '',
    highlights: data.highlights || [],
    inclusions: data.inclusions || [],
    exclusions: data.exclusions || [],
    itinerary: (data.itinerary || []).map((item, i) => ({
      day: Number(item.day) || i + 1, title: item.title || '', content: item.description || item.content || '',
    })),
    image: gallery[0],
    images: gallery,
  };
};

let packagesPromise;
/** Live packages, or the static catalogue when there are none or Firestore cannot be reached. */
export const fetchPackages = () => {
  packagesPromise ??= previewRecords('packages')
    .then(async (drafts) => {
      if (drafts) return drafts.map((d) => toPackage(d.id, d));
      const snap = await withTimeout(getDocs(collection(db, 'packages')));
      if (snap.empty) return staticPackages.map((p) => toPackage(p.id, p));
      return snap.docs.filter((d) => d.data().isActive !== false).map((d) => ({ ...toPackage(d.id, d.data()), shareable: true }));
    })
    .catch((error) => {
      console.warn('Showing the static catalogue:', error.message);
      return staticPackages.map((p) => toPackage(p.id, p));
    });
  return packagesPromise;
};

/** Approved reviews, newest first. Throws when they cannot be loaded. */
export const fetchReviews = async ({ packageId, max = 50 } = {}) => {
  const filters = [where('status', '==', 'approved')];
  if (packageId) filters.push(where('packageId', '==', packageId));
  const snap = await withTimeout(getDocs(query(collection(db, 'reviews'), ...filters, orderBy('createdAt', 'desc'), limit(max))));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
};

export const fetchGallery = async () => {
  const drafts = await previewRecords('gallery');
  const photos = drafts ? drafts.sort((a, b) => (a.order || 0) - (b.order || 0))
    : (await withTimeout(getDocs(query(collection(db, 'gallery'), orderBy('order', 'asc'), limit(200))))).docs.map((d) => d.data()).filter((g) => g.hidden !== true).slice(0, 100);
  return photos.map((g) => ({ url: usable(g.imageUrl), caption: g.caption || '', alt: g.alt || g.caption || '', credit: g.credit || '', tags: Array.isArray(g.tags) ? g.tags : [] }))
    .filter((g) => g.url);
};

let ratePromise;
/** Indicative USD to KES rate set by an administrator, or null. */
export const fetchKesRate = () => {
  ratePromise ??= withTimeout(getDoc(doc(db, 'settings', 'public')))
    .then((snap) => Number(snap.data()?.usdToKes) || null)
    .catch(() => null);
  return ratePromise;
};
