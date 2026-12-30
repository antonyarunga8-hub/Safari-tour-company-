import { callFunction, functionErrorMessage } from './firebase-config.js';
import { getAttribution } from './attribution.js';
import { countStep } from './visits.js';
import { setFieldError, showToast, validateFields } from './ui.js';

const form = document.getElementById('contact-form');
const button = form.querySelector('button[type="submit"]');
const fieldNames = ['name', 'email', 'phone', 'subject', 'message'];

const subject = new URLSearchParams(window.location.search).get('subject');
if ([...form.elements.subject.options].some((o) => o.value === subject)) form.elements.subject.value = subject;

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (button.disabled || !validateFields(fieldNames.map((n) => form.elements[n]))) return;
  button.disabled = true;
  button.textContent = 'Sending...';
  try {
    await callFunction('sendContactInquiry', { ...Object.fromEntries(new FormData(form)), attribution: getAttribution() });
    countStep('request_sent');
    showToast('Message received. Our team will reply by email.', 'success');
    form.reset();
  } catch (error) {
    // Keep what was typed so nothing has to be written twice.
    const field = form.elements[error.details?.field];
    if (fieldNames.includes(error.details?.field)) setFieldError(field, error.message);
    showToast(functionErrorMessage(error), 'error', 10000);
  } finally {
    button.disabled = false;
    button.textContent = 'Send Message';
  }
});
