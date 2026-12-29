import { callFunction, functionErrorMessage } from './firebase-config.js';
import { setFieldError, showToast, validateFields } from './ui.js';

const form = document.getElementById('partner-form');
const button = form.querySelector('button[type="submit"]');
const names = ['name', 'type', 'contactName', 'email', 'phone', 'country', 'location', 'companyWebsite', 'licenceNumber', 'services', 'consent'];

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (button.disabled || !validateFields(names.map((n) => form.elements[n]))) return;
  button.disabled = true;
  button.textContent = 'Sending...';
  try {
    await callFunction('submitSupplierApplication', { ...Object.fromEntries(new FormData(form)), consent: form.elements.consent.checked });
    form.classList.add('hidden');
    const done = document.getElementById('partner-done');
    done.classList.remove('hidden');
    done.focus();
  } catch (error) {
    if (names.includes(error.details?.field)) setFieldError(form.elements[error.details.field], error.message);
    showToast(functionErrorMessage(error), 'error', 10000);
  } finally {
    button.disabled = false;
    button.textContent = 'Send Application';
  }
});
