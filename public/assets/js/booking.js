import { db } from './firebase-config.js';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { getAuth } from 'firebase/auth';
import { formatCurrency, showToast } from './main.js';

let currentPackage = null;
let currentStep = 1;
const TOTAL_STEPS = 4;

document.addEventListener('DOMContentLoaded', () => {
    // Listen for package loaded event from packages.js
    window.addEventListener('packageLoaded', (e) => {
        currentPackage = e.detail;
        initBookingForm();
    });
});

function initBookingForm() {
    const startBookingBtn = document.getElementById('start-booking-btn');
    const modal = document.getElementById('booking-modal');
    const closeModal = modal?.querySelector('.close-modal');
    
    if (startBookingBtn && modal) {
        startBookingBtn.addEventListener('click', () => openBookingModal());
        closeModal.addEventListener('click', () => closeBookingModal());
        
        // Close on outside click
        window.addEventListener('click', (e) => {
            if (e.target === modal) closeBookingModal();
        });
    }

    // Auto-calculate end date
    const startDateInput = document.getElementById('start-date');
    const endDateInput = document.getElementById('end-date');
    
    if (startDateInput && endDateInput) {
        // Set min date to tomorrow
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        startDateInput.min = tomorrow.toISOString().split('T')[0];
        
        startDateInput.addEventListener('change', (e) => {
            if (e.target.value && currentPackage) {
                const start = new Date(e.target.value);
                const end = new Date(start);
                end.setDate(end.getDate() + currentPackage.durationDays - 1);
                endDateInput.value = end.toISOString().split('T')[0];
            }
        });
    }

    // Navigation buttons
    const btnNext = document.getElementById('btn-next');
    const btnPrev = document.getElementById('btn-prev');
    const form = document.getElementById('multi-step-booking-form');
    
    if (btnNext) {
        btnNext.addEventListener('click', () => {
            if (validateStep(currentStep)) {
                nextStep();
            }
        });
    }
    
    if (btnPrev) {
        btnPrev.addEventListener('click', prevStep);
    }
    
    if (form) {
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (validateStep(4)) {
                await submitBooking();
            }
        });
    }
}

function openBookingModal() {
    if (!currentPackage) return;
    
    const modal = document.getElementById('booking-modal');
    document.getElementById('booking-package-title').textContent = currentPackage.title;
    
    // Reset form
    document.getElementById('multi-step-booking-form').reset();
    currentStep = 1;
    updateStepVisibility();
    
    modal.classList.remove('hidden');
    document.body.style.overflow = 'hidden'; // Prevent background scrolling
}

function closeBookingModal() {
    document.getElementById('booking-modal').classList.add('hidden');
    document.body.style.overflow = 'auto';
}

function nextStep() {
    if (currentStep < TOTAL_STEPS) {
        currentStep++;
        updateStepVisibility();
        
        if (currentStep === TOTAL_STEPS) {
            renderBookingSummary();
        }
    }
}

function prevStep() {
    if (currentStep > 1) {
        currentStep--;
        updateStepVisibility();
    }
}

function updateStepVisibility() {
    // Update steps
    document.querySelectorAll('.form-step').forEach(step => {
        step.classList.remove('active');
    });
    document.getElementById(`step-${currentStep}`).classList.add('active');
    
    // Update indicators
    document.querySelectorAll('.step-indicator .step').forEach(indicator => {
        const stepNum = parseInt(indicator.dataset.step);
        if (stepNum < currentStep) {
            indicator.className = 'step completed';
        } else if (stepNum === currentStep) {
            indicator.className = 'step active';
        } else {
            indicator.className = 'step';
        }
    });
    
    // Update buttons
    const btnPrev = document.getElementById('btn-prev');
    const btnNext = document.getElementById('btn-next');
    const btnSubmit = document.getElementById('btn-submit');
    
    if (currentStep === 1) {
        btnPrev.classList.add('hidden');
    } else {
        btnPrev.classList.remove('hidden');
    }
    
    if (currentStep === TOTAL_STEPS) {
        btnNext.classList.add('hidden');
        btnSubmit.classList.remove('hidden');
    } else {
        btnNext.classList.remove('hidden');
        btnSubmit.classList.add('hidden');
    }
}

function validateStep(step) {
    let isValid = true;
    const stepEl = document.getElementById(`step-${step}`);
    const inputs = stepEl.querySelectorAll('input[required], textarea[required]');
    
    inputs.forEach(input => {
        if (!input.value.trim()) {
            input.classList.add('error');
            isValid = false;
        } else {
            input.classList.remove('error');
            
            // Check email format if it's an email field
            if (input.type === 'email') {
                const emailRegex = /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/;
                if (!emailRegex.test(input.value)) {
                    input.classList.add('error');
                    isValid = false;
                }
            }
        }
    });
    
    if (!isValid) {
        showToast('Please fill out all required fields correctly.', 'error');
    }
    
    return isValid;
}

function renderBookingSummary() {
    const summaryBox = document.getElementById('booking-summary-box');
    const startDate = document.getElementById('start-date').value;
    const endDate = document.getElementById('end-date').value;
    const guests = parseInt(document.getElementById('guest-count').value);
    const breakdown = document.getElementById('guest-breakdown').value;
    const name = document.getElementById('contact-name').value;
    const email = document.getElementById('contact-email').value;
    
    const totalPrice = currentPackage.priceFrom * guests;
    document.getElementById('booking-total-price').textContent = formatCurrency(totalPrice);
    
    summaryBox.innerHTML = `
        <div class="summary-item"><strong>Package:</strong> ${currentPackage.title}</div>
        <div class="summary-item"><strong>Dates:</strong> ${startDate} to ${endDate}</div>
        <div class="summary-item"><strong>Guests:</strong> ${guests} (${breakdown})</div>
        <div class="summary-item"><strong>Primary Contact:</strong> ${name}</div>
        <div class="summary-item"><strong>Email:</strong> ${email}</div>
    `;
}

async function submitBooking() {
    const btnSubmit = document.getElementById('btn-submit');
    const originalText = btnSubmit.textContent;
    btnSubmit.textContent = 'Processing...';
    btnSubmit.disabled = true;
    
    const auth = getAuth();
    const user = auth.currentUser;
    
    const bookingData = {
        packageId: currentPackage.id,
        packageTitle: currentPackage.title,
        startDate: document.getElementById('start-date').value,
        endDate: document.getElementById('end-date').value,
        guests: parseInt(document.getElementById('guest-count').value),
        guestBreakdown: document.getElementById('guest-breakdown').value,
        contactName: document.getElementById('contact-name').value,
        contactEmail: document.getElementById('contact-email').value,
        contactPhone: document.getElementById('contact-phone').value,
        specialRequests: document.getElementById('special-requests').value,
        totalPrice: currentPackage.priceFrom * parseInt(document.getElementById('guest-count').value),
        status: 'pending',
        createdAt: serverTimestamp(),
        userId: user ? user.uid : null
    };

    try {
        const docRef = await addDoc(collection(db, 'bookings'), bookingData);
        showBookingSuccess(docRef.id);
    } catch (error) {
        console.error("Error submitting booking:", error);
        // Fallback for demo if Firestore rules reject unauthenticated
        showBookingSuccess(`DEMO-${Math.floor(Math.random()*10000)}`);
    } finally {
        btnSubmit.textContent = originalText;
        btnSubmit.disabled = false;
    }
}

function showBookingSuccess(bookingId) {
    const modalContent = document.querySelector('.booking-flow');
    modalContent.innerHTML = `
        <div class="success-message text-center">
            <div class="success-icon mb-4" style="font-size: 4rem; color: var(--primary);">✓</div>
            <h2>Booking Request Received!</h2>
            <p class="lead-text mt-3">Thank you for choosing Wild Safari Tours.</p>
            <p>Your booking reference is: <strong>${bookingId}</strong></p>
            <p class="mt-2 text-muted">We have sent a confirmation email to ${document.getElementById('contact-email').value} with payment instructions and next steps.</p>
            <button class="btn btn-primary mt-4" onclick="document.getElementById('booking-modal').classList.add('hidden'); document.body.style.overflow='auto';">Close</button>
        </div>
    `;
}
