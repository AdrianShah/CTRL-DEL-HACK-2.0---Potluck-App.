
CTRL+DEL+HACK 2.0 - Potluck App.

Check out the submission here:https://devpost.com/software/potluckio

Original Repo: https://github.com/HosseinGorji05/hackathonFeb2026

I reworked it and improved it a little to a point I am happy with. (NO leaked API) - (AUTH working)

## 🥘 Potluckio! 
*Simplifying party planning, one dish at a time.*

Potluckio is a modern web application designed to take the stress out of organizing group meals. Hosts can create custom events, set required categories (Mains, Drinks, Desserts), and share a unique link with guests to claim their contributions in real-time.

### ✨ Features
- **Dynamic Event Creation:** Hosts can specify exactly how many of each food category they need.
- **Real-time Slot Claiming:** Guests can see what is still needed and claim a spot instantly.
- **Glassmorphism UI:** A modern, premium interface with animated backgrounds and interactive components.
- **Secure Authentication:** User accounts, data protection, and persistent sessions via Firebase Auth.

---

## 🛠️ Tech Stack
- **Frontend:** HTML5, CSS3 (Custom Glassmorphism), JavaScript (ES6+ Modules)
- **Database / Backend:** Firebase Firestore (Real-time NoSQL)
- **Authentication:** Firebase Auth
- **Icons & Fonts:** FontAwesome 6.4, Google Fonts (Outfit, Plus Jakarta Sans)

---

## 🚀 Getting Started

Follow these steps to run Potluckio locally on your machine.

### Prerequisites
- Node.js (for running an HTTP server, e.g., `serve`)
- Git

### 1. Clone the repository
```bash
git clone https://github.com/HosseinGorji05/hackathonFeb2026.git
cd hackathonFeb2026
```

### 2. Configure Firebase Keys
This project uses Firebase. **You must set up your own Firebase credentials** for the app to work. 

1. Create a file named `firebase-config.local.js` inside the `js/` directory.
2. Use the provided template at `js/firebase-config.local.example.js` exactly as your starting point.
3. Replace the placeholder values with your actual Firebase API keys.

*Note: `firebase-config.local.js` is included in `.gitignore` to prevent your secrets from being pushed to GitHub.*

### 3. Run the App Locally
Because this app uses modern ES Modules, opening the HTML files directly from your file system (using `file:///`) will cause CORS errors. You must serve the files over HTTP.

You can use any local web server. We recommend `serve`:

```bash
npx serve .
```

Then open `http://localhost:3000` in your browser.

### 🌐 Deployment (GitHub Pages)
This repository is configured to deploy to GitHub Pages automatically via GitHub Actions.

#### 1. Configure GitHub Secrets
Since the Firebase API keys are secure and not in the repo, you must add them as **Secrets** in your GitHub repository settings for the live site to work:
1. Go to your repo on GitHub.
2. Navigate to **Settings > Secrets and variables > Actions**.
3. Add a **New repository secret** for each of these:
   - `FIREBASE_API_KEY`
   - `FIREBASE_AUTH_DOMAIN`
   - `FIREBASE_PROJECT_ID`
   - `FIREBASE_STORAGE_BUCKET`
   - `FIREBASE_MESSAGING_SENDER_ID`
   - `FIREBASE_APP_ID`

#### 2. Enable GitHub Actions Deployment
1. Navigate to **Settings > Pages**.
2. Under **Build and deployment > Source**, change the dropdown from "Deploy from a branch" to **"GitHub Actions"**.
3. Now, every time you push to `main`, your site will update automatically!

---

## 🏗️ Data Architecture
Following Object-Oriented Programming (OOP) principles, our data model is structured effectively in Firestore:
- **Event:** Manages the unique ID, event metadata (date, desc, title), and ownership.
- **Slots:** Handles the state of individual item categories tracking quantities and claimed volunteers.

## 👥 The Team
**Hossein Gorji** - Lead UI/UX Developer & Git Specialist  
**Adrian Shahnazari** - Backend Architecture & Firebase Integration