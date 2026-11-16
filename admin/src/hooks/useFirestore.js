import { useState, useEffect } from 'react';
import { 
  collection, 
  onSnapshot, 
  query, 
  orderBy, 
  doc, 
  setDoc, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  serverTimestamp 
} from 'firebase/firestore';
import { db } from '../firebase';

export function useCollection(collectionName, orderByField = 'createdAt', direction = 'desc') {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    setLoading(true);
    let q;
    try {
      if (orderByField) {
        q = query(collection(db, collectionName), orderBy(orderByField, direction));
      } else {
        q = collection(db, collectionName);
      }
    } catch {
      q = collection(db, collectionName);
    }

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const items = [];
      snapshot.forEach((doc) => {
        items.push({ id: doc.id, ...doc.data() });
      });
      setData(items);
      setLoading(false);
    }, (err) => {
      console.warn(`Firestore subscription warning on ${collectionName}:`, err);
      // Fallback query without orderBy in case index or field is missing
      const fallbackUnsub = onSnapshot(collection(db, collectionName), (fallbackSnap) => {
        const fallbackItems = [];
        fallbackSnap.forEach((doc) => {
          fallbackItems.push({ id: doc.id, ...doc.data() });
        });
        setData(fallbackItems);
        setLoading(false);
      }, (fallbackErr) => {
        console.error(`Firestore error on fallback ${collectionName}:`, fallbackErr);
        setError(fallbackErr);
        setLoading(false);
      });
      return () => fallbackUnsub();
    });

    return () => unsubscribe();
  }, [collectionName, orderByField, direction]);

  return { data, loading, error };
}

// Packages Service
export const packagesService = {
  async create(data) {
    const slug = data.slug || data.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const docId = data.id || `package-${slug}`;
    const payload = {
      ...data,
      slug,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'packages', docId), payload, { merge: true });
    return docId;
  },

  async update(id, data) {
    const payload = {
      ...data,
      updatedAt: serverTimestamp(),
    };
    await updateDoc(doc(db, 'packages', id), payload);
  },

  async remove(id) {
    await deleteDoc(doc(db, 'packages', id));
  }
};

// Bookings Service
export const bookingsService = {
  async updateStatus(id, status) {
    await updateDoc(doc(db, 'bookings', id), {
      status,
      updatedAt: serverTimestamp()
    });
  },

  async remove(id) {
    await deleteDoc(doc(db, 'bookings', id));
  }
};

// Reviews Service
export const reviewsService = {
  async updateStatus(id, status) {
    await updateDoc(doc(db, 'reviews', id), {
      status,
      moderatedAt: serverTimestamp()
    });
  },

  async remove(id) {
    await deleteDoc(doc(db, 'reviews', id));
  }
};

// Gallery Service
export const galleryService = {
  async add(item) {
    return await addDoc(collection(db, 'gallery'), {
      ...item,
      order: Number(item.order) || 0,
      createdAt: serverTimestamp()
    });
  },

  async update(id, item) {
    await updateDoc(doc(db, 'gallery', id), {
      ...item,
      order: Number(item.order) || 0,
      updatedAt: serverTimestamp()
    });
  },

  async remove(id) {
    await deleteDoc(doc(db, 'gallery', id));
  }
};

// Inquiries Service
export const inquiriesService = {
  async updateStatus(id, status) {
    await updateDoc(doc(db, 'inquiries', id), {
      status,
      updatedAt: serverTimestamp()
    });
  },

  async remove(id) {
    await deleteDoc(doc(db, 'inquiries', id));
  }
};
