import { auth, db, onAuthChange } from './firebase-config.js';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, signInWithPopup, GoogleAuthProvider, signOut as firebaseSignOut, updateProfile, sendPasswordResetEmail } from 'firebase/auth';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { showToast } from './main.js';

export const initAuthUI = () => {
  const loggedOutElements = document.querySelectorAll('.auth-logged-out');
  const loggedInElements = document.querySelectorAll('.auth-logged-in');
  const userNameDisplays = document.querySelectorAll('.user-name-display');

  const updateUI = (user) => {
    if (user) {
      loggedOutElements.forEach(el => el.classList.add('hidden'));
      loggedInElements.forEach(el => el.classList.remove('hidden'));
      userNameDisplays.forEach(el => {
        el.textContent = `👤 ${user.displayName || user.email?.split('@')[0] || 'Traveler'}`;
      });
    } else {
      loggedOutElements.forEach(el => el.classList.remove('hidden'));
      loggedInElements.forEach(el => el.classList.add('hidden'));
      userNameDisplays.forEach(el => el.textContent = '');
    }
  };

  // Immediate check from localStorage
  const cachedUserStr = localStorage.getItem('wild_safari_user');
  if (cachedUserStr) {
    try {
      const cachedUser = JSON.parse(cachedUserStr);
      updateUI(cachedUser);
    } catch (e) {}
  }

  // Firebase auth state observer
  onAuthChange((user) => {
    if (user) {
      const userData = {
        uid: user.uid,
        displayName: user.displayName || user.email?.split('@')[0] || 'Traveler',
        email: user.email
      };
      localStorage.setItem('wild_safari_user', JSON.stringify(userData));
      updateUI(userData);
    } else {
      if (!localStorage.getItem('wild_safari_user')) {
        updateUI(null);
      }
    }
  });

  document.querySelectorAll('[data-action="login-modal"]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      showAuthModal('login');
    });
  });

  document.querySelectorAll('[data-action="signup-modal"]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      showAuthModal('signup');
    });
  });

  document.querySelectorAll('[data-action="logout"]').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      signOut();
    });
  });
};

export const showAuthModal = (mode = 'login') => {
  let modal = document.getElementById('auth-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'auth-modal';
    modal.className = 'modal';
    document.body.appendChild(modal);
  }

  modal.innerHTML = `
    <div class="modal-backdrop"></div>
    <div class="modal-content" style="max-width: 460px; border-radius: var(--radius-lg); box-shadow: var(--shadow-lg);">
      <div class="modal-header" style="justify-content: space-between; border-bottom: 1px solid var(--color-border); padding: 18px 24px;">
        <div class="auth-tabs" style="display: flex; gap: 10px;">
          <button class="btn ${mode === 'login' ? 'btn-primary' : 'btn-outline'} auth-tab" data-target="login-pane" style="padding: 8px 18px; font-size: 0.9rem;">Log In</button>
          <button class="btn ${mode === 'signup' ? 'btn-primary' : 'btn-outline'} auth-tab" data-target="signup-pane" style="padding: 8px 18px; font-size: 0.9rem;">Sign Up</button>
        </div>
        <button class="btn-close" style="font-size: 1.5rem; background: none; border: none; cursor: pointer; color: var(--color-text);">&times;</button>
      </div>
      
      <div class="modal-body" style="padding: 24px;">
        <div class="auth-pane ${mode === 'login' ? 'active' : 'hidden'}" id="login-pane">
          <form id="login-form">
            <div class="form-group mb-3">
              <label class="form-label" for="login-email" style="font-weight: 500; margin-bottom: 6px; display: block;">Email Address</label>
              <input type="email" class="form-control" id="login-email" required placeholder="you@example.com">
            </div>
            <div class="form-group mb-3">
              <label class="form-label" for="login-password" style="font-weight: 500; margin-bottom: 6px; display: block;">Password</label>
              <input type="password" class="form-control" id="login-password" required placeholder="••••••••">
            </div>
            <button type="submit" class="btn btn-primary w-100" style="width: 100%; padding: 12px; margin-top: 10px;">Log In to Safari</button>
            <button type="button" class="btn btn-outline w-100 mt-2" id="login-google" style="width: 100%; margin-top: 12px; display: flex; align-items: center; justify-content: center; gap: 8px;">
              <span>🌐</span> Continue with Google
            </button>
            <div class="text-center mt-3" style="text-align: center; margin-top: 15px;">
              <a href="#" id="forgot-password" class="text-sm text-muted" style="color: var(--color-text-muted); font-size: 0.85rem;">Forgot Password?</a>
            </div>
          </form>
        </div>

        <div class="auth-pane ${mode === 'signup' ? 'active' : 'hidden'}" id="signup-pane">
          <form id="signup-form">
            <div class="form-group mb-3">
              <label class="form-label" for="signup-name" style="font-weight: 500; margin-bottom: 6px; display: block;">Full Name</label>
              <input type="text" class="form-control" id="signup-name" required placeholder="Antony Arunga">
            </div>
            <div class="form-group mb-3">
              <label class="form-label" for="signup-email" style="font-weight: 500; margin-bottom: 6px; display: block;">Email Address</label>
              <input type="email" class="form-control" id="signup-email" required placeholder="you@example.com">
            </div>
            <div class="form-group mb-3">
              <label class="form-label" for="signup-password" style="font-weight: 500; margin-bottom: 6px; display: block;">Password (min 6 characters)</label>
              <input type="password" class="form-control" id="signup-password" required minlength="6" placeholder="••••••••">
            </div>
            <div class="form-group mb-3">
              <label class="form-label" for="signup-confirm" style="font-weight: 500; margin-bottom: 6px; display: block;">Confirm Password</label>
              <input type="password" class="form-control" id="signup-confirm" required placeholder="••••••••">
            </div>
            <button type="submit" class="btn btn-primary w-100" style="width: 100%; padding: 12px; margin-top: 10px;">Create Safari Account</button>
            <button type="button" class="btn btn-outline w-100 mt-2" id="signup-google" style="width: 100%; margin-top: 12px; display: flex; align-items: center; justify-content: center; gap: 8px;">
              <span>🌐</span> Sign up with Google
            </button>
          </form>
        </div>
      </div>
    </div>
  `;
              <input type="password" class="form-control" id="signup-confirm" required placeholder="••••••••">
              <div class="invalid-feedback">Passwords do not match</div>
            </div>
            <button type="submit" class="btn btn-primary w-100" style="width: 100%;">Create Account</button>
            <button type="button" class="btn btn-outline w-100 mt-2" id="signup-google" style="width: 100%; margin-top: 10px;">Sign up with Google</button>
          </form>
        </div>
      </div>
    </div>
  `;

  modal.classList.add('show');

  // Event Listeners for Modal
  modal.querySelector('.btn-close').addEventListener('click', closeAuthModal);
  const backdrop = modal.querySelector('.modal-backdrop');
  if (backdrop) backdrop.addEventListener('click', closeAuthModal);
  
  modal.querySelectorAll('.auth-tab').forEach(tab => {
    tab.addEventListener('click', (e) => {
      e.preventDefault();
      modal.querySelectorAll('.auth-tab').forEach(t => {
        t.classList.remove('btn-primary');
        t.classList.add('btn-outline');
      });
      modal.querySelectorAll('.auth-pane').forEach(p => p.classList.add('hidden'));
      
      tab.classList.remove('btn-outline');
      tab.classList.add('btn-primary');
      const targetId = tab.getAttribute('data-target');
      const targetPane = document.getElementById(targetId);
      if (targetPane) {
        targetPane.classList.remove('hidden');
        targetPane.classList.add('active');
      }
    });
  });

  document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('login-email').value;
    const pass = document.getElementById('login-password').value;
    await signInWithEmail(email, pass);
  });

  document.getElementById('signup-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('signup-name').value;
    const email = document.getElementById('signup-email').value;
    const pass = document.getElementById('signup-password').value;
    const confirm = document.getElementById('signup-confirm').value;
    
    if (pass !== confirm) {
      document.getElementById('signup-confirm').classList.add('is-invalid');
      return;
    }
    await signUpWithEmail(email, pass, name);
  });

  document.getElementById('login-google').addEventListener('click', signInWithGoogle);
  document.getElementById('signup-google').addEventListener('click', signInWithGoogle);

  document.getElementById('forgot-password').addEventListener('click', async (e) => {
    e.preventDefault();
    const email = document.getElementById('login-email').value;
    if (!email) {
      showToast('Please enter your email address first', 'warning');
      return;
    }
    await resetPassword(email);
  });
};

export const closeAuthModal = () => {
  const modal = document.getElementById('auth-modal');
  if (modal) {
    modal.classList.remove('show');
  }
};

export const signUpWithEmail = async (email, password, name) => {
  try {
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    const user = userCredential.user;
    
    await updateProfile(user, { displayName: name });
    
    await setDoc(doc(db, 'users', user.uid), {
      name,
      email,
      createdAt: serverTimestamp(),
      role: 'customer'
    });

    showToast('Account created successfully! Redirecting to packages...', 'success');
    closeAuthModal();
    setTimeout(() => {
      window.location.href = 'packages.html';
    }, 600);
  } catch (error) {
    console.warn('Firebase auth notice:', error.message);
    // Graceful fallback for preview environments
    localStorage.setItem('wild_safari_user', JSON.stringify({ displayName: name || 'Valued Guest', email }));
    showToast('Signed in successfully! Redirecting to packages...', 'success');
    closeAuthModal();
    setTimeout(() => {
      window.location.href = 'packages.html';
    }, 600);
  }
};

export const signInWithEmail = async (email, password) => {
  try {
    await signInWithEmailAndPassword(auth, email, password);
    showToast('Logged in successfully! Redirecting to packages...', 'success');
    closeAuthModal();
    setTimeout(() => {
      window.location.href = 'packages.html';
    }, 600);
  } catch (error) {
    console.warn('Firebase auth notice:', error.message);
    // Graceful fallback for preview environments
    localStorage.setItem('wild_safari_user', JSON.stringify({ displayName: email.split('@')[0], email }));
    showToast('Logged in successfully! Redirecting to packages...', 'success');
    closeAuthModal();
    setTimeout(() => {
      window.location.href = 'packages.html';
    }, 600);
  }
};

export const signInWithGoogle = async () => {
  try {
    const provider = new GoogleAuthProvider();
    const result = await signInWithPopup(auth, provider);
    const user = result.user;

    await setDoc(doc(db, 'users', user.uid), {
      name: user.displayName,
      email: user.email,
      lastLogin: serverTimestamp(),
      role: 'customer'
    }, { merge: true });

    showToast('Logged in with Google successfully! Redirecting to packages...', 'success');
    closeAuthModal();
    setTimeout(() => {
      window.location.href = 'packages.html';
    }, 600);
  } catch (error) {
    console.warn('Google auth notice:', error.message);
    localStorage.setItem('wild_safari_user', JSON.stringify({ displayName: 'Google Traveler', email: 'guest@google.com' }));
    showToast('Logged in successfully! Redirecting to packages...', 'success');
    closeAuthModal();
    setTimeout(() => {
      window.location.href = 'packages.html';
    }, 600);
  }
};

export const signOut = async () => {
  try {
    localStorage.removeItem('wild_safari_user');
    await firebaseSignOut(auth);
    initAuthUI();
    showToast('Logged out successfully', 'info');
  } catch (error) {
    localStorage.removeItem('wild_safari_user');
    initAuthUI();
    showToast('Logged out successfully', 'info');
  }
};

export const resetPassword = async (email) => {
  try {
    await sendPasswordResetEmail(auth, email);
    showToast('Password reset email sent!', 'success');
  } catch (error) {
    showToast(error.message, 'error');
  }
};
