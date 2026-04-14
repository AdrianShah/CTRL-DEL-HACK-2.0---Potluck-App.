/* ============================================================
   POTLUCKIO! — Shared UI Utilities
   Toast notifications, modals, scroll reveals, nav behavior
   ============================================================ */

// ─── Toast Notification System ───────────────────────────────

let toastContainer = null;

function ensureToastContainer() {
  if (!toastContainer) {
    toastContainer = document.createElement('div');
    toastContainer.className = 'toast-container';
    document.body.appendChild(toastContainer);
  }
  return toastContainer;
}

const TOAST_ICONS = {
  success: '<i class="fa-solid fa-check"></i>',
  error: '<i class="fa-solid fa-xmark"></i>',
  warning: '<i class="fa-solid fa-exclamation"></i>',
  info: '<i class="fa-solid fa-info"></i>'
};

export function showToast(message, type = 'info', duration = 4000) {
  const container = ensureToastContainer();
  const toast = document.createElement('div');
  toast.className = `toast toast--${type}`;
  toast.innerHTML = `
    <span class="toast__icon">${TOAST_ICONS[type] || TOAST_ICONS.info}</span>
    <span class="toast__message">${message}</span>
    <button class="toast__close" aria-label="Close"><i class="fa-solid fa-xmark"></i></button>
  `;

  const closeBtn = toast.querySelector('.toast__close');
  const dismiss = () => {
    toast.classList.add('toast--exiting');
    toast.addEventListener('animationend', () => toast.remove());
  };

  closeBtn.addEventListener('click', dismiss);
  container.appendChild(toast);

  if (duration > 0) {
    setTimeout(dismiss, duration);
  }

  return toast;
}

// ─── Modal Dialog System ─────────────────────────────────────

export function showModal({ title, body, confirmText = 'Confirm', cancelText = 'Cancel', onConfirm, onCancel, showInput = false, inputPlaceholder = '', inputType = 'text' }) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';

  const inputHtml = showInput
    ? `<div class="form-group" style="margin-bottom:0"><input type="${inputType}" class="form-input modal__input" placeholder="${inputPlaceholder}" autofocus></div>`
    : '';

  overlay.innerHTML = `
    <div class="modal">
      <h3 class="modal__title">${title}</h3>
      <div class="modal__body">
        ${body ? `<p style="color:var(--color-text-secondary);margin-bottom:var(--space-md)">${body}</p>` : ''}
        ${inputHtml}
      </div>
      <div class="modal__actions">
        <button class="btn btn--ghost modal__cancel">${cancelText}</button>
        <button class="btn btn--primary modal__confirm">${confirmText}</button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  // Trigger enter animation
  requestAnimationFrame(() => overlay.classList.add('active'));

  const input = overlay.querySelector('.modal__input');
  const confirmBtn = overlay.querySelector('.modal__confirm');
  const cancelBtn = overlay.querySelector('.modal__cancel');

  const close = () => {
    overlay.classList.remove('active');
    setTimeout(() => overlay.remove(), 300);
  };

  return new Promise((resolve) => {
    confirmBtn.addEventListener('click', () => {
      const value = input ? input.value.trim() : true;
      close();
      if (onConfirm) onConfirm(value);
      resolve(value);
    });

    cancelBtn.addEventListener('click', () => {
      close();
      if (onCancel) onCancel();
      resolve(null);
    });

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        close();
        if (onCancel) onCancel();
        resolve(null);
      }
    });

    // Enter key submits, Escape cancels
    const handleKey = (e) => {
      if (e.key === 'Enter') {
        confirmBtn.click();
        document.removeEventListener('keydown', handleKey);
      } else if (e.key === 'Escape') {
        cancelBtn.click();
        document.removeEventListener('keydown', handleKey);
      }
    };
    document.addEventListener('keydown', handleKey);

    if (input) input.focus();
  });
}

// Shorthand for prompts (replaces browser prompt())
export function showPrompt(title, body = '', placeholder = '') {
  return showModal({
    title,
    body,
    confirmText: 'Submit',
    showInput: true,
    inputPlaceholder: placeholder
  });
}

// Shorthand for confirms (replaces browser confirm())
export function showConfirm(title, body = '') {
  return showModal({
    title,
    body,
    confirmText: 'Yes',
    cancelText: 'No'
  });
}

// ─── Scroll Reveal (Intersection Observer) ───────────────────

export function initScrollReveal() {
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          if (entry.target.classList.contains('stagger-children')) {
            // Unobserve after children finish animating (longest delay ~400ms + 500ms transition)
            setTimeout(() => observer.unobserve(entry.target), 950);
          } else {
            observer.unobserve(entry.target);
          }
        }
      });
    },
    { threshold: 0.1, rootMargin: '0px 0px -40px 0px' }
  );

  document.querySelectorAll('.reveal, .stagger-children').forEach(el => {
    observer.observe(el);
  });
}

// ─── Nav Scroll Behavior ─────────────────────────────────────

export function initNavScroll() {
  const nav = document.querySelector('.nav');
  if (!nav) return;

  let ticking = false;
  window.addEventListener('scroll', () => {
    if (!ticking) {
      requestAnimationFrame(() => {
        nav.classList.toggle('scrolled', window.scrollY > 10);
        ticking = false;
      });
      ticking = true;
    }
  });
}

// ─── Mobile Nav Toggle ───────────────────────────────────────

export function initMobileNav() {
  const toggle = document.querySelector('.nav__mobile-toggle');
  const links = document.querySelector('.nav__links');
  if (!toggle || !links) return;

  toggle.addEventListener('click', () => {
    const isOpen = links.classList.toggle('open');
    toggle.classList.toggle('active', isOpen);
    toggle.setAttribute('aria-expanded', String(isOpen));
  });

  // Close on link click
  links.querySelectorAll('a').forEach(link => {
    link.addEventListener('click', () => {
      links.classList.remove('open');
      toggle.classList.remove('active');
      toggle.setAttribute('aria-expanded', 'false');
    });
  });
}

// ─── Initialize All ──────────────────────────────────────────

export function initUI() {
  initNavScroll();
  initMobileNav();
  // Delay scroll reveal to allow page content to render
  requestAnimationFrame(() => initScrollReveal());
}

// ─── Copy to Clipboard Utility ───────────────────────────────

export async function copyToClipboard(text) {
  // Use modern clipboard API if secure context is available
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      showToast('Copied to clipboard!', 'success', 2500);
      return true;
    } catch {
      // Fall through to execCommand
    }
  }

  // Fallback for non-HTTPS dev environments (BUG-30)
  try {
    const textArea = document.createElement("textarea");
    textArea.value = text;
    textArea.style.position = "fixed";
    textArea.style.left = "-999999px";
    textArea.style.top = "-999999px";
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();

    const successful = document.execCommand('copy');
    textArea.remove();

    if (successful) {
      showToast('Copied to clipboard!', 'success', 2500);
      return true;
    }
  } catch (err) { }

  showToast('Failed to copy', 'error');
  return false;
}
