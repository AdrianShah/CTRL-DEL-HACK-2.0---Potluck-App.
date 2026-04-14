/* ============================================================
   POTLUCKIO! — Event View Module
   Real-time slot display, claiming/unclaiming, suggestions, host controls
   ============================================================ */

import { db, auth } from './firebase-config.js';
import { doc, getDoc, onSnapshot, updateDoc, deleteDoc, arrayUnion, runTransaction } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { showToast, showPrompt, showConfirm, copyToClipboard, initUI } from './ui.js';

// ─── State ───────────────────────────────────────────────────

const urlParams = new URLSearchParams(window.location.search);
const eventId = urlParams.get('id');
let isHost = false;
let currentUserUid = null;
let currentData = null;

// ─── DOM ─────────────────────────────────────────────────────

const eventTitle = document.getElementById('eventTitle');
const eventDate = document.getElementById('eventDate');
const eventDesc = document.getElementById('eventDesc');
const slotsContainer = document.getElementById('slotsContainer');
const suggestionsContainer = document.getElementById('suggestionsContainer');
const suggestionInput = document.getElementById('suggestionInput');
const sendSuggestionBtn = document.getElementById('sendSuggestionBtn');
const shareBtn = document.getElementById('shareBtn');
const addSlotBtn = document.getElementById('addSlotBtn');
const deleteEventBtn = document.getElementById('deleteEventBtn');
const loadingEl = document.getElementById('loadingState');
const errorEl = document.getElementById('errorState');
const hostControls = document.getElementById('hostControls');
const sidebarToggleBtn = document.getElementById('sidebarToggleBtn');
const eventSidebar = document.querySelector('.event-sidebar');

// ─── Auth ────────────────────────────────────────────────────

onAuthStateChanged(auth, (user) => {
  currentUserUid = user ? user.uid : null;
  // BUG-15: Now safely check host status once auth has resolved, then render
  if (currentData) {
    checkHostStatus();
    renderPage(currentData);
  } else if (eventId && !currentData) {
    // Only start listener after we know auth state
    listenToEvent();
  }
});

// ─── Init ────────────────────────────────────────────────────

initUI();

if (!eventId) {
  showError('No event ID provided. Check the link and try again.');
}

// ─── Mobile Sidebar Toggle ───────────────────────────────────

if (sidebarToggleBtn && eventSidebar) {
  sidebarToggleBtn.addEventListener('click', () => {
    const isOpen = eventSidebar.classList.toggle('sidebar--open');
    sidebarToggleBtn.innerHTML = isOpen
      ? '<i class="fa-solid fa-xmark"></i> Close'
      : '<i class="fa-solid fa-lightbulb"></i> Ideas';
  });
}

// ─── Real-Time Listener ──────────────────────────────────────

function listenToEvent() {
  const eventRef = doc(db, 'events', eventId);

  onSnapshot(eventRef, (docSnap) => {
    if (loadingEl) loadingEl.style.display = 'none';

    if (!docSnap.exists()) {
      showError('Event not found. It may have been deleted.');
      return;
    }

    currentData = docSnap.data();

    // If auth state is still pending, hold off rendering until onAuthStateChanged fires
    if (currentUserUid !== undefined) {
      checkHostStatus();
      renderPage(currentData);
    }
  }, (error) => {
    console.error(error);
    showError('Failed to load event. Please check your connection.');
  });
}

function checkHostStatus() {
  const savedIds = JSON.parse(localStorage.getItem('myHostedEvents') || '[]');
  isHost = savedIds.includes(eventId) || (currentUserUid && currentData.hostUid === currentUserUid);
}

function renderPage(data) {
  if (eventTitle) eventTitle.textContent = data.eventName || 'Untitled Event';
  if (eventDate) eventDate.textContent = formatDate(data.eventDate);
  if (eventDesc) {
    eventDesc.textContent = data.description || '';
    eventDesc.style.display = data.description ? 'block' : 'none';
  }

  document.title = `${data.eventName || 'Event'} — Potluckio!`;
  if (hostControls) hostControls.style.display = isHost ? 'flex' : 'none';

  updateProgress(data.slots || []);
  renderSlots(data.slots || []);
  renderSuggestions(data.suggestions || []);
}

// ─── Progress Bar ────────────────────────────────────────────

function updateProgress(slots) {
  const progressEl = document.getElementById('eventProgress');
  const progressFill = document.getElementById('progressFill');
  const progressLabel = document.getElementById('progressLabel');

  if (!progressEl || !slots.length) {
    if (progressEl) progressEl.style.display = 'none';
    return;
  }

  const total = slots.length;
  const claimed = slots.filter(s => s.isClaimed).length;
  const pct = Math.round((claimed / total) * 100);

  progressEl.style.display = 'flex';
  if (progressFill) progressFill.style.width = `${pct}%`;
  if (progressLabel) progressLabel.textContent = `${claimed} of ${total} claimed`;
}

// ─── Render Slots ────────────────────────────────────────────

function renderSlots(slots) {
  if (!slotsContainer) return;

  if (slots.length === 0) {
    slotsContainer.innerHTML = `
      <div class="empty-slots">
        <i class="fa-solid fa-utensils"></i>
        <p>No items yet. The host will add categories soon!</p>
      </div>
    `;
    return;
  }

  // Group by category
  const grouped = {};
  slots.forEach((slot, index) => {
    const key = slot.category || 'Uncategorized';
    if (!grouped[key]) grouped[key] = [];
    grouped[key].push({ ...slot, index });
  });

  let html = '';
  for (const [category, items] of Object.entries(grouped)) {
    const claimed = items.filter(s => s.isClaimed).length;
    const total = items.length;
    const firstSlot = items[0];
    const iconClass = firstSlot.icon || 'fa-circle';
    const color = firstSlot.color || 'var(--color-primary)';
    const allClaimed = claimed === total;

    html += `
      <div class="slot-group">
        <div class="slot-group__header">
          <span class="slot-group__icon" style="color:${color}">
            <i class="fa-solid ${iconClass}"></i>
          </span>
          <span class="slot-group__name">${escapeHtml(category)}</span>
          <span class="badge ${allClaimed ? 'badge--success' : 'badge--warning'}">${claimed}/${total} claimed</span>
        </div>
        <div class="slot-group__items">
    `;

    items.forEach(slot => {
      // BUG-01, BUG-04 prep: fallback to array index if old data doesn't have an ID, but prefer stable ID
      const slotId = slot.id || slot.index;

      html += `
        <div class="slot-item ${slot.isClaimed ? 'slot-item--claimed' : ''}">
          <div class="slot-item__info">
            <span class="slot-item__status-dot ${slot.isClaimed ? 'dot--claimed' : 'dot--available'}"></span>
            <span class="slot-item__text">
              ${slot.isClaimed
          ? `<strong>${escapeHtml(slot.guestName)}</strong> is bringing this`
          : 'Available — waiting for a volunteer!'
        }
            </span>
          </div>
          <div class="slot-item__actions">
            ${!slot.isClaimed
          ? `<button class="btn btn--primary btn--sm claim-btn" data-id="${slotId}">
                   <i class="fa-solid fa-hand"></i> Claim
                 </button>`
          : `<button class="btn btn--ghost btn--sm unclaim-btn" data-id="${slotId}" title="Unclaim this slot">
                   <i class="fa-solid fa-rotate-left"></i> Unclaim
                 </button>`
        }
            ${isHost
          ? `<button class="btn btn--icon btn--ghost remove-slot-btn" data-id="${slotId}" title="Remove slot">
                   <i class="fa-solid fa-xmark"></i>
                 </button>`
          : ''
        }
          </div>
        </div>
      `;
    });

    html += `</div></div>`;
  }

  slotsContainer.innerHTML = html;

  // Attach claim handlers
  slotsContainer.querySelectorAll('.claim-btn').forEach(btn => {
    btn.addEventListener('click', (e) => claimSlot(btn.dataset.id, e.target.closest('.claim-btn')));
  });

  // Attach unclaim handlers
  slotsContainer.querySelectorAll('.unclaim-btn').forEach(btn => {
    btn.addEventListener('click', () => unclaimSlot(btn.dataset.id));
  });

  // Attach remove handlers (host only)
  slotsContainer.querySelectorAll('.remove-slot-btn').forEach(btn => {
    btn.addEventListener('click', () => removeSlot(btn.dataset.id));
  });
}

// ─── Claim Slot ──────────────────────────────────────────────

async function claimSlot(slotId, btnEl) {
  // If logged in, use the authenticated name — no prompt needed
  const currentUser = auth.currentUser;
  let guestName;

  if (currentUser) {
    guestName = currentUser.displayName || currentUser.email.split('@')[0];
  } else {
    // Guest flow: ask for a name
    const entered = await showPrompt(
      'Claim this slot',
      "Enter your name so everyone knows who's bringing this.",
      'Your name'
    );
    if (!entered || !entered.trim()) return;
    guestName = entered.trim();
  }

  // BUG-28: Disable claim button during fetch
  if (btnEl) btnEl.classList.add('btn--loading');
  if (btnEl) btnEl.disabled = true;

  try {
    const eventRef = doc(db, 'events', eventId);

    // BUG-32: Use runTransaction to prevent write race conditions when updating an inner array element
    await runTransaction(db, async (transaction) => {
      const docSnap = await transaction.get(eventRef);
      if (!docSnap.exists()) throw new Error("NO_DOC");

      const slots = docSnap.data().slots || [];
      const targetIdx = slots.findIndex((s, i) => s.id === slotId || String(i) === slotId);

      if (targetIdx === -1) throw new Error("SLOT_NOT_FOUND");
      if (slots[targetIdx].isClaimed) throw new Error("SLOT_CLAIMED");

      slots[targetIdx].isClaimed = true;
      slots[targetIdx].guestName = guestName;
      slots[targetIdx].claimedAt = new Date().toISOString();

      transaction.update(eventRef, { slots });
    });

    showToast(`You claimed a spot! Thanks, ${guestName}! 🎉`, 'success');
  } catch (error) {
    console.error(error);
    if (error.message === "SLOT_NOT_FOUND") showToast('This item no longer exists.', 'error');
    else if (error.message === "SLOT_CLAIMED") showToast('This slot was just claimed by someone else!', 'warning');
    else showToast('Failed to claim slot. Try again.', 'error');
  } finally {
    if (btnEl) btnEl.classList.remove('btn--loading');
    if (btnEl) btnEl.disabled = false;
  }
}

// ─── Unclaim Slot ────────────────────────────────────────────

async function unclaimSlot(slotId) {
  const confirmed = await showConfirm(
    'Unclaim this slot?',
    'This will free it up for someone else to take.'
  );
  if (!confirmed) return;

  try {
    const eventRef = doc(db, 'events', eventId);

    // BUG-32: Transaction wrapper for safe unclaim
    await runTransaction(db, async (transaction) => {
      const docSnap = await transaction.get(eventRef);
      if (!docSnap.exists()) throw new Error("NO_DOC");

      const slots = docSnap.data().slots || [];
      const targetIdx = slots.findIndex((s, i) => s.id === slotId || String(i) === slotId);

      if (targetIdx === -1) throw new Error("NOT_FOUND"); // Graceful exit

      slots[targetIdx].isClaimed = false;
      slots[targetIdx].guestName = '';
      delete slots[targetIdx].claimedAt;

      transaction.update(eventRef, { slots });
    });

    showToast('Slot unclaimed successfully.', 'info');
  } catch (error) {
    if (error.message !== "NOT_FOUND") showToast('Failed to unclaim slot.', 'error');
  }
}

// ─── Remove Slot (Host) ──────────────────────────────────────

async function removeSlot(slotId) {
  const confirmed = await showConfirm('Remove this slot?', 'This cannot be undone.');
  if (!confirmed) return;

  try {
    const eventRef = doc(db, 'events', eventId);

    // BUG-32: Transaction wrapper for safe removal
    await runTransaction(db, async (transaction) => {
      const docSnap = await transaction.get(eventRef);
      if (!docSnap.exists()) throw new Error("NO_DOC");

      const slots = docSnap.data().slots || [];
      const targetIdx = slots.findIndex((s, i) => s.id === slotId || String(i) === slotId);

      if (targetIdx === -1) throw new Error("NOT_FOUND");

      slots.splice(targetIdx, 1);
      transaction.update(eventRef, { slots });
    });

    showToast('Slot removed.', 'info');
  } catch (error) {
    if (error.message !== "NOT_FOUND") showToast('Failed to remove slot.', 'error');
  }
}

// ─── Firebase Imports ────────────────────────────────────────
import { CATEGORIES } from './categories.js';

const catPickerOverlay = document.getElementById('catPickerOverlay');
const catPickerClose = document.getElementById('catPickerClose');
const catPickerSearch = document.getElementById('catPickerSearch');
const catPickerList = document.getElementById('catPickerList');

function renderCatPickerList(filter = '') {
  const f = filter.toLowerCase();

  // BUG-18: Filter out already used categories just like create-event.js
  const usedLabels = new Set((currentData?.slots || []).map(s => s.category));
  const available = CATEGORIES.filter(c => !usedLabels.has(c.label) && c.label.toLowerCase().includes(f));

  let html = available.map(cat => `
    <button type="button" class="cat-picker__item" data-id="${cat.id}">
      <span class="cat-picker__item-icon" style="color:${cat.color}">
        <i class="fa-solid ${cat.icon}"></i>
      </span>
      <span>${cat.label}</span>
    </button>
  `).join('');

  html += `
    <button type="button" class="cat-picker__item cat-picker__item--other" data-id="other">
      <span class="cat-picker__item-icon" style="color:#94A3B8">
        <i class="fa-solid fa-plus-circle"></i>
      </span>
      <span>Other (custom item)...</span>
    </button>
  `;

  catPickerList.innerHTML = html;

  catPickerList.querySelectorAll('.cat-picker__item').forEach(btn => {
    btn.addEventListener('click', () => handleCatPickerSelect(btn.dataset.id));
  });
}

function openCatPicker() {
  if (catPickerSearch) catPickerSearch.value = '';
  renderCatPickerList();
  catPickerOverlay.classList.add('open');
  setTimeout(() => catPickerSearch?.focus(), 50);
}

function closeCatPicker() {
  catPickerOverlay?.classList.remove('open');
}

catPickerClose?.addEventListener('click', closeCatPicker);

catPickerSearch?.addEventListener('input', () => {
  renderCatPickerList(catPickerSearch.value);
});

catPickerOverlay?.addEventListener('click', (e) => {
  if (e.target === catPickerOverlay) closeCatPicker();
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && catPickerOverlay?.classList.contains('open')) {
    closeCatPicker();
  }
});

async function handleCatPickerSelect(id) {
  closeCatPicker();

  let newSlot;

  if (id === 'other') {
    const name = await showPrompt('Custom Item', 'What should guests bring?', 'e.g. Extra chairs, board games...');
    if (!name || !name.trim()) return;
    newSlot = { id: crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(), category: name.trim(), icon: 'fa-tag', color: '#94A3B8', isClaimed: false, guestName: '' };
  } else {
    const cat = CATEGORIES.find(c => c.id === id);
    if (!cat) return;
    newSlot = { id: crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(), category: cat.label, icon: cat.icon, color: cat.color, isClaimed: false, guestName: '' };
  }

  try {
    const eventRef = doc(db, 'events', eventId);
    // BUG-03: Use arrayUnion instead of array mutation to prevent wiping out concurrent additions
    await updateDoc(eventRef, { slots: arrayUnion(newSlot) });
    showToast(`Added "${newSlot.category}" to the list`, 'success');
  } catch (error) {
    showToast('Failed to add item.', 'error');
  }
}

if (addSlotBtn) {
  addSlotBtn.addEventListener('click', openCatPicker);
}

// ─── Delete Event (Host) ─────────────────────────────────────

if (deleteEventBtn) {
  deleteEventBtn.addEventListener('click', async () => {
    const confirmed = await showConfirm(
      'Delete this event?',
      'This will permanently remove the event for everyone. This cannot be undone.'
    );
    if (!confirmed) return;

    try {
      await deleteDoc(doc(db, 'events', eventId));

      // Remove from localStorage
      let savedIds = JSON.parse(localStorage.getItem('myHostedEvents') || '[]');
      savedIds = savedIds.filter(id => id !== eventId);
      localStorage.setItem('myHostedEvents', JSON.stringify(savedIds));

      showToast('Event deleted.', 'info');
      setTimeout(() => { window.location.href = 'my-events.html'; }, 1200);
    } catch (error) {
      showToast('Failed to delete event.', 'error');
    }
  });
}

// ─── Share Button ─────────────────────────────────────────────

if (shareBtn) {
  shareBtn.addEventListener('click', () => {
    // Offer to copy either the full URL or just the ID
    const fullUrl = `${window.location.origin}${window.location.pathname}?id=${eventId}`;
    copyToClipboard(fullUrl);
  });
}

// ─── Suggestions ─────────────────────────────────────────────

function renderSuggestions(suggestions) {
  if (!suggestionsContainer) return;

  if (suggestions.length === 0) {
    suggestionsContainer.innerHTML = `<p class="suggestions-empty">No suggestions yet. Be the first!</p>`;
    return;
  }

  suggestionsContainer.innerHTML = suggestions.map(s => {
    // Determine friendly timestamp display (BUG-21 formatting)
    let timeStr = s.timestamp;
    if (timeStr && timeStr.includes('T')) {
      const dt = new Date(timeStr);
      timeStr = dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }

    return `
      <div class="suggestion-card">
        <p class="suggestion-card__text">${escapeHtml(s.text)}</p>
        <div class="suggestion-card__meta">
          <span>${escapeHtml(s.guest)}</span>
          <span>&middot;</span>
          <span>${escapeHtml(timeStr)}</span>
        </div>
      </div>
    `;
  }).join('');

  // Auto-scroll to latest
  suggestionsContainer.scrollTop = suggestionsContainer.scrollHeight;
}

if (sendSuggestionBtn && suggestionInput) {
  sendSuggestionBtn.addEventListener('click', sendSuggestion);
  suggestionInput.addEventListener('keydown', (e) => { // BUG-26: changed from keypress
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendSuggestion();
    }
  });
}

async function sendSuggestion() {
  const text = suggestionInput.value.trim();
  if (!text || !eventId) return;

  // Optimistically clear input
  suggestionInput.value = '';
  sendSuggestionBtn.disabled = true;

  try {
    const eventRef = doc(db, 'events', eventId);
    const user = auth.currentUser;

    // BUG-08: Use arrayUnion to solve read-modify-write race
    const newSug = {
      text,
      guest: user ? (user.displayName || user.email.split('@')[0]) : 'Guest',
      timestamp: new Date().toISOString() // BUG-21: raw ISO for consistency
    };

    await updateDoc(eventRef, { suggestions: arrayUnion(newSug) });
    showToast('Suggestion posted!', 'success', 2000);
  } catch (error) {
    showToast('Failed to post suggestion.', 'error');
    suggestionInput.value = text; // restore on failure
  } finally {
    sendSuggestionBtn.disabled = false;
  }
}

// ─── Helpers ─────────────────────────────────────────────────

function formatDate(dateStr) {
  if (!dateStr) return '';
  try {
    const date = new Date(dateStr + 'T00:00:00');
    return date.toLocaleDateString('en-US', {
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
    });
  } catch {
    return dateStr;
  }
}

function showError(message) {
  if (loadingEl) loadingEl.style.display = 'none';
  if (errorEl) {
    errorEl.style.display = 'flex';
    const msgEl = errorEl.querySelector('.error-message');
    if (msgEl) msgEl.textContent = message;
  }
}

function escapeHtml(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}