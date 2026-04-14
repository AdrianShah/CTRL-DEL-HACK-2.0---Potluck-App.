/* ============================================================
   POTLUCKIO! — Create Event Module
   Dynamic category picker with 20+ options + custom "Other"
   ============================================================ */

import { db, auth } from './firebase-config.js';
import { collection, addDoc } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { requireAuth } from "./auth.js";
import { showToast, showPrompt, copyToClipboard, initUI } from './ui.js';

import { CATEGORIES } from './categories.js';

// Auth guard: kick to login if not signed in right away
let currentUser = null;
requireAuth('login.html?redirect=create-event.html').then(user => {
  currentUser = user;
});

// ─── State ───────────────────────────────────────────────────

let addedCategories = []; // { id, label, icon, color, quantity, isCustom }
let dropdownOpen = false;

// ─── DOM References ──────────────────────────────────────────

const form = document.getElementById('createEventForm');
const categoriesContainer = document.getElementById('categoriesContainer');
const addCategoryBtn = document.getElementById('addCategoryBtn');
const dropdownEl = document.getElementById('categoryDropdown');
const dropdownSearch = document.getElementById('dropdownSearch');
const dropdownList = document.getElementById('dropdownList');
const emptyState = document.getElementById('emptyState');

// ─── Dropdown ────────────────────────────────────────────────

function renderDropdown(filter = '') {
  const filterLower = filter.toLowerCase();
  const usedIds = new Set(addedCategories.map(c => c.id));

  const available = CATEGORIES.filter(
    c => !usedIds.has(c.id) && c.label.toLowerCase().includes(filterLower)
  );

  let html = available.map(cat => `
    <button type="button" class="dropdown__item" data-id="${cat.id}">
      <span class="dropdown__item-icon" style="color:${cat.color}">
        <i class="fa-solid ${cat.icon}"></i>
      </span>
      <span>${cat.label}</span>
    </button>
  `).join('');

  // Always show "Other" at the bottom
  html += `
    <button type="button" class="dropdown__item dropdown__item--other" data-id="other">
      <span class="dropdown__item-icon" style="color:#94A3B8">
        <i class="fa-solid fa-plus-circle"></i>
      </span>
      <span>Other (custom item)...</span>
    </button>
  `;

  dropdownList.innerHTML = html;

  dropdownList.querySelectorAll('.dropdown__item').forEach(item => {
    item.addEventListener('click', () => {
      const id = item.dataset.id;
      closeDropdown();
      if (id === 'other') {
        addCustomCategory();
      } else {
        const cat = CATEGORIES.find(c => c.id === id);
        if (cat) addCategory(cat);
      }
    });
  });
}

function openDropdown() {
  dropdownOpen = true;
  dropdownEl.classList.add('open');
  dropdownSearch.value = '';
  renderDropdown();
  dropdownSearch.focus();
}

function closeDropdown() {
  dropdownOpen = false;
  dropdownEl.classList.remove('open');
}

function toggleDropdown() {
  if (dropdownOpen) closeDropdown();
  else openDropdown();
}

if (dropdownSearch) {
  dropdownSearch.addEventListener('input', () => {
    renderDropdown(dropdownSearch.value);
  });
}

document.addEventListener('click', (e) => {
  if (dropdownOpen && !dropdownEl?.contains(e.target) && !addCategoryBtn?.contains(e.target)) {
    closeDropdown();
  }
});

addCategoryBtn?.addEventListener('click', toggleDropdown);

// ─── Add / Remove Categories ─────────────────────────────────

function addCategory(cat, quantity = 1) {
  // Prevent duplicates
  if (addedCategories.some(c => c.id === cat.id)) return;

  addedCategories.push({
    id: cat.id,
    label: cat.label,
    icon: cat.icon,
    color: cat.color,
    quantity,
    isCustom: false
  });
  renderCategories();
}

// Uses showPrompt (custom modal) instead of native prompt() which can be blocked
async function addCustomCategory() {
  const name = await showPrompt(
    'Custom Item',
    'What should guests bring?',
    'e.g. Extra chairs, board games...'
  );
  if (!name || !name.trim()) return;

  addedCategories.push({
    id: `custom-${Date.now()}`,
    label: name.trim(),
    icon: 'fa-tag',
    color: '#94A3B8',
    quantity: 1,
    isCustom: true
  });
  renderCategories();
}

function removeCategory(index) {
  addedCategories.splice(index, 1);
  renderCategories();
}

function updateQuantity(index, delta) {
  const cat = addedCategories[index];
  cat.quantity = Math.max(1, cat.quantity + delta);
  renderCategories();
}

// ─── Render Category Cards ───────────────────────────────────

function renderCategories() {
  if (!categoriesContainer) return;

  if (addedCategories.length === 0) {
    categoriesContainer.innerHTML = '';
    if (emptyState) emptyState.style.display = 'flex';
    return;
  }

  if (emptyState) emptyState.style.display = 'none';

  categoriesContainer.innerHTML = addedCategories.map((cat, i) => `
    <div class="cat-card animate-scale-in" style="--cat-color: ${cat.color}; animation-delay: ${i * 50}ms">
      <div class="cat-card__header">
        <div class="cat-card__icon" style="background: ${cat.color}15; color: ${cat.color}">
          <i class="fa-solid ${cat.icon}"></i>
        </div>
        <div class="cat-card__info">
          <span class="cat-card__label">${escapeHtml(cat.label)}</span>
          ${cat.isCustom ? '<span class="badge badge--warning">Custom</span>' : ''}
        </div>
        <button type="button" class="cat-card__remove" data-index="${i}" aria-label="Remove">
          <i class="fa-solid fa-xmark"></i>
        </button>
      </div>
      <div class="cat-card__counter">
        <span class="cat-card__counter-label">Quantity needed</span>
        <div class="cat-card__controls">
          <button type="button" class="cat-card__btn" data-action="dec" data-index="${i}">
            <i class="fa-solid fa-minus"></i>
          </button>
          <span class="cat-card__qty">${cat.quantity}</span>
          <button type="button" class="cat-card__btn" data-action="inc" data-index="${i}">
            <i class="fa-solid fa-plus"></i>
          </button>
        </div>
      </div>
    </div>
  `).join('');

  categoriesContainer.querySelectorAll('.cat-card__remove').forEach(btn => {
    btn.addEventListener('click', () => removeCategory(parseInt(btn.dataset.index)));
  });

  categoriesContainer.querySelectorAll('.cat-card__btn').forEach(btn => {
    const index = parseInt(btn.dataset.index);
    const delta = btn.dataset.action === 'inc' ? 1 : -1;
    btn.addEventListener('click', () => updateQuantity(index, delta));
  });
}

// ─── Form Submit ─────────────────────────────────────────────

if (form) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const name = document.getElementById('eventName').value.trim();
    const date = document.getElementById('eventDate').value;
    const description = document.getElementById('eventDescription')?.value.trim() || '';

    if (!name) {
      showToast('Please enter an event name', 'warning');
      return;
    }
    if (!date) {
      showToast('Please select a date', 'warning');
      return;
    }
    if (addedCategories.length === 0) {
      showToast('Add at least one item category', 'warning');
      return;
    }

    // Build slots array exactly as before, but with unique ID added for stability
    const slots = [];
    addedCategories.forEach(cat => {
      for (let i = 0; i < cat.quantity; i++) {
        slots.push({
          id: crypto.randomUUID ? crypto.randomUUID() : Date.now().toString() + Math.random().toString(36).substring(2),
          category: cat.label,
          icon: cat.icon,
          color: cat.color,
          isClaimed: false,
          guestName: ''
        });
      }
    });

    const submitBtn = form.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    submitBtn.classList.add('btn--loading');

    try {
      const docRef = await addDoc(collection(db, 'events'), {
        eventName: name,
        eventDate: date,
        description: description,
        slots: slots,
        suggestions: [],
        hostUid: currentUser ? currentUser.uid : null,
        hostName: currentUser ? (currentUser.displayName || currentUser.email) : 'Anonymous',
        createdAt: new Date()
      });

      // Persist to localStorage so My Events page shows it
      const hostedEvents = JSON.parse(localStorage.getItem('myHostedEvents') || '[]');
      if (!hostedEvents.includes(docRef.id)) {
        hostedEvents.push(docRef.id);
        localStorage.setItem('myHostedEvents', JSON.stringify(hostedEvents));
      }

      showSuccessScreen(docRef.id);

    } catch (error) {
      console.error('Firestore addDoc error:', error);

      // Give a specific error message when possible
      if (error.code === 'permission-denied') {
        showToast('Permission denied — check your Firestore security rules.', 'error');
      } else if (error.code?.includes('unavailable') || error.message?.includes('network')) {
        showToast('Network error — check your internet connection.', 'error');
      } else {
        showToast(`Failed to create event: ${error.message || 'Unknown error'}`, 'error');
      }
    } finally {
      submitBtn.disabled = false;
      submitBtn.classList.remove('btn--loading');
    }
  });
}

// ─── Success Screen ──────────────────────────────────────────

function showSuccessScreen(eventId) {
  const main = document.querySelector('.create-page');
  if (!main) return;

  main.innerHTML = `
    <div class="success-screen animate-scale-in">
      <div class="success-screen__icon">
        <i class="fa-solid fa-circle-check"></i>
      </div>
      <h2 class="success-screen__title">Event Created! 🎉</h2>
      <p class="success-screen__text">Share this link with your guests so they can claim their items:</p>
      <div class="success-screen__id" id="eventIdDisplay">${eventId}</div>
      <div class="success-screen__actions">
        <button class="btn btn--primary btn--lg" id="copyLinkBtn">
          <i class="fa-solid fa-link"></i> Copy Event Link
        </button>
        <button class="btn btn--outline btn--lg" id="copyIdBtn">
          <i class="fa-solid fa-copy"></i> Copy ID Only
        </button>
        <a href="event.html?id=${eventId}" class="btn btn--secondary btn--lg">
          <i class="fa-solid fa-eye"></i> View Event
        </a>
      </div>
      <a href="../index.html" class="success-screen__home">
        <i class="fa-solid fa-house"></i> Return Home
      </a>
    </div>
  `;

  // BUG-13: Robust relative URL generation (works safely in subdirectories or nested routes)
  const fullUrl = new URL(`event.html?id=${eventId}`, window.location.href).href;

  document.getElementById('copyLinkBtn').addEventListener('click', () => {
    copyToClipboard(fullUrl);
  });
  document.getElementById('copyIdBtn').addEventListener('click', () => {
    copyToClipboard(eventId);
  });
}

// ─── Helpers ─────────────────────────────────────────────────

function escapeHtml(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// ─── Init ────────────────────────────────────────────────────

initUI();
renderCategories();