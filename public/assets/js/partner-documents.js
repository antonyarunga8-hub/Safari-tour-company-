/** Where a supplier answers a request for information and sends documents. */
import { callFunction, functionErrorMessage } from './firebase-config.js';
import { escapeHtml, setFieldError, showToast, validateFields } from './ui.js';

const KINDS = { registration: 'Business registration', licence: 'Operating licence', insurance: 'Insurance certificate', tax: 'Tax document', agreement: 'Agreement', rates: 'Rate sheet', photo: 'Photo', other: 'Other' };
const STATUS = { received: 'Received, not checked yet', accepted: 'Accepted', refused: 'Not accepted' };
const MAX_FILES = 5;
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_TOTAL_BYTES = 20 * 1024 * 1024;
const [supplierId, key] = window.location.hash.slice(1).split('.');
const byId = (id) => document.getElementById(id);
const form = byId('documents-form');
const files = byId('document-files');
const kinds = byId('document-kinds');

const load = async () => {
  try {
    if (!supplierId || !key) throw Object.assign(new Error('Open this page with the private link we sent you.'), { code: 'functions/not-found' });
    const request = await callFunction('getSupplierRequest', { supplierId, key });
    byId('request-status').textContent = request.open ? `Hello ${request.name}. We need something from you:` : `Hello ${request.name}. We are not waiting for anything from you right now.`;
    byId('request-message').textContent = request.message;
    form.classList.toggle('hidden', !request.open);
    byId('sent-documents').innerHTML = request.documents.map((d) => `<li><strong>${KINDS[d.kind]}</strong>: ${escapeHtml(d.fileName)}<br>${STATUS[d.status]}${d.note ? `. ${escapeHtml(d.note)}` : ''}</li>`).join('');
    byId('sent-card').classList.toggle('hidden', !request.documents.length);
  } catch (error) {
    form.classList.add('hidden');
    byId('request-status').textContent = error.code === 'functions/not-found' ? error.message : 'This page could not be loaded. Please check your connection and try again.';
  }
};

files.addEventListener('change', () => {
  const list = [...files.files];
  const wrong = list.find((f) => !['application/pdf', 'image/jpeg', 'image/png'].includes(f.type) || f.size > MAX_BYTES);
  files.setCustomValidity(list.length > MAX_FILES ? `Choose up to ${MAX_FILES} files at a time.` : wrong ? `${wrong.name} is not a PDF, JPEG or PNG file under 5 MB.` : list.reduce((sum, f) => sum + f.size, 0) > MAX_TOTAL_BYTES ? 'These files are larger than 20 MB together. Send some of them now and the rest by email.' : '');
  setFieldError(files, files.validationMessage);
  kinds.innerHTML = list.slice(0, MAX_FILES).map((f, i) => `
    <div class="form-group"><label class="form-label" for="kind-${i}">What is ${escapeHtml(f.name)}?</label>
      <select id="kind-${i}" class="form-control" required><option value="">Choose...</option>${Object.entries(KINDS).map(([id, text]) => `<option value="${id}">${text}</option>`).join('')}</select></div>`).join('');
});

const asBase64 = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result.split(',')[1]);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(file);
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const message = byId('document-message');
  if (!validateFields([message, files, ...kinds.querySelectorAll('select')])) return;
  if (!files.files.length && !message.value.trim()) {
    setFieldError(message, 'Add a document or write a message.');
    message.focus();
    return;
  }
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  button.textContent = 'Sending...';
  try {
    const documents = await Promise.all([...files.files].map(async (f, i) => ({ kind: byId(`kind-${i}`).value, name: f.name, contentType: f.type, data: await asBase64(f) })));
    await callFunction('answerSupplierRequest', { supplierId, key, message: message.value, files: documents }, 180000);
    form.reset();
    kinds.innerHTML = '';
    showToast('Thank you. We received your answer and will check it.', 'success');
    await load();
  } catch (error) {
    showToast(functionErrorMessage(error), 'error', 10000);
  } finally {
    button.disabled = false;
    button.textContent = 'Send';
  }
});
load();
