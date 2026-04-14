/* ============================================================
   POTLUCKIO! — Firebase Configuration
   Replace the placeholder values below with your Firebase project credentials.
   ============================================================ */

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";


// ──────────────────────────────────────────────
//  🔑  PASTE YOUR FIREBASE CONFIG BELOW
// ──────────────────────────────────────────────
const fallbackFirebaseConfig = {
  apiKey: "REPLACE_ME_API_KEY",
  authDomain: "REPLACE_ME_AUTH_DOMAIN",
  projectId: "REPLACE_ME_PROJECT_ID",
  storageBucket: "REPLACE_ME_STORAGE_BUCKET",
  messagingSenderId: "REPLACE_ME_MESSAGING_SENDER_ID",
  appId: "REPLACE_ME_APP_ID"
};

let firebaseConfig = fallbackFirebaseConfig;

try {
  // Load actual secrets from the untracked .local.js file
  const localConfigModule = await import("./firebase-config.local.js");
  if (localConfigModule?.firebaseConfig) {
    firebaseConfig = localConfigModule.firebaseConfig;
  }
} catch (error) {
  console.warn("Config not found. Create js/firebase-config.local.js using firebase-config.local.example.js as a template.");
}

// ── Initialize Firebase ──────────────────────
const app  = initializeApp(firebaseConfig);
const db   = getFirestore(app);
const auth = getAuth(app);

export { app, db, auth };
