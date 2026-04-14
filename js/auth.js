/* ============================================================
   POTLUCKIO! — Authentication Module (Firebase Auth)
   ============================================================ */

import { auth } from './firebase-config.js';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updateProfile
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { showToast, showConfirm } from './ui.js';

// ─── Auth State ──────────────────────────────────────────────

let currentUser; // undefined initially
const authListeners = [];

export function getCurrentUser() {
  return currentUser || null;
}

onAuthStateChanged(auth, (user) => {
  currentUser = user || null;
  updateNavAuth(user);
  authListeners.forEach(cb => cb(user));
});

// ─── Sign Up ─────────────────────────────────────────────────

export async function signUp(email, password, displayName) {
  try {
    const credential = await createUserWithEmailAndPassword(auth, email, password);
    if (displayName) {
      await updateProfile(credential.user, { displayName });
    }
    showToast(`Welcome, ${displayName || 'Chef'}! Account created. 🎉`, 'success');
    return credential.user;
  } catch (error) {
    showToast(getAuthErrorMessage(error.code), 'error');
    throw error;
  }
}

// ─── Login ───────────────────────────────────────────────────

export async function login(email, password) {
  try {
    const credential = await signInWithEmailAndPassword(auth, email, password);
    const name = credential.user.displayName || 'Chef';
    showToast(`Welcome back, ${name}! 👋`, 'success');
    return credential.user;
  } catch (error) {
    showToast(getAuthErrorMessage(error.code), 'error');
    throw error;
  }
}

// ─── Logout ──────────────────────────────────────────────────

// skipConfirm: true when already confirmed (e.g. settings page handles its own confirm)
export async function logout(skipConfirm = false) {
  if (!skipConfirm) {
    const confirmed = await showConfirm(
      'Log out?',
      'Are you sure you want to sign out of your account?'
    );
    if (!confirmed) return;
  }
  try {
    await signOut(auth);
    localStorage.removeItem('myHostedEvents');
    showToast('Signed out successfully', 'info');
  } catch {
    showToast('Failed to sign out', 'error');
  }
}

// ─── Nav Auth UI ─────────────────────────────────────────────

function updateNavAuth(user) {
  const authContainer = document.querySelector('.nav__auth');
  if (!authContainer) return;

  if (user) {
    const initials = getInitials(user.displayName || user.email);
    const name = user.displayName || user.email.split('@')[0];
    const settingsPath = getPagePath('settings.html');

    authContainer.innerHTML = `
      <span class="nav__user-name">${escapeHtml(name)}</span>
      <div class="nav__avatar-wrapper" id="navAvatarWrapper">
        <div class="nav__avatar" title="${escapeHtml(user.email)}" id="navAvatarBtn">${initials}</div>
        <div class="nav__user-dropdown" id="navUserDropdown">
          <div class="nav__dropdown-header">
            <div class="nav__dropdown-avatar">${initials}</div>
            <div>
              <div class="nav__dropdown-name">${escapeHtml(name)}</div>
              <div class="nav__dropdown-email">${escapeHtml(user.email)}</div>
            </div>
          </div>
          <div class="nav__dropdown-divider"></div>
          <a href="${settingsPath}" class="nav__dropdown-item">
            <i class="fa-solid fa-gear"></i> Settings
          </a>
          <button class="nav__dropdown-item nav__dropdown-item--danger" id="navLogoutBtn">
            <i class="fa-solid fa-arrow-right-from-bracket"></i> Log out
          </button>
        </div>
      </div>
    `;

    const avatarBtn = document.getElementById('navAvatarBtn');
    const dropdown = document.getElementById('navUserDropdown');
    const logoutBtn = document.getElementById('navLogoutBtn');

    avatarBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      const isOpen = dropdown.classList.toggle('open');
      avatarBtn.classList.toggle('active', isOpen);
    });

    logoutBtn?.addEventListener('click', () => {
      dropdown.classList.remove('open');
      logout();
    });

  } else {
    const loginPath = getPagePath('login.html');
    const signupPath = getPagePath('signup.html');
    authContainer.innerHTML = `
      <a href="${loginPath}" class="btn btn--outline btn--sm">Log in</a>
      <a href="${signupPath}" class="btn btn--primary btn--sm">Sign up</a>
    `;
  }
}

// ─── Auth Guard ──────────────────────────────────────────────

export function requireAuth(redirectUrl) {
  return new Promise((resolve) => {
    const unsub = onAuthStateChanged(auth, (user) => {
      unsub(); // BUG-05: prevent listener leak wrapper
      if (!user) {
        window.location.href = redirectUrl || getPagePath('login.html');
      } else {
        resolve(user);
      }
    });
  });
}

// ─── Global Event Listeners ──────────────────────────────────

// Close dropdown when clicking outside (BUG-06: bound globally once)
document.addEventListener('click', (e) => {
  const wrapper = document.getElementById('navAvatarWrapper');
  const dropdown = document.getElementById('navUserDropdown');
  const avatarBtn = document.getElementById('navAvatarBtn');

  if (wrapper && !wrapper.contains(e.target)) {
    dropdown?.classList.remove('open');
    avatarBtn?.classList.remove('active');
  }
});

// ─── Helpers ─────────────────────────────────────────────────

function getInitials(name) {
  if (!name) return '?';
  return name.split(' ').filter(Boolean).map(w => w[0]).join('').toUpperCase().slice(0, 2);
}

/**
 * Resolves accurate layout paths robustly for subdirectories.
 */
function getPagePath(page) {
  const isPagesPath = window.location.pathname.match(/\/pages\/[^\/]*$/);
  return isPagesPath ? page : `pages/${page}`;
}

function escapeHtml(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function getAuthErrorMessage(code) {
  const messages = {
    'auth/email-already-in-use': 'This email is already registered. Try logging in.',
    'auth/invalid-email': 'Please enter a valid email address.',
    'auth/weak-password': 'Password must be at least 6 characters.',
    'auth/user-not-found': 'No account found with this email.',
    'auth/wrong-password': 'Incorrect password. Please try again.',
    'auth/too-many-requests': 'Too many attempts. Please wait a moment.',
    'auth/invalid-credential': 'Invalid email or password.',
  };
  return messages[code] || 'Authentication error. Please try again.';
}