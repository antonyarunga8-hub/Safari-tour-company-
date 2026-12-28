import { signInWithEmail, signInWithGoogle, signUpWithEmail, resetPassword } from './auth.js';
import { setFieldError, validateFields } from './ui.js';

const byId = (id) => document.getElementById(id);

const busy = async (button, label, task) => {
  const text = button.textContent;
  button.disabled = true;
  button.textContent = label;
  if (!(await task())) {
    button.disabled = false;
    button.textContent = text;
  }
};

const login = byId('standalone-login-form');
login?.addEventListener('submit', (e) => {
  e.preventDefault();
  const email = byId('page-login-email');
  const password = byId('page-login-password');
  if (!validateFields([email, password])) return;
  busy(byId('page-login-btn'), 'Logging in...', () => signInWithEmail(email.value.trim(), password.value));
});

byId('page-forgot-password')?.addEventListener('click', () => {
  const email = byId('page-login-email');
  if (validateFields([email])) resetPassword(email.value.trim());
});

byId('toggle-pwd-visibility')?.addEventListener('click', (e) => {
  const password = byId('page-login-password');
  const show = password.type === 'password';
  password.type = show ? 'text' : 'password';
  e.currentTarget.setAttribute('aria-pressed', String(show));
});

const signup = byId('standalone-signup-form');
signup?.addEventListener('submit', (e) => {
  e.preventDefault();
  const [name, email, password, confirm, terms] = ['name', 'email', 'password', 'confirm'].map((f) => byId(`page-signup-${f}`)).concat(byId('page-terms'));
  if (!validateFields([name, email, password, confirm, terms])) return;
  if (password.value !== confirm.value) {
    setFieldError(confirm, 'The passwords do not match.');
    confirm.focus();
    return;
  }
  busy(byId('page-signup-btn'), 'Creating account...', () => signUpWithEmail(email.value.trim(), password.value, name.value.trim()));
});

['page-google-login-btn', 'page-google-signup-btn'].forEach((id) => byId(id)?.addEventListener('click', signInWithGoogle));

// Moving between log in and sign up keeps the page to return to.
document.querySelectorAll('[data-keep-next]').forEach((link) => { link.href += window.location.search; });
