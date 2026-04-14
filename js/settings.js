/* ============================================================
   POTLUCKIO! — Settings Page Module
   Handles: display name edit, password change, logout confirm
   ============================================================ */

import { auth } from './firebase-config.js';
import {
    onAuthStateChanged,
    updateProfile,
    updatePassword,
    reauthenticateWithCredential,
    EmailAuthProvider
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { showToast, showConfirm, initUI } from './ui.js';

initUI();

// ─── Helpers ────────────────────────────────────────────────

function getInitials(name) {
    if (!name) return '?';
    return name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
}

function setLoading(btn, loading) {
    btn.disabled = loading;
    if (loading) btn.classList.add('btn--loading');
    else btn.classList.remove('btn--loading');
}

// ─── Password toggle setup ───────────────────────────────────

function setupPasswordToggles() {
    document.querySelectorAll('.password-toggle[data-target]').forEach(btn => {
        btn.addEventListener('click', () => {
            const input = document.getElementById(btn.dataset.target);
            if (!input) return;
            const isPassword = input.type === 'password';
            input.type = isPassword ? 'text' : 'password';
            btn.innerHTML = isPassword
                ? '<i class="fa-solid fa-eye-slash"></i>'
                : '<i class="fa-solid fa-eye"></i>';
        });
    });
}

// ─── Populate Page ──────────────────────────────────────────

function populatePage(user) {
    const name = user.displayName || 'No name set';
    const email = user.email || '';

    // Header
    document.getElementById('settingsAvatar').textContent = getInitials(user.displayName || email);
    document.getElementById('settingsDisplayName').textContent = name;
    document.getElementById('settingsEmail').textContent = email;

    // Fields
    document.getElementById('nameValue').textContent = name;
    document.getElementById('emailValue').textContent = email;
    document.getElementById('nameInput').value = user.displayName || '';
}

let listenersAttached = false; // BUG-09: prevent duplicate listeners on token refresh

// ─── Display Name Edit ───────────────────────────────────────

function setupNameEdit(user) {
    const editBtn = document.getElementById('editNameBtn');
    const saveBtn = document.getElementById('saveNameBtn');
    const cancelBtn = document.getElementById('cancelNameBtn');
    const nameDisplay = document.getElementById('nameDisplay');
    const nameEdit = document.getElementById('nameEdit');
    const nameInput = document.getElementById('nameInput');
    const nameValue = document.getElementById('nameValue');

    editBtn?.addEventListener('click', () => {
        nameDisplay.style.display = 'none';
        nameEdit.style.display = 'flex';
        nameInput.focus();
        nameInput.select();
    });

    cancelBtn?.addEventListener('click', () => {
        nameDisplay.style.display = 'flex';
        nameEdit.style.display = 'none';
        nameInput.value = user.displayName || '';
    });

    saveBtn?.addEventListener('click', async () => {
        const currentUser = auth.currentUser; // BUG-20: Always use fresh user ref
        if (!currentUser) return;

        const newName = nameInput.value.trim();
        if (!newName) {
            showToast('Display name cannot be empty', 'warning');
            return;
        }
        setLoading(saveBtn, true);
        try {
            await updateProfile(currentUser, { displayName: newName });
            nameValue.textContent = newName;
            document.getElementById('settingsDisplayName').textContent = newName;
            document.getElementById('settingsAvatar').textContent = getInitials(newName);
            nameDisplay.style.display = 'flex';
            nameEdit.style.display = 'none';
            showToast('Display name updated!', 'success');
        } catch (err) {
            showToast(`Failed to update name: ${err.message}`, 'error');
        } finally {
            setLoading(saveBtn, false);
        }
    });

    // Allow Enter to save
    nameInput?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') saveBtn.click();
        if (e.key === 'Escape') cancelBtn.click();
    });
}

// ─── Password Change ─────────────────────────────────────────

function setupPasswordChange(user) {
    const toggleBtn = document.getElementById('togglePasswordFormBtn');
    const cancelBtn = document.getElementById('cancelPasswordBtn');
    const form = document.getElementById('passwordForm');
    const saveBtn = document.getElementById('savePasswordBtn');

    toggleBtn?.addEventListener('click', () => {
        // BUG-19: Check actual visibility, not inline style, to prevent first-click failure
        const isHidden = window.getComputedStyle(form).display === 'none';
        form.style.display = isHidden ? 'block' : 'none';
        toggleBtn.style.display = isHidden ? 'none' : 'inline-flex';
        if (isHidden) document.getElementById('currentPassword')?.focus();
    });

    cancelBtn?.addEventListener('click', () => {
        form.style.display = 'none';
        toggleBtn.style.display = 'inline-flex';
        form.reset();
    });

    form?.addEventListener('submit', async (e) => {
        e.preventDefault();

        const current = document.getElementById('currentPassword').value;
        const newPwd = document.getElementById('newPassword').value;
        const confirm = document.getElementById('confirmPassword').value;

        if (!current || !newPwd || !confirm) {
            showToast('Please fill in all password fields', 'warning');
            return;
        }
        if (newPwd.length < 6) {
            showToast('New password must be at least 6 characters', 'warning');
            return;
        }
        if (newPwd !== confirm) {
            showToast('New passwords do not match', 'warning');
            return;
        }
        if (current === newPwd) {
            showToast('New password must be different from current password', 'warning');
            return;
        }

        setLoading(saveBtn, true);
        try {
            const currentUser = auth.currentUser; // BUG-20: fresh user
            if (!currentUser) throw new Error('Not authenticated');

            // Re-authenticate first (required by Firebase for sensitive operations)
            const credential = EmailAuthProvider.credential(currentUser.email, current);
            await reauthenticateWithCredential(currentUser, credential);
            await updatePassword(currentUser, newPwd);
            showToast('Password updated successfully!', 'success');
            form.reset();
            form.style.display = 'none';
            toggleBtn.style.display = 'inline-flex';
        } catch (err) {
            if (err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential') {
                showToast('Current password is incorrect', 'error');
            } else {
                showToast(`Password update failed: ${err.message}`, 'error');
            }
        } finally {
            setLoading(saveBtn, false);
        }
    });
}

// ─── Logout from Settings ────────────────────────────────────

function setupLogout() {
    document.getElementById('logoutFromSettingsBtn')?.addEventListener('click', async () => {
        const confirmed = await showConfirm(
            'Log out?',
            'Are you sure you want to sign out of your account?'
        );
        if (!confirmed) return;

        const { logout } = await import('./auth.js');
        await logout(true);  // already confirmed above
        window.location.href = '../index.html';
    });
}

// ─── Auth Guard ──────────────────────────────────────────────

onAuthStateChanged(auth, (user) => {
    const guard = document.getElementById('settingsGuard');
    const content = document.getElementById('settingsContent');

    if (!user) {
        if (guard) guard.classList.remove('settings-guard--hidden');
        if (content) content.classList.add('settings-content--hidden');
        return;
    }

    if (guard) guard.classList.add('settings-guard--hidden');
    if (content) content.classList.remove('settings-content--hidden');

    populatePage(user);

    // BUG-09: only attach listeners once per page lifecycle, not on every background token refresh
    if (!listenersAttached) {
        setupNameEdit(user);
        setupPasswordChange(user);
        setupPasswordToggles();
        setupLogout();
        listenersAttached = true;
    }
});
