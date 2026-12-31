import { auth, db, onAuthChange } from './firebase-config.js';
import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { sendEmailVerification } from 'firebase/auth';
import { escapeHtml, formatCurrency, formatDate, showToast } from './ui.js';
import { whatsappLink } from './site-config.js';
import { connectGoogle, loginUrl, resetPassword, signOutEverywhere } from './auth.js';

const STATUS = {
  pending: ['Awaiting confirmation', 'Our team is checking availability. This safari is not confirmed yet.'],
  confirmed: ['Confirmed', 'Your safari is confirmed.'],
  completed: ['Completed', 'We hope you enjoyed your safari.'],
  cancelled: ['Cancelled', 'This request was cancelled.'],
};
const trips = document.getElementById('trips');

const card = (b) => {
  const status = STATUS[b.status] ? b.status : 'pending';
  const price = b.totalPrice ? formatCurrency(b.totalPrice) : 'Quote to follow';
  const reference = b.reference || b.id;
  return `
    <article class="card trip-card">
      <div class="review-item-head">
        <h2 class="trip-title">${escapeHtml(b.packageTitle || 'Safari')}</h2>
        <span class="badge status-${status}">${STATUS[status][0]}</span>
      </div>
      <p>${STATUS[status][1]}</p>
      <dl class="trip-facts">
        <div><dt>Reference</dt><dd>${escapeHtml(reference)}</dd></div>
        <div><dt>Dates</dt><dd>${b.startDate ? `${formatDate(b.startDate)} to ${formatDate(b.endDate)}` : escapeHtml(b.travelDates || 'To be agreed')}</dd></div>
        <div><dt>Travellers</dt><dd>${escapeHtml(b.guests)}</dd></div>
        <div><dt>${b.type === 'quote' ? 'Quoted total' : 'Estimated total'}</dt><dd>${price}</dd></div>
      </dl>
      <div class="button-row">
        <a class="btn btn-primary" href="/trip.html#${encodeURIComponent(b.id)}" aria-label="Open ${escapeHtml(b.packageTitle || 'safari')}, ${escapeHtml(reference)}">${b.quote?.status === 'sent' && status === 'pending' ? 'See your quote' : 'Open trip'}</a>
        <a class="btn btn-outline" target="_blank" rel="noopener" href="${whatsappLink(`Hello, I have a question about my safari. My reference is ${reference}.`)}">Ask about this trip</a>
        ${status === 'completed' ? '<a class="btn btn-outline" href="/reviews.html">Write a review</a>' : ''}
      </div>
    </article>`;
};

const load = async (user) => {
  trips.innerHTML = '<div class="card skeleton trip-skeleton"></div>';
  try {
    const snap = await getDocs(query(collection(db, 'bookings'), where('userId', '==', user.uid), orderBy('createdAt', 'desc'), limit(50)));
    trips.innerHTML = snap.empty
      ? '<div class="card trip-card"><h2 class="trip-title">No trips yet</h2><p>Requests you send while logged in appear here.</p><div class="button-row"><a class="btn btn-primary" href="/packages.html">Browse safaris</a></div></div>'
      : snap.docs.map((d) => card({ id: d.id, ...d.data() })).join('');
  } catch (error) {
    console.error('Trips failed to load', error);
    trips.innerHTML = '<div class="card trip-card" role="alert"><p>We could not load your trips. Please try again.</p><div class="button-row"><button type="button" class="btn btn-primary" id="retry">Try again</button></div></div>';
    document.getElementById('retry').addEventListener('click', () => load(user));
  }
};

const showLogin = (user) => {
  const has = (id) => user.providerData.some((p) => p.providerId === id);
  document.getElementById('login-methods').textContent = `You can log in with ${[has('password') && 'your email and password', has('google.com') && 'Google'].filter(Boolean).join(' or ') || 'your email'}.`;
  document.getElementById('connect-google').classList.toggle('hidden', has('google.com'));
  document.getElementById('set-password').textContent = has('password') ? 'Change password' : 'Add a password';
};
document.getElementById('connect-google').addEventListener('click', async () => { if (await connectGoogle()) showLogin(auth.currentUser); });
// Firebase sends a link, so nobody can change the password from an unlocked phone.
document.getElementById('set-password').addEventListener('click', () => resetPassword(auth.currentUser.email));
document.getElementById('logout-everywhere').addEventListener('click', async (e) => {
  e.currentTarget.disabled = true;
  if (!(await signOutEverywhere())) document.getElementById('logout-everywhere').disabled = false;
});

onAuthChange((user) => {
  if (!user) {
    window.location.replace(loginUrl());
    return;
  }
  document.getElementById('account-email').textContent = user.email;
  document.getElementById('verify-banner').classList.toggle('hidden', user.emailVerified);
  showLogin(user);
  load(user);
});

document.getElementById('verify-send').addEventListener('click', async (e) => {
  e.currentTarget.disabled = true;
  try {
    await sendEmailVerification(auth.currentUser);
    showToast('We sent you a new verification email.', 'success');
  } catch {
    showToast('We could not send the email. Please try again later.', 'error');
  }
});
