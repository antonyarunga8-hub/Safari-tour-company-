import { db } from './firebase-config.js';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { showToast, formatCurrency } from './main.js';

let currentPackage = null;
let currentStep = 1;
const totalSteps = 4;

document.addEventListener('DOMContentLoaded', () => {
  window.addEventListener('packageLoaded', (e) => {
    currentPackage = e.detail;
    initBookingForm();
  });
});

const initBookingForm = () => {
  const startBtn = document.getElementById('start-booking-btn');
  const modal = document.getElementById('booking-modal');
  
  if (!startBtn || !modal) return;

  const closeBtn = modal.querySelector('.btn-close');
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
      if (stepNum === step) {
        indicator.classList.add('active');
        indicator.classList.remove('completed');
      } else if (stepNum < step) {
        indicator.classList.add('completed');
        indicator.classList.remove('active');
      } else {
        indicator.classList.remove('active', 'completed');
      }
    });

    // Update buttons
    if (prevBtn) prevBtn.style.display = step === 1 ? 'none' : 'inline-block';
    if (nextBtn) nextBtn.style.display = step === totalSteps ? 'none' : 'inline-block';
    if (submitBtn) submitBtn.style.display = step === totalSteps ? 'inline-block' : 'none';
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
      document.getElementById('end-date').value = end.toISOString().split('T')[0];
    }

    const summaryBox = document.getElementById('booking-summary-box');
    const totalPriceEl = document.getElementById('booking-total-price');
    
    if (summaryBox && currentPackage) {
      const total = currentPackage.price * guests;
      summaryBox.innerHTML = `
        <p><strong>Package:</strong> ${currentPackage.title}</p>
        <p><strong>Guests:</strong> ${guests}</p>
        <p><strong>Date:</strong> ${startDate || 'Not selected'}</p>
      `;
      if (totalPriceEl) totalPriceEl.textContent = formatCurrency(total);
    }
  };

  startBtn.addEventListener('click', () => {
    modal.classList.add('show');
    currentStep = 1;
    showStep(currentStep);
    updateSummary();
  });

  if (closeBtn) {
    closeBtn.addEventListener('click', () => {
      modal.classList.remove('show');
    });
  }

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

      const btnText = submitBtn.innerHTML;
      submitBtn.innerHTML = 'Processing...';
      submitBtn.disabled = true;

      try {
        const bookingData = {
          packageId: currentPackage.id,
          packageTitle: currentPackage.title,
          startDate: document.getElementById('start-date').value,
          guests: document.getElementById('guest-count').value,
          contactName: document.getElementById('contact-name').value,
          contactEmail: document.getElementById('contact-email').value,
          contactPhone: document.getElementById('contact-phone').value,
          specialRequests: document.getElementById('special-requests')?.value || '',
          totalPrice: currentPackage.price * document.getElementById('guest-count').value,
          status: 'pending',
          createdAt: serverTimestamp()
        };

        await addDoc(collection(db, 'bookings'), bookingData);
        
        // Success
        const modalBody = modal.querySelector('.modal-body') || modal;
        modalBody.innerHTML = `
          <div class="text-center p-5">
            <h2 class="text-success mb-3">Booking Request Sent!</h2>
            <p>Thank you, ${bookingData.contactName}. We have received your request and will contact you shortly.</p>
            <button class="btn btn-primary mt-4" onclick="document.getElementById('booking-modal').classList.remove('show')">Close</button>
          </div>
        `;
      } catch (error) {
        showToast(error.message, 'error');
        submitBtn.innerHTML = btnText;
        submitBtn.disabled = false;
      }
    });
  }
};
