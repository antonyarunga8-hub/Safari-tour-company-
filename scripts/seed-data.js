const admin = require('firebase-admin');

// Initialize with Application Default Credentials
admin.initializeApp({
  credential: admin.credential.applicationDefault()
});

const db = admin.firestore();

const packages = [
  {
    id: 'package-serengeti-explorer',
    title: 'Serengeti Explorer',
    durationDays: 7,
    location: 'Tanzania',
    priceFrom: 1800,
    rating: 4.8,
    reviewCount: 34,
    highlights: ['Big Five game drives', 'Sunset hot air balloon', 'Ngorongoro Crater visit', 'Maasai village tour'],
    itinerary: [
      { day: 1, description: 'Arrival in Arusha and transfer to lodge.' },
      { day: 2, description: 'Drive to Serengeti National Park, afternoon game drive.' },
      { day: 3, description: 'Full day game drive in Serengeti.' },
      { day: 4, description: 'Hot air balloon safari and Maasai village visit.' },
      { day: 5, description: 'Drive to Ngorongoro Conservation Area.' },
      { day: 6, description: 'Ngorongoro Crater descent.' },
      { day: 7, description: 'Return to Arusha and departure.' }
    ],
    images: [
      'https://placehold.co/800x600/2D5016/FFFFFF?text=Serengeti+Explorer+1',
      'https://placehold.co/800x600/2D5016/FFFFFF?text=Serengeti+Explorer+2',
      'https://placehold.co/800x600/2D5016/FFFFFF?text=Serengeti+Explorer+3'
    ]
  },
  {
    id: 'package-kenya-big-five',
    title: 'Kenya Big Five Safari',
    durationDays: 5,
    location: 'Kenya (Masai Mara)',
    priceFrom: 1500,
    rating: 4.9,
    reviewCount: 42,
    highlights: ['Big Five guaranteed sightings', 'Mara River crossing', 'Bush breakfast', 'Night game drive'],
    itinerary: [
      { day: 1, description: 'Arrival in Nairobi, flight to Masai Mara.' },
      { day: 2, description: 'Full day exploring the Mara plains.' },
      { day: 3, description: 'Early morning game drive, bush breakfast.' },
      { day: 4, description: 'Visit Mara River, afternoon relaxation, night game drive.' },
      { day: 5, description: 'Flight back to Nairobi.' }
    ],
    images: [
      'https://placehold.co/800x600/2D5016/FFFFFF?text=Kenya+Big+Five+1',
      'https://placehold.co/800x600/2D5016/FFFFFF?text=Kenya+Big+Five+2',
      'https://placehold.co/800x600/2D5016/FFFFFF?text=Kenya+Big+Five+3'
    ]
  },
  {
    id: 'package-great-migration',
    title: 'Great Migration Safari',
    durationDays: 10,
    location: 'Tanzania & Kenya',
    priceFrom: 3200,
    rating: 4.7,
    reviewCount: 28,
    highlights: ['Wildebeest migration', 'Cross-border experience', 'Serengeti to Mara', 'Photography workshop'],
    itinerary: [
      { day: 1, description: 'Arrive in Kilimanjaro.' },
      { day: 2, description: 'Transfer to Central Serengeti.' },
      { day: 3, description: 'Migration tracking.' },
      { day: 4, description: 'Northern Serengeti game drives.' },
      { day: 5, description: 'Cross into Kenya (Masai Mara).' },
      { day: 6, description: 'Mara River crossings viewing.' },
      { day: 7, description: 'Photography workshop in the field.' },
      { day: 8, description: 'Full day Mara exploration.' },
      { day: 9, description: 'Cultural exchange and farewell dinner.' },
      { day: 10, description: 'Departure.' }
    ],
    images: [
      'https://placehold.co/800x600/2D5016/FFFFFF?text=Great+Migration+1',
      'https://placehold.co/800x600/2D5016/FFFFFF?text=Great+Migration+2',
      'https://placehold.co/800x600/2D5016/FFFFFF?text=Great+Migration+3',
      'https://placehold.co/800x600/2D5016/FFFFFF?text=Great+Migration+4'
    ]
  },
  {
    id: 'package-amboseli-elephant',
    title: 'Amboseli Elephant Safari',
    durationDays: 4,
    location: 'Kenya (Amboseli)',
    priceFrom: 1200,
    rating: 4.6,
    reviewCount: 19,
    highlights: ['Mt. Kilimanjaro views', 'Elephant herds', 'Bird watching', 'Maasai culture'],
    itinerary: [
      { day: 1, description: 'Drive from Nairobi to Amboseli.' },
      { day: 2, description: 'Morning and evening game drives with Kilimanjaro backdrop.' },
      { day: 3, description: 'Swamp observation and bird watching.' },
      { day: 4, description: 'Return to Nairobi.' }
    ],
    images: [
      'https://placehold.co/800x600/2D5016/FFFFFF?text=Amboseli+Elephant+1',
      'https://placehold.co/800x600/2D5016/FFFFFF?text=Amboseli+Elephant+2',
      'https://placehold.co/800x600/2D5016/FFFFFF?text=Amboseli+Elephant+3'
    ]
  },
  {
    id: 'package-zanzibar-combo',
    title: 'Zanzibar Beach & Safari Combo',
    durationDays: 8,
    location: 'Tanzania & Zanzibar',
    priceFrom: 2500,
    rating: 4.8,
    reviewCount: 31,
    highlights: ['Serengeti safari', 'Zanzibar beaches', 'Spice tour', 'Stone Town heritage', 'Snorkeling'],
    itinerary: [
      { day: 1, description: 'Arrive Arusha.' },
      { day: 2, description: 'Serengeti game drive.' },
      { day: 3, description: 'Serengeti full day.' },
      { day: 4, description: 'Flight to Zanzibar, check in to beach resort.' },
      { day: 5, description: 'Beach relaxation and snorkeling.' },
      { day: 6, description: 'Spice farm tour.' },
      { day: 7, description: 'Stone Town heritage walk.' },
      { day: 8, description: 'Departure.' }
    ],
    images: [
      'https://placehold.co/800x600/2D5016/FFFFFF?text=Zanzibar+Combo+1',
      'https://placehold.co/800x600/2D5016/FFFFFF?text=Zanzibar+Combo+2',
      'https://placehold.co/800x600/2D5016/FFFFFF?text=Zanzibar+Combo+3'
    ]
  },
  {
    id: 'package-gorilla-trekking',
    title: 'Gorilla Trekking Rwanda',
    durationDays: 6,
    location: 'Rwanda (Volcanoes NP)',
    priceFrom: 4500,
    rating: 5.0,
    reviewCount: 15,
    highlights: ['Mountain gorilla encounter', 'Golden monkey trek', 'Genocide memorial', 'Lake Kivu'],
    itinerary: [
      { day: 1, description: 'Arrive Kigali, Genocide memorial visit.' },
      { day: 2, description: 'Drive to Volcanoes National Park.' },
      { day: 3, description: 'Gorilla trekking experience.' },
      { day: 4, description: 'Golden monkey tracking.' },
      { day: 5, description: 'Transfer to Lake Kivu for relaxation.' },
      { day: 6, description: 'Return to Kigali and departure.' }
    ],
    images: [
      'https://placehold.co/800x600/2D5016/FFFFFF?text=Gorilla+Trek+1',
      'https://placehold.co/800x600/2D5016/FFFFFF?text=Gorilla+Trek+2',
      'https://placehold.co/800x600/2D5016/FFFFFF?text=Gorilla+Trek+3'
    ]
  }
];

const reviews = [
  { id: 'review-1', packageId: 'package-serengeti-explorer', rating: 5, name: 'Rose Kadembeki', comment: 'Absolutely stunning experience! The guide was amazing.', status: 'approved' },
  { id: 'review-2', packageId: 'package-serengeti-explorer', rating: 5, name: 'Maureen Ambasa', comment: 'Great trip, accommodations and food were world-class and the wildlife was spectacular.', status: 'approved' },
  { id: 'review-3', packageId: 'package-kenya-big-five', rating: 5, name: 'Jeremy Okutoyi', comment: 'Saw all the Big Five on the first day in Masai Mara! Unbelievable.', status: 'approved' },
  { id: 'review-4', packageId: 'package-kenya-big-five', rating: 5, name: 'Munawar Khalid', comment: 'Highly recommend this package. Perfect mix of adventure, luxury, and cultural connection.', status: 'approved' },
  { id: 'review-5', packageId: 'package-great-migration', rating: 5, name: 'Marvin Kichamu', comment: 'The river crossing is something I will never forget. Truly majestic.', status: 'approved' },
  { id: 'review-6', packageId: 'package-great-migration', rating: 5, name: 'Rose Kadembeki', comment: 'Seamless cross-border organization and breathtaking vistas.', status: 'approved' },
  { id: 'review-7', packageId: 'package-amboseli-elephant', rating: 5, name: 'Jeremy Okutoyi', comment: 'Elephants everywhere with Kilimanjaro in the background. Postcard perfect.', status: 'approved' },
  { id: 'review-8', packageId: 'package-amboseli-elephant', rating: 5, name: 'Maureen Ambasa', comment: 'Unbeatable sunrise game drives and warm hospitality.', status: 'approved' },
  { id: 'review-9', packageId: 'package-zanzibar-combo', rating: 5, name: 'Munawar Khalid', comment: 'Best of both worlds. The beaches in Zanzibar combined with Serengeti safari are breathtaking.', status: 'approved' },
  { id: 'review-10', packageId: 'package-zanzibar-combo', rating: 5, name: 'Marvin Kichamu', comment: 'Loved the spice tour and dhow cruise. The safari was flawlessly executed.', status: 'approved' },
  { id: 'review-11', packageId: 'package-gorilla-trekking', rating: 5, name: 'Rose Kadembeki', comment: 'A once in a lifetime opportunity. Deepest respect to the ranger guides.', status: 'approved' },
  { id: 'review-12', packageId: 'package-gorilla-trekking', rating: 5, name: 'Jeremy Okutoyi', comment: 'Worth every single penny. An unforgettable encounter with mountain gorillas.', status: 'approved' }
];

const galleryImages = Array.from({ length: 10 }).map((_, i) => ({
  id: `gallery-${i + 1}`,
  imageUrl: `https://placehold.co/800x600/2D5016/FFFFFF?text=Gallery+Image+${i + 1}`,
  caption: `Beautiful safari moment ${i + 1}`,
  tags: ['wildlife', 'safari', 'landscape'][i % 3], // simple rotation
  order: i
}));

const bookings = [
  {
    id: 'booking-pending-1',
    packageId: 'package-serengeti-explorer',
    customer: { name: 'Mike Tester', email: 'mike@example.com' },
    guests: 2,
    travelDates: '2026-10-10 to 2026-10-17',
    status: 'pending',
    totalPrice: 3600
  },
  {
    id: 'booking-confirmed-2',
    packageId: 'package-kenya-big-five',
    customer: { name: 'Sarah Confirmed', email: 'sarah@example.com' },
    guests: 4,
    travelDates: '2026-11-01 to 2026-11-05',
    status: 'confirmed',
    totalPrice: 6000
  }
];

async function seedData() {
  console.log('Starting database seed...');
  const batch = db.batch();

  packages.forEach(pkg => {
    const ref = db.collection('packages').doc(pkg.id);
    batch.set(ref, pkg);
  });

  reviews.forEach(rev => {
    const ref = db.collection('reviews').doc(rev.id);
    batch.set(ref, rev);
  });

  galleryImages.forEach(img => {
    const ref = db.collection('gallery').doc(img.id);
    batch.set(ref, img);
  });

  bookings.forEach(bk => {
    const ref = db.collection('bookings').doc(bk.id);
    batch.set(ref, bk);
  });

  try {
    await batch.commit();
    console.log('Successfully seeded data!');
  } catch (err) {
    console.error('Error seeding data:', err);
  }
}

seedData();
