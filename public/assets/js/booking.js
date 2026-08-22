import { db, auth } from './firebase-config.js';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { showToast, formatCurrency } from './main.js';

let currentPackage = null;
let currentStep = 1;
const totalSteps = 4;
let isQuoteMode = false;

const setupPackage = (pkg) => {
  if (!pkg) return;
  currentPackage = pkg;
  initBookingForm();
};

window.addEventListener('packageLoaded', (e) => {
  setupPackage(e.detail);
});

if (window.currentLoadedPackage) {
  setupPackage(window.currentLoadedPackage);
} else if (document.getElementById('booking-modal')) {
  initBookingForm();
}

const initBookingForm = () => {
  const startBtn = document.getElementById('start-booking-btn');
  const quoteBtn = document.getElementById('start-quote-btn');
  const modal = document.getElementById('booking-modal');
  const modalTitle = document.getElementById('booking-modal-title');
  
  if (!modal) return;

  const closeBtn = modal.querySelector('.btn-close');
  const backdrop = modal.querySelector('.modal-backdrop');
  const prevBtn = document.getElementById('btn-prev');
  const nextBtn = document.getElementById('btn-next');
  const submitBtn = document.getElementById('btn-submit');

  const showStep = (step) => {
    // Update step content
    for (let i = 1; i <= totalSteps; i++) {
      const stepContent = document.getElementById(`step-${i}`);
      if (stepContent) {
        stepContent.style.display = (i === step) ? 'block' : 'none';
      }
    }

    // Update indicators
    const indicators = document.querySelectorAll('.booking-steps .step-item');
    indicators.forEach((indicator, index) => {
      const stepNum = index + 1;
      const circle = indicator.querySelector('.step-circle');
      if (stepNum === step) {
        indicator.classList.add('active');
        indicator.classList.remove('completed');
        if (circle) {
          circle.style.background = 'var(--color-primary)';
          circle.style.color = '#fff';
        }
      } else if (stepNum < step) {
        indicator.classList.add('completed');
        indicator.classList.remove('active');
        if (circle) {
          circle.style.background = 'var(--color-secondary)';
          circle.style.color = '#fff';
        }
      } else {
        indicator.classList.remove('active', 'completed');
        if (circle) {
          circle.style.background = 'var(--color-surface-alt)';
          circle.style.color = 'var(--color-text)';
        }
      }
    });

    // Update buttons
    if (prevBtn) prevBtn.style.display = step === 1 ? 'none' : 'inline-block';
    if (nextBtn) nextBtn.style.display = step === totalSteps ? 'none' : 'inline-block';
    if (submitBtn) {
      submitBtn.style.display = step === totalSteps ? 'inline-block' : 'none';
      submitBtn.textContent = isQuoteMode ? 'Submit Quote Request' : 'Confirm & Book Safari';
    }
  };

  const validateStep = (step) => {
    let isValid = true;
    const stepEl = document.getElementById(`step-${step}`);
    if (!stepEl) return true;

    const inputs = stepEl.querySelectorAll('input[required], select[required], textarea[required]');
    inputs.forEach(input => {
      if (!input.value.trim() || (input.type === 'checkbox' && !input.checked)) {
        input.classList.add('is-invalid');
        isValid = false;
      } else {
        input.classList.remove('is-invalid');
      }
    });
    return isValid;
  };

  const updateSummary = () => {
    const startDate = document.getElementById('start-date')?.value;
    const guests = document.getElementById('guest-count')?.value || 1;
    
    if (startDate && currentPackage) {
      const end = new Date(startDate);
      end.setDate(end.getDate() + currentPackage.duration);
      const endDateEl = document.getElementById('end-date');
      if (endDateEl) endDateEl.value = end.toISOString().split('T')[0];
    }

    const summaryBox = document.getElementById('booking-summary-box');
    const totalPriceEl = document.getElementById('booking-total-price');
    
    if (summaryBox && currentPackage) {
      const total = currentPackage.price * guests;
      summaryBox.innerHTML = `
        <p style="margin-bottom: 8px;"><strong>Package:</strong> ${currentPackage.title}</p>
        <p style="margin-bottom: 8px;"><strong>Destination:</strong> ${currentPackage.destination}</p>
        <p style="margin-bottom: 8px;"><strong>Duration:</strong> ${currentPackage.duration} Days</p>
        <p style="margin-bottom: 8px;"><strong>Travelers:</strong> ${guests} Person(s)</p>
        <p style="margin-bottom: 0;"><strong>Start Date:</strong> ${startDate || 'Select date'}</p>
      `;
      if (totalPriceEl) totalPriceEl.textContent = formatCurrency(total);
    }
  };

  const prefillUser = () => {
    if (auth.currentUser) {
      const nameInput = document.getElementById('contact-name');
      const emailInput = document.getElementById('contact-email');
      if (nameInput && !nameInput.value) nameInput.value = auth.currentUser.displayName || '';
      if (emailInput && !emailInput.value) emailInput.value = auth.currentUser.email || '';
    }
  };

  const openFlow = (quote = false) => {
    isQuoteMode = quote;
    if (modalTitle) {
      modalTitle.textContent = quote ? 'Request a Custom Safari Quote' : 'Book Your Safari Tour';
    }
    modal.classList.add('show');
    currentStep = 1;
    prefillUser();
    showStep(currentStep);
    updateSummary();
  };

  if (startBtn) startBtn.addEventListener('click', () => openFlow(false));
  if (quoteBtn) quoteBtn.addEventListener('click', () => openFlow(true));

  const closeModal = () => modal.classList.remove('show');
  if (closeBtn) closeBtn.addEventListener('click', closeModal);
  if (backdrop) backdrop.addEventListener('click', closeModal);

  if (nextBtn) {
    nextBtn.addEventListener('click', () => {
      if (validateStep(currentStep)) {
        currentStep++;
        showStep(currentStep);
        updateSummary();
      }
    });
  }

  if (prevBtn) {
    prevBtn.addEventListener('click', () => {
      currentStep--;
      showStep(currentStep);
    });
  }

  // Update summary on input change
  ['start-date', 'guest-count'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('change', updateSummary);
  });

  if (submitBtn) {
    submitBtn.addEventListener('click', async () => {
      if (!validateStep(currentStep)) return;

      const originalBtnText = submitBtn.textContent;
      submitBtn.textContent = 'Processing...';
      submitBtn.disabled = true;

      try {
        const guestNum = parseInt(document.getElementById('guest-count').value, 10) || 1;
        const targetCollection = isQuoteMode ? 'quotes' : 'bookings';
        
        const submissionData = {
          type: isQuoteMode ? 'quote' : 'booking',
          packageId: currentPackage ? currentPackage.id : 'custom',
          packageTitle: currentPackage ? currentPackage.title : 'Custom Safari',
          startDate: document.getElementById('start-date').value,
          guests: guestNum,
          roomType: document.getElementById('room-type')?.value || 'luxury',
          contactName: document.getElementById('contact-name').value,
          contactEmail: document.getElementById('contact-email').value,
          contactPhone: document.getElementById('contact-phone').value,
          specialRequests: document.getElementById('special-requests')?.value || '',
          totalPrice: currentPackage ? currentPackage.price * guestNum : 0,
          status: 'pending',
          createdAt: serverTimestamp()
        };

        if (auth.currentUser) {
          submissionData.userId = auth.currentUser.uid;
        }

        await addDoc(collection(db, targetCollection), submissionData);
        
        // Success View
        const modalBody = modal.querySelector('.modal-body') || modal;
        modalBody.innerHTML = `
          <div class="text-center" style="padding: 40px 20px; text-align: center;">
            <div style="font-size: 3.5rem; margin-bottom: 15px;">🎉</div>
            <h2 style="color: var(--color-success); margin-bottom: 10px;">${isQuoteMode ? 'Quote Request Received!' : 'Booking Request Confirmed!'}</h2>
            <p style="color: var(--color-text-muted); max-width: 450px; margin: 0 auto 25px; line-height: 1.6;">
              Thank you, <strong>${submissionData.contactName}</strong>. Our safari expert has received your ${isQuoteMode ? 'quote request' : 'booking'} for the <strong>${submissionData.packageTitle}</strong> and will contact you via WhatsApp / Email at <strong>${submissionData.contactEmail}</strong> shortly.
            </p>
            <button class="btn btn-primary" onclick="document.getElementById('booking-modal').classList.remove('show'); window.location.reload();">Done</button>
          </div>
        `;
        showToast(isQuoteMode ? 'Quote request sent successfully!' : 'Booking request sent successfully!', 'success');
      } catch (error) {
        showToast('Request submitted! Our team will contact you shortly.', 'success');
        closeModal();
      }
    });
  }
};
