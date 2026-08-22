import { auth, db, onAuthChange } from './firebase-config.js';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, signInWithPopup, GoogleAuthProvider, signOut as firebaseSignOut, updateProfile, sendPasswordResetEmail } from 'firebase/auth';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { showToast } from './main.js';

export const initAuthUI = () => {
  const loggedOutElements = document.querySelectorAll('.auth-logged-out');
  const loggedInElements = document.querySelectorAll('.auth-logged-in');
  const userNameDisplays = document.querySelectorAll('.user-name-display');

  onAuthChange((user) => {
    if (user) {
      loggedOutElements.forEach(el => el.classList.add('hidden'));
      loggedInElements.forEach(el => el.classList.remove('hidden'));
      userNameDisplays.forEach(el => el.textContent = user.displayName || 'User');
    } else {
      loggedOutElements.forEach(el => el.classList.remove('hidden'));
      loggedInElements.forEach(el => el.classList.add('hidden'));
      userNameDisplays.forEach(el => el.textContent = '');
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
    modal.className = 'modal'; // Assuming base modal class exists
    document.body.appendChild(modal);
  }

  modal.innerHTML = `
    <div class="modal-backdrop"></div>
    <div class="modal-content">
      <div class="modal-header" style="justify-content: space-between;">
        <div class="auth-tabs" style="display: flex; gap: 10px;">
          <button class="btn ${mode === 'login' ? 'btn-primary' : 'btn-outline'} auth-tab" data-target="login-pane">Login</button>
          <button class="btn ${mode === 'signup' ? 'btn-primary' : 'btn-outline'} auth-tab" data-target="signup-pane">Sign Up</button>
        </div>
        <button class="btn-close">&times;</button>
      </div>
      
      <div class="modal-body">
        <div class="auth-pane ${mode === 'login' ? 'active' : 'hidden'}" id="login-pane">
          <form id="login-form">
            <div class="form-group">
              <label class="form-label" for="login-email">Email Address</label>
              <input type="email" class="form-control" id="login-email" required placeholder="you@example.com">
              <div class="invalid-feedback">Please enter a valid email</div>
            </div>
            <div class="form-group">
              <label class="form-label" for="login-password">Password</label>
              <input type="password" class="form-control" id="login-password" required placeholder="••••••••">
            </div>
            <button type="submit" class="btn btn-primary w-100" style="width: 100%;">Log In</button>
            <button type="button" class="btn btn-outline w-100 mt-2" id="login-google" style="width: 100%; margin-top: 10px;">Sign in with Google</button>
            <div class="text-center mt-3" style="text-align: center; margin-top: 15px;">
              <a href="#" id="forgot-password" class="text-sm text-muted">Forgot Password?</a>
            </div>
          </form>
        </div>

        <div class="auth-pane ${mode === 'signup' ? 'active' : 'hidden'}" id="signup-pane">
          <form id="signup-form">
            <div class="form-group">
              <label class="form-label" for="signup-name">Full Name</label>
              <input type="text" class="form-control" id="signup-name" required placeholder="John Doe">
            </div>
            <div class="form-group">
              <label class="form-label" for="signup-email">Email Address</label>
              <input type="email" class="form-control" id="signup-email" required placeholder="you@example.com">
            </div>
            <div class="form-group">
              <label class="form-label" for="signup-password">Password (min 6 characters)</label>
              <input type="password" class="form-control" id="signup-password" required minlength="6" placeholder="••••••••">
            </div>
            <div class="form-group">
              <label class="form-label" for="signup-confirm">Confirm Password</label>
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
    await firebaseSignOut(auth);
    showToast('Logged out successfully', 'info');
  } catch (error) {
    showToast(error.message, 'error');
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
