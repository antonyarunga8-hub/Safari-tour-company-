import { db } from './firebase-config.js';
import { collection, getDocs, doc, getDoc, query, where, orderBy, limit } from 'firebase/firestore';
import { formatCurrency, showToast } from './main.js';

// Hardcoded fallback packages (used when Firestore is unavailable)
const FALLBACK_PACKAGES = [
  {
    id: "pkg-1",
    title: "Serengeti Explorer",
    slug: "serengeti-explorer",
    destination: "Serengeti Tanzania",
    durationDays: 5,
    priceFrom: 2200,
    rating: 4.9,
    reviewCount: 124,
    isActive: true,
    description: "Experience the ultimate African safari in the world-renowned Serengeti National Park. Witness the breathtaking landscapes, dense predator populations, and depending on the season, the majestic Great Migration. This 5-day adventure offers unparalleled wildlife viewing in one of the most famous sanctuaries on Earth.",
    highlights: [
      "Extensive game drives in the Serengeti",
      "Chance to witness the Great Migration",
      "Stay in premium tented camps",
      "Expert local Maasai guides"
    ],
    heroImage: "/assets/images/hero-safari.jpg",
    images: ["/assets/images/lion-pride.jpg", "/assets/images/sunset-acacia.jpg", "/assets/images/safari-vehicle.jpg"],
    itinerary: [
      {
        day: 1,
        title: "Arrival in Arusha & Briefing",
        description: "Arrive at Kilimanjaro International Airport where you will be met by our representative. Transfer to your boutique hotel in Arusha for a pre-safari briefing and welcome dinner."
      },
      {
        day: 2,
        title: "Journey to the Serengeti",
        description: "After breakfast, depart for the Serengeti. Enjoy a game drive en route to your lodge. The vast rolling plains will slowly reveal herds of zebras and wildebeests."
      },
      {
        day: 3,
        title: "Full Day Serengeti Game Drive",
        description: "Spend the entire day exploring the Serengeti. Morning and afternoon game drives offer the best chances to spot the Big Five, particularly the elusive leopard."
      },
      {
        day: 4,
        title: "Following the Migration",
        description: "Today focuses on tracking the massive herds of the Great Migration (seasonal). Witness predator-prey interactions and enjoy a picnic lunch in the bush."
      },
      {
        day: 5,
        title: "Morning Drive & Departure",
        description: "One last early morning game drive to catch the predators active. After breakfast, transfer to the airstrip for your flight back to Arusha for onward connections."
      }
    ]
  },
  {
    id: "pkg-2",
    title: "Kenya Big Five Safari",
    slug: "kenya-big-five-safari",
    destination: "Masai Mara Kenya",
    durationDays: 7,
    priceFrom: 3100,
    rating: 4.8,
    reviewCount: 98,
    isActive: true,
    description: "Discover the magic of Kenya's premium parks. This 7-day safari is specifically designed to maximize your chances of seeing the legendary Big Five: Lion, Leopard, Elephant, Rhino, and Buffalo. Journey through diverse landscapes from lakes to savannahs.",
    highlights: [
      "High probability of seeing the Big Five",
      "Visit Lake Nakuru's rhino sanctuary",
      "Extensive time in the Masai Mara",
      "Cultural visit to a Maasai Village"
    ],
    heroImage: "/assets/images/lion-pride.jpg",
    images: ["/assets/images/hero-safari.jpg", "/assets/images/safari-vehicle.jpg", "/assets/images/maasai-culture.jpg"],
    itinerary: [
      { day: 1, title: "Arrival in Nairobi", description: "Meet and greet in Nairobi, transfer to your luxury hotel." },
      { day: 2, title: "Lake Nakuru National Park", description: "Drive to Lake Nakuru. Afternoon game drive focusing on flamingos and rhinos." },
      { day: 3, title: "Lake Naivasha", description: "Morning boat ride on Lake Naivasha to see hippos, followed by a walking safari on Crescent Island." },
      { day: 4, title: "To the Masai Mara", description: "Drive to the famous Masai Mara. Afternoon game drive in this wildlife haven." },
      { day: 5, title: "Masai Mara Big Five Tracking", description: "Full day game drive with picnic lunch, specifically looking for big cats and the Big Five." },
      { day: 6, title: "Masai Mara & Cultural Visit", description: "Morning game drive. Afternoon visit to a traditional Maasai village." },
      { day: 7, title: "Return to Nairobi", description: "Final sunrise game drive. After breakfast, drive back to Nairobi." }
    ]
  },
  {
    id: "pkg-3",
    title: "Great Migration Safari",
    slug: "great-migration-safari",
    destination: "Masai Mara Kenya",
    durationDays: 8,
    priceFrom: 4500,
    rating: 5.0,
    reviewCount: 210,
    isActive: true,
    description: "Witness one of the natural world's most spectacular events. This safari times your visit to coincide with the dramatic river crossings of the Great Migration. An unforgettable experience of survival, drama, and sheer numbers.",
    highlights: [
      "Witness river crossings (seasonal)",
      "Hot air balloon safari included",
      "Stay in luxury mobile camps near the action",
      "Photography-focused guides"
    ],
    heroImage: "/assets/images/wildebeest-migration.jpg",
    images: ["/assets/images/lion-pride.jpg", "/assets/images/hero-safari.jpg", "/assets/images/sunset-acacia.jpg"],
    itinerary: [
      { day: 1, title: "Nairobi to Mara", description: "Fly directly from Nairobi to the Mara for maximum time in the park." },
      { day: 2, title: "Mara River Exploration", description: "Full day exploring the Mara River banks, waiting for crossings." },
      { day: 3, title: "The Drama of the Crossing", description: "Another day focused on the migration herds and the predators that follow them." },
      { day: 4, title: "Hot Air Balloon Safari", description: "Dawn hot air balloon ride over the herds, followed by a champagne breakfast." },
      { day: 5, title: "Mara Triangle", description: "Explore the less crowded Mara Triangle for diverse wildlife viewing." },
      { day: 6, title: "Predator Tracking", description: "Focus on lions, cheetahs, and leopards hunting the migratory herds." },
      { day: 7, title: "Farewell to the Mara", description: "Final full day of game drives and a spectacular sundowner." },
      { day: 8, title: "Departure", description: "Morning flight back to Nairobi." }
    ]
  },
  {
    id: "pkg-4",
    title: "Amboseli Elephant Safari",
    slug: "amboseli-elephant-safari",
    destination: "Amboseli Kenya",
    durationDays: 4,
    priceFrom: 1450,
    rating: 4.7,
    reviewCount: 85,
    isActive: true,
    description: "Get up close and personal with the massive elephant herds of Amboseli, all set against the stunning backdrop of Mount Kilimanjaro. A shorter but incredibly impactful safari experience perfect for wildlife photography.",
    highlights: [
      "Iconic views of Mount Kilimanjaro",
      "Massive herds of free-ranging elephants",
      "Observation Hill panoramic views",
      "Compact, highly rewarding itinerary"
    ],
    heroImage: "/assets/images/elephant-kilimanjaro.jpg",
    images: ["/assets/images/sunset-acacia.jpg", "/assets/images/safari-vehicle.jpg", "/assets/images/hero-safari.jpg"],
    itinerary: [
      { day: 1, title: "Nairobi to Amboseli", description: "Drive to Amboseli. Afternoon game drive as Kilimanjaro's peak often clears." },
      { day: 2, title: "Elephant Encounters", description: "Full day exploring the swamps and plains, focusing on the huge elephant herds." },
      { day: 3, title: "Observation Hill", description: "Morning drive to Observation Hill for panoramic views. Afternoon tracking predators." },
      { day: 4, title: "Departure", description: "Early morning drive for best Kilimanjaro photos, then return to Nairobi." }
    ]
  },
  {
    id: "pkg-5",
    title: "Zanzibar Beach & Safari Combo",
    slug: "zanzibar-beach-safari",
    destination: "Zanzibar",
    durationDays: 10,
    priceFrom: 3800,
    rating: 4.9,
    reviewCount: 156,
    isActive: true,
    description: "The perfect blend of adventure and relaxation. Spend the first half of your trip exploring the wild plains of Tanzania before flying to the exotic spice island of Zanzibar for pristine beaches, turquoise waters, and rich history.",
    highlights: [
      "Best of both worlds: Bush and Beach",
      "Tarangire and Ngorongoro Crater safari",
      "Stone Town historical tour",
      "Pristine white sand beaches"
    ],
    heroImage: "/assets/images/zanzibar-beach.jpg",
    images: ["/assets/images/lion-pride.jpg", "/assets/images/hero-safari.jpg", "/assets/images/sunset-acacia.jpg"],
    itinerary: [
      { day: 1, title: "Arrive Arusha", description: "Arrival and rest in Arusha." },
      { day: 2, title: "Tarangire National Park", description: "Famous for baobabs and elephants." },
      { day: 3, title: "Ngorongoro Crater", description: "Descend into the crater, a natural enclosure for diverse wildlife." },
      { day: 4, title: "Fly to Zanzibar", description: "Morning drive, then fly from Arusha to Zanzibar." },
      { day: 5, title: "Stone Town", description: "Guided tour of historic Stone Town and a spice farm." },
      { day: 6, title: "Beach Resort", description: "Transfer to a luxury beach resort on the east coast." },
      { day: 7, title: "Relaxation", description: "Free day to relax on the beach or snorkel." },
      { day: 8, title: "Dhow Cruise", description: "Sunset cruise on a traditional dhow." },
      { day: 9, title: "Beach Day", description: "Final full day of tropical relaxation." },
      { day: 10, title: "Departure", description: "Transfer to Zanzibar airport for departure." }
    ]
  },
  {
    id: "pkg-6",
    title: "Gorilla Trekking Rwanda",
    slug: "gorilla-trekking-rwanda",
    destination: "Rwanda",
    durationDays: 5,
    priceFrom: 5200,
    rating: 5.0,
    reviewCount: 67,
    isActive: true,
    description: "A profound and life-changing experience. Trek through the dense, misty rainforests of Volcanoes National Park to come face-to-face with the endangered mountain gorillas in their natural habitat.",
    highlights: [
      "Permits included for Gorilla Trekking",
      "Trek through lush rainforest",
      "Golden Monkey tracking",
      "Kigali City Tour and Memorial visit"
    ],
    heroImage: "/assets/images/gorilla-trekking.jpg",
    images: ["/assets/images/hero-safari.jpg", "/assets/images/safari-vehicle.jpg", "/assets/images/sunset-acacia.jpg"],
    itinerary: [
      { day: 1, title: "Arrival in Kigali", description: "Arrive in Kigali. City tour including the moving Genocide Memorial." },
      { day: 2, title: "To Volcanoes National Park", description: "Scenic drive through the 'Land of a Thousand Hills' to Musanze." },
      { day: 3, title: "The Gorilla Trek", description: "The big day! Early morning briefing, then trek into the forest to meet the gorillas. Spend a magical hour with them." },
      { day: 4, title: "Golden Monkeys", description: "Morning trek to see the rare and playful Golden Monkeys." },
      { day: 5, title: "Departure", description: "Drive back to Kigali for your onward flight." }
    ]
  }
];

let allPackages = [];

// Initialize based on current page
document.addEventListener('DOMContentLoaded', () => {
    const isCatalog = document.getElementById('packages-grid');
    const isDetail = document.getElementById('package-hero');

    if (isCatalog) {
        initPackageCatalog();
    }
    
    if (isDetail) {
        initPackageDetail();
    }
});

/**
 * CATALOG PAGE LOGIC
 */
async function initPackageCatalog() {
    initFilters();
    await fetchPackages();
}

async function fetchPackages(filters = {}) {
    showLoading(true);
    
    try {
        // Attempt to fetch from Firestore
        let packagesRef = collection(db, 'packages');
        let q = query(packagesRef, where('isActive', '==', true));
        
        // Note: Complex filtering in Firestore requires composite indexes.
        // For this demo, we'll fetch all active and filter client-side if needed,
        // or just use fallback data if Firestore fails.
        const snapshot = await getDocs(q);
        
        if (snapshot.empty) {
            console.log("No packages found in Firestore, using fallbacks.");
            allPackages = [...FALLBACK_PACKAGES];
        } else {
            allPackages = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        }
    } catch (error) {
        console.error("Error fetching packages, using fallback:", error);
        allPackages = [...FALLBACK_PACKAGES];
    }
    
    applyFiltersAndRender(filters);
}

function showLoading(show) {
    const loading = document.getElementById('packages-loading');
    const grid = document.getElementById('packages-grid');
    const noResults = document.getElementById('no-results');
    
    if (show) {
        loading.classList.remove('hidden');
        grid.classList.add('hidden');
        if(noResults) noResults.classList.add('hidden');
    } else {
        loading.classList.add('hidden');
    }
}

function initFilters() {
    const filters = ['destination', 'duration', 'price'].map(id => document.getElementById(`filter-${id}`));
    const sort = document.getElementById('sort-by');
    const search = document.getElementById('search-input');
    
    const triggerFilter = () => {
        applyFiltersAndRender({
            destination: filters[0].value,
            duration: filters[1].value,
            price: filters[2].value,
            sort: sort.value,
            search: search.value.toLowerCase()
        });
    };

    filters.forEach(f => f && f.addEventListener('change', triggerFilter));
    if (sort) sort.addEventListener('change', triggerFilter);
    if (search) search.addEventListener('input', triggerFilter);
    
    const clearBtn = document.getElementById('clear-all-filters');
    if (clearBtn) {
        clearBtn.addEventListener('click', () => {
            filters.forEach(f => f.value = '');
            if (sort) sort.value = 'rating-desc';
            if (search) search.value = '';
            triggerFilter();
        });
    }
}

function applyFiltersAndRender(filters) {
    let filtered = [...allPackages];
    
    // Apply filters safely
    if (filters) {
        if (filters.destination) {
            filtered = filtered.filter(p => p.destination === filters.destination);
        }
        
        if (filters.search) {
            filtered = filtered.filter(p => 
                p.title.toLowerCase().includes(filters.search) || 
                p.destination.toLowerCase().includes(filters.search) ||
                p.description.toLowerCase().includes(filters.search)
            );
        }
        
        if (filters.duration) {
            if (filters.duration === '1-4') filtered = filtered.filter(p => p.durationDays <= 4);
            if (filters.duration === '5-7') filtered = filtered.filter(p => p.durationDays >= 5 && p.durationDays <= 7);
            if (filters.duration === '8-10') filtered = filtered.filter(p => p.durationDays >= 8 && p.durationDays <= 10);
            if (filters.duration === '11+') filtered = filtered.filter(p => p.durationDays >= 11);
        }
        
        if (filters.price) {
            if (filters.price === '0-1500') filtered = filtered.filter(p => p.priceFrom <= 1500);
            if (filters.price === '1500-2500') filtered = filtered.filter(p => p.priceFrom > 1500 && p.priceFrom <= 2500);
            if (filters.price === '2500-4000') filtered = filtered.filter(p => p.priceFrom > 2500 && p.priceFrom <= 4000);
            if (filters.price === '4000+') filtered = filtered.filter(p => p.priceFrom > 4000);
        }
        
        if (filters.sort) {
            switch(filters.sort) {
                case 'rating-desc': filtered.sort((a,b) => b.rating - a.rating); break;
                case 'price-asc': filtered.sort((a,b) => a.priceFrom - b.priceFrom); break;
                case 'price-desc': filtered.sort((a,b) => b.priceFrom - a.priceFrom); break;
                case 'duration-asc': filtered.sort((a,b) => a.durationDays - b.durationDays); break;
                // newest not easily mapped without dates, fallback to rating
                case 'newest': filtered.sort((a,b) => b.rating - a.rating); break;
            }
        } else {
            // Default sort
            filtered.sort((a,b) => b.rating - a.rating);
        }
    }
    
    renderPackagesGrid(filtered);
}

function renderPackagesGrid(packages) {
    const grid = document.getElementById('packages-grid');
    const noResults = document.getElementById('no-results');
    const countSpan = document.getElementById('packages-count');
    
    showLoading(false);
    
    if (countSpan) countSpan.textContent = packages.length;
    
    if (packages.length === 0) {
        grid.classList.add('hidden');
        if (noResults) noResults.classList.remove('hidden');
        return;
    }
    
    if (noResults) noResults.classList.add('hidden');
    grid.classList.remove('hidden');
    
    grid.innerHTML = packages.map(pkg => renderPackageCard(pkg)).join('');
}

function renderPackageCard(pkg) {
    const formattedPrice = formatCurrency(pkg.priceFrom);
    const highlightsHtml = (pkg.highlights || []).slice(0, 2).map(h => `<li>✓ ${h}</li>`).join('');
    
    return `
        <div class="package-card">
            <div class="card-img-wrapper">
                <img src="${pkg.heroImage}" alt="${pkg.title}" class="card-img" loading="lazy">
                <div class="card-badges">
                    <span class="badge duration-badge">${pkg.durationDays} Days</span>
                    <span class="badge dest-badge">${pkg.destination}</span>
                </div>
            </div>
            <div class="card-content">
                <h3 class="card-title">${pkg.title}</h3>
                <div class="card-meta">
                    <div class="rating">
                        <span class="stars">★ ${pkg.rating}</span>
                        <span class="reviews">(${pkg.reviewCount} reviews)</span>
                    </div>
                </div>
                <p class="card-desc">${pkg.description.substring(0, 100)}...</p>
                <ul class="card-highlights">
                    ${highlightsHtml}
                </ul>
                <div class="card-footer">
                    <div class="price-wrapper">
                        <span class="price-label">From</span>
                        <span class="price-val">${formattedPrice}</span>
                    </div>
                    <a href="/package-detail.html?slug=${pkg.slug}" class="btn btn-primary">View Details</a>
                </div>
            </div>
        </div>
    `;
}


/**
 * DETAIL PAGE LOGIC
 */
async function initPackageDetail() {
    const urlParams = new URLSearchParams(window.location.search);
    const slug = urlParams.get('slug');
    
    if (!slug) {
        showDetailError();
        return;
    }
    
    const pkg = await fetchPackageDetail(slug);
    
    if (!pkg) {
        showDetailError();
        return;
    }
    
    renderPackageDetail(pkg);
    
    // Also fetch all for related
    if (allPackages.length === 0) {
        try {
            const snapshot = await getDocs(query(collection(db, 'packages'), limit(10)));
            if (!snapshot.empty) {
                allPackages = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            } else {
                allPackages = [...FALLBACK_PACKAGES];
            }
        } catch(e) {
            allPackages = [...FALLBACK_PACKAGES];
        }
    }
    
    renderRelatedPackages(pkg, allPackages);
    
    // Dispatch event so booking.js knows data is ready
    const event = new CustomEvent('packageLoaded', { detail: pkg });
    window.dispatchEvent(event);
}

async function fetchPackageDetail(slug) {
    try {
        const packagesRef = collection(db, 'packages');
        const q = query(packagesRef, where('slug', '==', slug), limit(1));
        const snapshot = await getDocs(q);
        
        if (!snapshot.empty) {
            return { id: snapshot.docs[0].id, ...snapshot.docs[0].data() };
        }
    } catch (error) {
        console.error("Firestore error, falling back to local data:", error);
    }
    
    return FALLBACK_PACKAGES.find(p => p.slug === slug);
}

function renderPackageDetail(pkg) {
    // Hide loading, show content
    document.getElementById('detail-loading').classList.add('hidden');
    document.getElementById('page-content').classList.remove('hidden');
    
    // Hero Section
    const heroSec = document.getElementById('package-hero');
    if (heroSec) heroSec.style.backgroundImage = `linear-gradient(rgba(0, 0, 0, 0.4), rgba(0, 0, 0, 0.6)), url('${pkg.heroImage}')`;
    
    setText('hero-package-name', pkg.title);
    setText('hero-title', pkg.title);
    setText('hero-reviews', `(${pkg.reviewCount} reviews)`);
    setText('hero-price', `From ${formatCurrency(pkg.priceFrom)}`);
    
    // Main Content
    setText('package-description', pkg.description);
    
    const highlightsContainer = document.getElementById('package-highlights');
    if (highlightsContainer && pkg.highlights) {
        highlightsContainer.innerHTML = pkg.highlights.map(h => `<li>${h}</li>`).join('');
    }
    
    const galleryContainer = document.getElementById('package-gallery');
    if (galleryContainer && pkg.images) {
        galleryContainer.innerHTML = pkg.images.map(img => `
            <div class="gallery-item">
                <img src="${img}" alt="${pkg.title} scene" loading="lazy">
            </div>
        `).join('');
    }
    
    renderItinerary(pkg.itinerary);
    
    // Reviews
    setText('avg-rating', pkg.rating.toFixed(1));
    setText('total-reviews', `${pkg.reviewCount} Reviews`);
    
    // Sidebar
    setText('card-price', formatCurrency(pkg.priceFrom));
    setText('card-duration', `${pkg.durationDays} Days`);
    setText('card-destinations', pkg.destination);
    
    document.title = `${pkg.title} | Wild Safari Tours`;
}

function renderItinerary(itinerary) {
    const container = document.getElementById('package-itinerary');
    if (!container || !itinerary) return;
    
    container.innerHTML = itinerary.map((day, idx) => `
        <div class="accordion-item ${idx === 0 ? 'active' : ''}">
            <div class="accordion-header">
                <h4>Day ${day.day}: ${day.title}</h4>
                <span class="icon">${idx === 0 ? '−' : '+'}</span>
            </div>
            <div class="accordion-body" style="display: ${idx === 0 ? 'block' : 'none'}">
                <p>${day.description}</p>
            </div>
        </div>
    `).join('');
    
    // Add toggle logic
    const headers = container.querySelectorAll('.accordion-header');
    headers.forEach(header => {
        header.addEventListener('click', () => {
            const item = header.parentElement;
            const body = header.nextElementSibling;
            const icon = header.querySelector('.icon');
            const isActive = item.classList.contains('active');
            
            // Close all
            container.querySelectorAll('.accordion-item').forEach(i => {
                i.classList.remove('active');
                i.querySelector('.accordion-body').style.display = 'none';
                i.querySelector('.icon').textContent = '+';
            });
            
            // Toggle current
            if (!isActive) {
                item.classList.add('active');
                body.style.display = 'block';
                icon.textContent = '−';
            }
        });
    });
}

function renderRelatedPackages(currentPkg, allPkgs) {
    const container = document.getElementById('related-grid');
    if (!container) return;
    
    const related = allPkgs
        .filter(p => p.id !== currentPkg.id)
        .sort(() => 0.5 - Math.random()) // Simple random for demo
        .slice(0, 3);
        
    container.innerHTML = related.map(pkg => renderPackageCard(pkg)).join('');
}

function showDetailError() {
    document.getElementById('detail-loading').classList.add('hidden');
    document.getElementById('detail-error').classList.remove('hidden');
}

function setText(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
}
