/**
 * The published safari catalogue as static data.
 *
 * Shown when Firestore has no packages or cannot be reached, and used by
 * scripts/seed-data.js to fill an empty database. Once packages exist in
 * Firestore, those are what visitors see and the admin portal edits.
 *
 * Ratings are left out: they are calculated from approved reviews only.
 */
export const staticPackages = [
  {
    id: 'package-serengeti-explorer',
    slug: 'serengeti-explorer',
    title: 'Serengeti Explorer',
    destination: 'Serengeti, Tanzania',
    duration: 7,
    price: 1800,
    image: '/assets/images/hero-safari.jpg',
    description: 'Experience the world-renowned wildlife of Serengeti National Park and the stunning Ngorongoro Crater on this comprehensive 7-day guided safari.',
    highlights: ['Big Five game drives', 'Sunset hot air balloon option', 'Ngorongoro Crater full-day tour', 'Maasai village cultural immersion'],
    itinerary: [
      { day: 1, title: 'Arrival in Arusha', content: 'Arrive at Kilimanjaro International Airport. Meet your safari guide and transfer to your luxury hotel in Arusha for briefing and welcome dinner.' },
      { day: 2, title: 'Arusha to Tarangire National Park', content: 'Morning drive to Tarangire National Park, famous for its ancient baobab trees and massive elephant herds. Afternoon game drive.' },
      { day: 3, title: 'Ngorongoro Crater Conservation Area', content: 'Descend 600 meters into the Ngorongoro Crater for a full day of game viewing. Spot black rhinos, lions, and flamingos on the crater floor.' },
      { day: 4, title: 'Serengeti National Park (Central)', content: 'Travel through the Malanja Depression into the endless plains of the Serengeti. Afternoon game drive in the Seronera Valley.' },
      { day: 5, title: 'Full Day Serengeti Game Drives', content: 'Dawn and dusk game drives exploring riverbanks and kopjes for leopard, cheetah, and large prides of lions.' },
      { day: 6, title: 'Northern Serengeti & Mara River', content: 'Explore northern Serengeti plains and river ecosystems with a bush picnic lunch.' },
      { day: 7, title: 'Departure flight to Arusha', content: 'Early morning game drive, bush breakfast, and scenic flight back to Arusha for your connecting journey.' }
    ],
    images: ['/assets/images/hero-safari.jpg', '/assets/images/sunset-acacia.jpg', '/assets/images/safari-vehicle.jpg']
  },
  {
    id: 'package-kenya-big-five',
    slug: 'kenya-big-five',
    title: 'Kenya Big Five Safari',
    destination: 'Masai Mara, Kenya',
    duration: 5,
    price: 1500,
    image: '/assets/images/lion-pride.jpg',
    description: 'Immerse yourself in Africa’s premier wildlife sanctuary with guaranteed sightings of lion prides, leopards, rhinos, elephants, and buffalos.',
    highlights: ['Big Five guaranteed sightings', 'Mara River game drives', 'Traditional bush breakfast', 'Night game drive option'],
    itinerary: [
      { day: 1, title: 'Nairobi to Masai Mara', content: 'Depart Nairobi via the Great Rift Valley viewpoint to the world-famous Masai Mara. Afternoon predator tracking game drive.' },
      { day: 2, title: 'Full Day in Masai Mara Reserve', content: 'Full day game tracking across the rolling grasslands with a picnic lunch under an acacia tree.' },
      { day: 3, title: 'Mara River & Wildlife Action', content: 'Visit the Mara River where hippos and crocodiles thrive. Search for leopards in the riverine forest.' },
      { day: 4, title: 'Maasai Cultural Village & Bush Dinner', content: 'Morning game drive followed by a cultural exchange at a local Maasai Manyatta and a starlit bush dinner.' },
      { day: 5, title: 'Sunrise Drive & Return to Nairobi', content: 'Early morning game drive catching predators at their most active, breakfast, and return drive/flight to Nairobi.' }
    ],
    images: ['/assets/images/lion-pride.jpg', '/assets/images/maasai-culture.jpg', '/assets/images/safari-vehicle.jpg']
  },
  {
    id: 'package-great-migration',
    slug: 'great-migration',
    title: 'Great Migration Safari',
    destination: 'Kenya & Tanzania',
    duration: 10,
    price: 3200,
    image: '/assets/images/wildebeest-migration.jpg',
    description: 'Witness the greatest wildlife spectacle on Earth as over two million wildebeest and zebras brave predator-filled rivers across the Serengeti-Mara ecosystem.',
    highlights: ['Great Migration river crossings', 'Cross-border expedition', 'Dedicated photography guides', 'Serengeti & Masai Mara combined'],
    itinerary: [
      { day: 1, title: 'Arrival in Nairobi', content: 'Welcome to Kenya. Relax and prepare with your expedition lead.' },
      { day: 2, title: 'Nairobi to Amboseli National Park', content: 'Drive to Amboseli for afternoon views of elephant herds before Mt. Kilimanjaro.' },
      { day: 3, title: 'Lake Nakuru National Park', content: 'Visit Lake Nakuru to observe white and black rhinos and vibrant birdlife.' },
      { day: 4, title: 'Masai Mara Northern Sector', content: 'Arrive at the Mara and track the incoming herds of wildebeest.' },
      { day: 5, title: 'Mara River Migration Watch', content: 'Full day waiting along crossing points for dramatic herd crossings.' },
      { day: 6, title: 'Cross to Northern Serengeti (Tanzania)', content: 'Border crossing into Tanzania’s pristine northern Serengeti reserve.' },
      { day: 7, title: 'Serengeti Migration Tracking', content: 'Follow the massive columns of grazers followed by lions and hyenas.' },
      { day: 8, title: 'Central Serengeti Seronera', content: 'Explore the predator capital of the Serengeti.' },
      { day: 9, title: 'Ngorongoro Crater Floor', content: 'Descend for a spectacular full-day safari in the UNESCO World Heritage crater.' },
      { day: 10, title: 'Departure from Arusha / Kilimanjaro', content: 'Scenic drive to Arusha with cultural craft stop before departure.' }
    ],
    images: ['/assets/images/wildebeest-migration.jpg', '/assets/images/hero-safari.jpg', '/assets/images/lion-pride.jpg']
  },
  {
    id: 'package-amboseli-elephant',
    slug: 'amboseli-elephant',
    title: 'Amboseli Elephant Safari',
    destination: 'Amboseli, Kenya',
    duration: 4,
    price: 1200,
    image: '/assets/images/elephant-kilimanjaro.jpg',
    description: 'Iconic views of Mount Kilimanjaro towering above free-ranging herds of Africa’s largest tuskers across Amboseli’s emerald swamps and acacia woodlands.',
    highlights: ['Mt. Kilimanjaro panoramic backdrop', 'Huge free-roaming elephant herds', 'Observation Hill 360-degree views', 'Maasai guided nature walk'],
    itinerary: [
      { day: 1, title: 'Nairobi to Amboseli National Park', content: 'Morning drive south through scenic Maasai plains into Amboseli. Afternoon game drive along the swamps.' },
      { day: 2, title: 'Kilimanjaro Dawn & Full Day Safari', content: 'Early sunrise photography with clear views of Kilimanjaro’s snowy peak and elephants grazing below.' },
      { day: 3, title: 'Observation Hill & Enkong Narok Swamp', content: 'Visit Observation Hill for a panoramic view of the park, followed by a guided birding and wildlife walk.' },
      { day: 4, title: 'Morning Drive & Return to Nairobi', content: 'Final sunrise game drive, breakfast at lodge, and transfer back to Nairobi.' }
    ],
    images: ['/assets/images/elephant-kilimanjaro.jpg', '/assets/images/sunset-acacia.jpg', '/assets/images/safari-vehicle.jpg']
  },
  {
    id: 'package-zanzibar-combo',
    slug: 'zanzibar-combo',
    title: 'Zanzibar Beach & Safari Combo',
    destination: 'Zanzibar, Tanzania',
    duration: 8,
    price: 2500,
    image: '/assets/images/zanzibar-beach.jpg',
    description: 'The ultimate African holiday combining the thrill of Serengeti Big Five wildlife encounters with tropical relaxation on Zanzibar’s spice-scented white sand beaches.',
    highlights: ['Serengeti game drives', 'Stone Town historic UNESCO tour', 'Pristine Zanzibar coral reefs & dhow cruise', 'Spice plantation guided tour'],
    itinerary: [
      { day: 1, title: 'Arrival in Arusha', content: 'Welcome to Tanzania. Meet your safari guide and relax in Arusha.' },
      { day: 2, title: 'Serengeti National Park Game Safari', content: 'Fly into the Serengeti for an action-packed afternoon game drive.' },
      { day: 3, title: 'Full Day Serengeti Big Five Experience', content: 'Explore the Serengeti savanna from sunrise to sunset.' },
      { day: 4, title: 'Fly from Serengeti to Zanzibar Island', content: 'Morning bush flight straight to Zanzibar. Transfer to your luxury oceanfront resort.' },
      { day: 5, title: 'Stone Town & Spice Tour', content: 'Guided walking tour through historic Stone Town alleys and aromatic spice plantations.' },
      { day: 6, title: 'Dhow Cruise & Mnemba Atoll Snorkeling', content: 'Sail on a traditional wooden dhow to crystal clear reefs for world-class marine life snorkeling.' },
      { day: 7, title: 'Beach Relaxation & Sunset Dinner', content: 'Full leisure day on the white sands of Nungwi/Kendwa with fresh seafood dinner.' },
      { day: 8, title: 'Departure from Zanzibar', content: 'Morning beach walk, check-out, and transfer to Zanzibar International Airport.' }
    ],
    images: ['/assets/images/zanzibar-beach.jpg', '/assets/images/hero-safari.jpg', '/assets/images/sunset-acacia.jpg']
  },
  {
    id: 'package-gorilla-trekking',
    slug: 'gorilla-trekking',
    title: 'Gorilla Trekking Rwanda',
    destination: 'Volcanoes NP, Rwanda',
    duration: 6,
    price: 4500,
    image: '/assets/images/gorilla-trekking.jpg',
    description: 'An unforgettable encounter with endangered mountain gorillas in the misty volcanic rainforests of Volcanoes National Park, Rwanda.',
    highlights: ['Official Mountain Gorilla trekking permit', 'Golden monkey tracking adventure', 'Kigali Genocide Memorial & cultural visit', 'Lake Kivu luxury relaxation'],
    itinerary: [
      { day: 1, title: 'Arrival in Kigali', content: 'Arrive at Kigali International Airport. City tour including the Kigali Genocide Memorial and transfer to hotel.' },
      { day: 2, title: 'Kigali to Volcanoes National Park', content: 'Scenic drive through Rwanda’s "Land of a Thousand Hills" to Musanze at the foothills of the Virunga volcanoes.' },
      { day: 3, title: 'The Ultimate Gorilla Trekking Experience', content: 'Early morning ranger briefing followed by a trek through bamboo forests to spend an awe-inspiring hour with a mountain gorilla family.' },
      { day: 4, title: 'Golden Monkey Trekking & Cultural Village', content: 'Trek to see endangered golden monkeys, followed by a visit to the Gorilla Guardians cultural village.' },
      { day: 5, title: 'Lake Kivu Scenic Relaxation', content: 'Transfer to beautiful Lake Kivu for a relaxing boat cruise and waterfront lunch.' },
      { day: 6, title: 'Return to Kigali & Departure', content: 'Scenic drive back to Kigali, craft shopping at Caplaki village, and airport transfer.' }
    ],
    images: ['/assets/images/gorilla-trekking.jpg', '/assets/images/maasai-culture.jpg', '/assets/images/safari-vehicle.jpg']
  }
];
