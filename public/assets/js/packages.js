import { formatCurrency } from './main.js';

// Fallback Data
const fallbackPackages = [
  {
    id: 'pkg-1',
    slug: 'serengeti-explorer',
    title: 'Serengeti Explorer',
    destination: 'Serengeti, Tanzania',
    duration: 7,
    price: 1800,
    rating: 4.8,
    reviews: 34,
    image: 'assets/images/hero-safari.jpg',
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
    images: ['assets/images/hero-safari.jpg', 'assets/images/sunset-acacia.jpg', 'assets/images/safari-vehicle.jpg']
  },
  {
    id: 'pkg-2',
    slug: 'kenya-big-five',
    title: 'Kenya Big Five Safari',
    destination: 'Masai Mara, Kenya',
    duration: 5,
    price: 1500,
    rating: 4.9,
    reviews: 52,
    image: 'assets/images/lion-pride.jpg',
    description: 'Immerse yourself in Africa’s premier wildlife sanctuary with guaranteed sightings of lion prides, leopards, rhinos, elephants, and buffalos.',
    highlights: ['Big Five guaranteed sightings', 'Mara River game drives', 'Traditional bush breakfast', 'Night game drive option'],
    itinerary: [
      { day: 1, title: 'Nairobi to Masai Mara', content: 'Depart Nairobi via the Great Rift Valley viewpoint to the world-famous Masai Mara. Afternoon predator tracking game drive.' },
      { day: 2, title: 'Full Day in Masai Mara Reserve', content: 'Full day game tracking across the rolling grasslands with a picnic lunch under an acacia tree.' },
      { day: 3, title: 'Mara River & Wildlife Action', content: 'Visit the Mara River where hippos and crocodiles thrive. Search for leopards in the riverine forest.' },
      { day: 4, title: 'Maasai Cultural Village & Bush Dinner', content: 'Morning game drive followed by a cultural exchange at a local Maasai Manyatta and a starlit bush dinner.' },
      { day: 5, title: 'Sunrise Drive & Return to Nairobi', content: 'Early morning game drive catching predators at their most active, breakfast, and return drive/flight to Nairobi.' }
    ],
    images: ['assets/images/lion-pride.jpg', 'assets/images/maasai-culture.jpg', 'assets/images/safari-vehicle.jpg']
  },
  {
    id: 'pkg-3',
    slug: 'great-migration',
    title: 'Great Migration Safari',
    destination: 'Kenya & Tanzania',
    duration: 10,
    price: 3200,
    rating: 4.7,
    reviews: 28,
    image: 'assets/images/wildebeest-migration.jpg',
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
    images: ['assets/images/wildebeest-migration.jpg', 'assets/images/hero-safari.jpg', 'assets/images/lion-pride.jpg']
  },
  {
    id: 'pkg-4',
    slug: 'amboseli-elephant',
    title: 'Amboseli Elephant Safari',
    destination: 'Amboseli, Kenya',
    duration: 4,
    price: 1200,
    rating: 4.6,
    reviews: 41,
    image: 'assets/images/elephant-kilimanjaro.jpg',
    description: 'Iconic views of Mount Kilimanjaro towering above free-ranging herds of Africa’s largest tuskers across Amboseli’s emerald swamps and acacia woodlands.',
    highlights: ['Mt. Kilimanjaro panoramic backdrop', 'Huge free-roaming elephant herds', 'Observation Hill 360-degree views', 'Maasai guided nature walk'],
    itinerary: [
      { day: 1, title: 'Nairobi to Amboseli National Park', content: 'Morning drive south through scenic Maasai plains into Amboseli. Afternoon game drive along the swamps.' },
      { day: 2, title: 'Kilimanjaro Dawn & Full Day Safari', content: 'Early sunrise photography with clear views of Kilimanjaro’s snowy peak and elephants grazing below.' },
      { day: 3, title: 'Observation Hill & Enkong Narok Swamp', content: 'Visit Observation Hill for a panoramic view of the park, followed by a guided birding and wildlife walk.' },
      { day: 4, title: 'Morning Drive & Return to Nairobi', content: 'Final sunrise game drive, breakfast at lodge, and transfer back to Nairobi.' }
    ],
    images: ['assets/images/elephant-kilimanjaro.jpg', 'assets/images/sunset-acacia.jpg', 'assets/images/safari-vehicle.jpg']
  },
  {
    id: 'pkg-5',
    slug: 'zanzibar-combo',
    title: 'Zanzibar Beach & Safari Combo',
    destination: 'Zanzibar, Tanzania',
    duration: 8,
    price: 2500,
    rating: 4.8,
    reviews: 19,
    image: 'assets/images/zanzibar-beach.jpg',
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
    images: ['assets/images/zanzibar-beach.jpg', 'assets/images/hero-safari.jpg', 'assets/images/sunset-acacia.jpg']
  },
  {
    id: 'pkg-6',
    slug: 'gorilla-trekking',
    title: 'Gorilla Trekking Rwanda',
    destination: 'Volcanoes NP, Rwanda',
    duration: 6,
    price: 4500,
    rating: 5.0,
    reviews: 32,
    image: 'assets/images/gorilla-trekking.jpg',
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
    images: ['assets/images/gorilla-trekking.jpg', 'assets/images/maasai-culture.jpg', 'assets/images/safari-vehicle.jpg']
  }
];

const renderStars = (rating) => {
  const fullStars = Math.floor(rating);
  let starsHtml = '';
  for (let i = 0; i < 5; i++) {
    if (i < fullStars) {
      starsHtml += '<span class="star-filled">★</span>';
    } else {
      starsHtml += '<span class="star-empty">★</span>';
    }
  }
  return starsHtml;
};

const createCard = (pkg) => {
  return `
    <div class="card">
      <div class="card-img-wrapper">
        <img src="${pkg.image}" alt="${pkg.title}" class="card-img" loading="lazy">
        <span class="card-badge">${pkg.duration} Days</span>
      </div>
      <div class="card-body">
        <div class="card-meta">
          <span class="card-location">📍 ${pkg.destination}</span>
        </div>
        <h3 class="card-title"><a href="package-detail.html?slug=${pkg.slug}">${pkg.title}</a></h3>
        <div class="card-rating">
          ${renderStars(pkg.rating)}
          <span class="rating-count">(${pkg.reviews} reviews)</span>
        </div>
        <div class="card-footer">
          <div class="card-price">From ${formatCurrency(pkg.price)} <span class="card-price-unit">/ person</span></div>
          <a href="package-detail.html?slug=${pkg.slug}" class="btn btn-primary">View Details</a>
        </div>
      </div>
    </div>
  `;
};

const initCatalog = () => {
  const grid = document.getElementById('packages-grid');
  if (!grid) return;

  const loading = document.getElementById('packages-loading');
  const noResults = document.getElementById('no-results');
  const countEl = document.getElementById('packages-count');
  
  const destFilter = document.getElementById('filter-destination');
  const durFilter = document.getElementById('filter-duration');
  const priceFilter = document.getElementById('filter-price');
  const sortSelect = document.getElementById('sort-by');
  const searchInput = document.getElementById('search-input');

  const renderPackages = (packages) => {
    loading.classList.add('hidden');
    grid.innerHTML = '';
    
    if (packages.length === 0) {
      noResults.classList.remove('hidden');
      grid.classList.add('hidden');
    } else {
      noResults.classList.add('hidden');
      grid.classList.remove('hidden');
      packages.forEach(pkg => {
        grid.innerHTML += createCard(pkg);
      });
    }
    
    if (countEl) countEl.textContent = `${packages.length} packages found`;
  };

  const applyFilters = () => {
    let filtered = [...fallbackPackages];

    if (destFilter && destFilter.value) {
      filtered = filtered.filter(p => p.destination.toLowerCase().includes(destFilter.value.toLowerCase()));
    }
    if (durFilter && durFilter.value) {
      const parts = durFilter.value.split('-');
      if (parts.length === 2) {
        filtered = filtered.filter(p => p.duration >= parseInt(parts[0]) && p.duration <= parseInt(parts[1]));
      } else if (durFilter.value === '8+' || durFilter.value === '10+') {
        filtered = filtered.filter(p => p.duration >= 8);
      }
    }
    if (searchInput && searchInput.value) {
      const q = searchInput.value.toLowerCase();
      filtered = filtered.filter(p => p.title.toLowerCase().includes(q) || p.destination.toLowerCase().includes(q) || p.highlights.some(h => h.toLowerCase().includes(q)));
    }
    if (priceFilter && priceFilter.value) {
       const parts = priceFilter.value.split('-');
       if(parts.length === 2) {
           filtered = filtered.filter(p => p.price >= parseInt(parts[0]) && p.price <= parseInt(parts[1]));
       } else if (priceFilter.value === '3000+' || priceFilter.value === '2500+') {
           filtered = filtered.filter(p => p.price >= 2500);
       }
    }

    if (sortSelect && sortSelect.value) {
      switch (sortSelect.value) {
        case 'price-asc': filtered.sort((a, b) => a.price - b.price); break;
        case 'price-desc': filtered.sort((a, b) => b.price - a.price); break;
        case 'duration-asc': filtered.sort((a, b) => a.duration - b.duration); break;
        case 'duration-desc': filtered.sort((a, b) => b.duration - a.duration); break;
        case 'rating': filtered.sort((a, b) => b.rating - a.rating); break;
      }
    }

    renderPackages(filtered);
  };

  // Parse URL Parameters for initial search
  const urlParams = new URLSearchParams(window.location.search);
  const destParam = urlParams.get('dest') || urlParams.get('destination');
  const durParam = urlParams.get('dur') || urlParams.get('duration');
  const qParam = urlParams.get('q') || urlParams.get('search');
  const priceParam = urlParams.get('price');
  const sortParam = urlParams.get('sort');

  if (destParam && destFilter) {
    if (destParam.includes('tanzania') || destParam.includes('serengeti') || destParam.includes('zanzibar')) {
      destFilter.value = 'tanzania';
    } else if (destParam.includes('kenya') || destParam.includes('mara') || destParam.includes('amboseli')) {
      destFilter.value = 'kenya';
    } else if (destParam.includes('rwanda') || destParam.includes('volcano')) {
      destFilter.value = 'rwanda';
    }
  }

  if (durParam && durFilter) {
    if (durParam.includes('4-5') || durParam.includes('6-7') || durParam.includes('4-7')) {
      durFilter.value = '4-7';
    } else if (durParam.includes('1-3')) {
      durFilter.value = '1-3';
    } else if (durParam.includes('8') || durParam.includes('10')) {
      durFilter.value = '8+';
    }
  }

  if (qParam && searchInput) {
    searchInput.value = qParam;
  }

  if (priceParam && priceFilter) {
    priceFilter.value = priceParam;
  }

  if (sortParam && sortSelect) {
    sortSelect.value = sortParam;
  }

  [destFilter, durFilter, priceFilter, sortSelect].forEach(el => {
    if (el) el.addEventListener('change', applyFilters);
  });
  
  if (searchInput) {
    searchInput.addEventListener('input', applyFilters);
  }

  // Initial render
  setTimeout(applyFilters, 200);
};

const initDetail = () => {
  const urlParams = new URLSearchParams(window.location.search);
  let slug = urlParams.get('slug');
  if (!slug) {
    slug = 'serengeti-explorer';
  }

  const pkg = fallbackPackages.find(p => p.slug === slug) || fallbackPackages[0];
  const loading = document.getElementById('detail-loading');
  const content = document.getElementById('page-content');
  const error = document.getElementById('detail-error');

  if (loading) loading.classList.add('hidden');

  if (!pkg) {
    if (error) error.classList.remove('hidden');
    return;
  }

  if (content) content.classList.remove('hidden');

  // Populate Hero
  const title = document.getElementById('hero-title');
  if (title) title.textContent = pkg.title;
  
  const stars = document.getElementById('hero-stars');
  if (stars) stars.innerHTML = renderStars(pkg.rating);
  
  const reviews = document.getElementById('hero-reviews');
  if (reviews) reviews.textContent = `(${pkg.reviews} reviews)`;
  
  const price = document.getElementById('hero-price');
  if (price) price.textContent = formatCurrency(pkg.price);

  const hero = document.getElementById('package-hero');
  if (hero) {
    hero.style.backgroundImage = `linear-gradient(rgba(0,0,0,0.5), rgba(0,0,0,0.6)), url('${pkg.image}')`;
  }

  // Populate content
  const desc = document.getElementById('package-description');
  if (desc) desc.textContent = pkg.description;

  const highlights = document.getElementById('package-highlights');
  if (highlights) {
    highlights.innerHTML = pkg.highlights.map(h => `<li style="margin-bottom: 8px;">✨ ${h}</li>`).join('');
  }

  const itinerary = document.getElementById('package-itinerary');
  if (itinerary) {
    itinerary.innerHTML = pkg.itinerary.map((item, index) => `
      <div class="itinerary-item" style="margin-bottom: 12px; border: 1px solid var(--color-border); border-radius: var(--radius-md); overflow: hidden;">
        <div class="itinerary-header" style="cursor:pointer; font-weight:600; padding: 14px 18px; background: var(--color-surface-alt); display: flex; justify-content: space-between; align-items: center;">
          <span>Day ${item.day}: ${item.title}</span>
          <span style="font-size: 1.2rem;">${index === 0 ? '−' : '+'}</span>
        </div>
        <div class="itinerary-content" style="padding: 16px 18px; line-height: 1.6; display: ${index === 0 ? 'block' : 'none'}; background: var(--color-surface);">
          ${item.content}
        </div>
      </div>
    `).join('');

    itinerary.querySelectorAll('.itinerary-header').forEach(header => {
      header.addEventListener('click', (e) => {
        const itemHeader = e.currentTarget;
        const content = itemHeader.nextElementSibling;
        const toggleIcon = itemHeader.querySelector('span:last-child');
        const isHidden = content.style.display === 'none';
        
        itinerary.querySelectorAll('.itinerary-content').forEach(c => c.style.display = 'none');
        itinerary.querySelectorAll('.itinerary-header span:last-child').forEach(s => s.textContent = '+');
        
        if (isHidden) {
          content.style.display = 'block';
          if (toggleIcon) toggleIcon.textContent = '−';
        }
      });
    });
  }

  // Gallery Thumbnails
  const gallery = document.getElementById('package-gallery');
  if (gallery && pkg.images && pkg.images.length > 0) {
    gallery.innerHTML = pkg.images.map(img => `
      <div style="border-radius: var(--radius-md); overflow: hidden; height: 180px; box-shadow: var(--shadow-sm);">
        <img src="${img}" alt="${pkg.title}" style="width: 100%; height: 100%; object-fit: cover; transition: transform var(--transition-normal);" onmouseover="this.style.transform='scale(1.05)'" onmouseout="this.style.transform='scale(1)'">
      </div>
    `).join('');
  } else if (gallery) {
    gallery.innerHTML = `
      <div style="border-radius: var(--radius-md); overflow: hidden; height: 180px;">
        <img src="${pkg.image}" alt="${pkg.title}" style="width: 100%; height: 100%; object-fit: cover;">
      </div>
    `;
  }

  const sidebarPrice = document.getElementById('card-price');
  if (sidebarPrice) sidebarPrice.textContent = formatCurrency(pkg.price);
  
  const sidebarDuration = document.getElementById('card-duration');
  if (sidebarDuration) sidebarDuration.textContent = `${pkg.duration} Days`;

  // Reviews
  const avgRating = document.getElementById('avg-rating');
  if (avgRating) avgRating.textContent = pkg.rating.toFixed(1);
  const totalReviews = document.getElementById('total-reviews');
  if (totalReviews) totalReviews.textContent = `Based on ${pkg.reviews} verified reviews`;

  // Related packages
  const relatedGrid = document.getElementById('related-grid');
  if (relatedGrid) {
    const related = fallbackPackages.filter(p => p.slug !== pkg.slug).slice(0, 3);
    relatedGrid.innerHTML = related.map(createCard).join('');
  }

  // Dispatch event for booking.js
  window.currentLoadedPackage = pkg;
  window.dispatchEvent(new CustomEvent('packageLoaded', { detail: pkg }));
};

const init = () => {
  if (document.getElementById('packages-grid')) {
    initCatalog();
  }
  if (document.getElementById('page-content') || document.getElementById('package-hero') || document.getElementById('detail-loading')) {
    initDetail();
  }
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

export { fallbackPackages, renderStars };
