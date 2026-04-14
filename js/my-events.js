/* ============================================================
   POTLUCKIO! — My Events Module
   Dashboard showing user's hosted events
   ============================================================ */

import { db, auth } from './firebase-config.js';
import { doc, getDoc, collection, query, where, getDocs, deleteDoc } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { showToast, showConfirm, copyToClipboard, initUI } from './ui.js';

// ─── DOM ─────────────────────────────────────────────────────

const eventsContainer = document.getElementById('eventsContainer');
const loadingEl = document.getElementById('loadingState');
const emptyEl = document.getElementById('emptyState');

// ─── Init ────────────────────────────────────────────────────

initUI();

onAuthStateChanged(auth, (user) => {
  loadEvents(user);
});

// ─── Load Events ─────────────────────────────────────────────

async function loadEvents(user) {
  showLoading(true);
  if (emptyEl) emptyEl.style.display = 'none';
  if (eventsContainer) eventsContainer.innerHTML = '';

  const eventIds = new Set(JSON.parse(localStorage.getItem('myHostedEvents') || '[]'));

  // Merge Firestore query for logged-in users
  if (user) {
    try {
      const q = query(collection(db, 'events'), where('hostUid', '==', user.uid));
      const snapshot = await getDocs(q);
      snapshot.forEach(docSnap => eventIds.add(docSnap.id));
    } catch (e) {
      console.warn('Firestore query failed:', e);
    }
  }

  const ids = Array.from(eventIds);
  if (ids.length === 0) {
    showLoading(false);
    if (emptyEl) emptyEl.style.display = 'flex';
    return;
  }

  const events = [];
  for (const id of ids) {
    try {
      const docSnap = await getDoc(doc(db, 'events', id));
      if (docSnap.exists()) {
        events.push({ id, ...docSnap.data() });
      }
    } catch (e) {
      console.warn(`Failed to fetch event ${id}:`, e);
    }
  }

  showLoading(false);

  if (events.length === 0) {
    if (emptyEl) emptyEl.style.display = 'flex';
    return;
  }

  // Sort newest date first
  events.sort((a, b) => (b.eventDate || '').localeCompare(a.eventDate || ''));
  renderEvents(events);
}

// ─── Render ──────────────────────────────────────────────────

function renderEvents(events) {
  if (!eventsContainer) return;

  eventsContainer.innerHTML = events.map((event, i) => {
    const slots = event.slots || [];
    const claimed = slots.filter(s => s.isClaimed).length;
    const total = slots.length;
    const progress = total > 0 ? Math.round((claimed / total) * 100) : 0;
    const dateStr = formatDate(event.eventDate);
    const status = getEventStatus(event.eventDate, claimed, total);

    return `
      <div class="event-card animate-scale-in" style="animation-delay:${i * 60}ms">
        <a href="event.html?id=${event.id}" class="event-card__body">
          <div class="event-card__info">
            <h3 class="event-card__title">${escapeHtml(event.eventName || 'Untitled')}</h3>
            <p class="event-card__date">
              <i class="fa-regular fa-calendar"></i>
              ${dateStr}
            </p>
          </div>
          <div class="event-card__progress">
            <div class="progress-ring" style="--progress: ${progress}%">
              <span class="progress-ring__value">${progress}%</span>
            </div>
            <span class="event-card__slots">${claimed}/${total} claimed</span>
          </div>
        </a>
        <div class="event-card__actions">
          <button class="btn btn--ghost btn--sm" onclick="window.location.href='event.html?id=${event.id}'">
            <i class="fa-solid fa-eye"></i> View
          </button>
          <button class="btn btn--ghost btn--sm copy-btn" data-id="${event.id}" title="Copy Event ID">
            <i class="fa-solid fa-copy"></i> Copy ID
          </button>
          <span class="event-card__status event-card__status--${status.type}">
            <i class="fa-solid fa-${status.icon}"></i> ${status.label}
          </span>
          <button class="btn btn--ghost btn--sm remove-event-btn" data-id="${event.id}" style="margin-left:auto;color:var(--color-error)">
            <i class="fa-solid fa-trash"></i>
          </button>
        </div>
      </div>
    `;
  }).join('');

  // Attach copy handlers
  eventsContainer.querySelectorAll('.copy-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      copyToClipboard(btn.dataset.id);
    });
  });

  // Attach remove handlers
  eventsContainer.querySelectorAll('.remove-event-btn').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const id = btn.dataset.id;
      const confirmed = await showConfirm(
        'Delete this event?',
        'This will permanently delete the event for everyone. This cannot be undone.'
      );
      if (!confirmed) return;

      try {
        // BUG-12: Actually delete the document from Firestore, don't just hide it locally
        await deleteDoc(doc(db, 'events', id));

        let savedIds = JSON.parse(localStorage.getItem('myHostedEvents') || '[]');
        savedIds = savedIds.filter(itemId => itemId !== id);
        localStorage.setItem('myHostedEvents', JSON.stringify(savedIds));

        showToast('Event deleted successfully', 'info');
        loadEvents(auth.currentUser);
      } catch (err) {
        showToast('Failed to delete event', 'error');
      }
    });
  });
}

// ─── Helpers ─────────────────────────────────────────────────

function showLoading(visible) {
  if (!loadingEl) return;
  loadingEl.style.display = visible ? 'flex' : 'none';
}

function formatDate(dateStr) {
  if (!dateStr) return 'No date set';
  try {
    const date = new Date(dateStr + 'T00:00:00');
    // BUG-14: If date comes back invalid due to timezone parsing issues, just return raw string
    if (isNaN(date.getTime())) return dateStr;
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  } catch {
    return dateStr;
  }
}

function getEventStatus(dateStr, claimed, total) {
  if (total > 0 && claimed === total) {
    return { type: 'full', icon: 'check-circle', label: 'All claimed' };
  }

  if (!dateStr) return { type: 'upcoming', icon: 'clock', label: 'Upcoming' };

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const eventDay = new Date(dateStr + 'T00:00:00');

  if (eventDay < today) {
    return { type: 'past', icon: 'flag-checkered', label: 'Past' };
  }

  return { type: 'upcoming', icon: 'clock', label: 'Upcoming' };
}

function escapeHtml(str) {
  if (!str) return ''; // BUG-11: Prevent "null" rendering in UI
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}