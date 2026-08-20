# Wild Safari Tours

A modern, premium safari tour booking platform powered by a serverless Firebase backend and a lightweight vanilla HTML/CSS/JS frontend.

## Tech Stack
- **Frontend:** Vanilla HTML5, CSS3, JavaScript (ES6+)
- **Backend:** Firebase (Authentication, Firestore, Storage, Cloud Functions)
- **Tooling:** Node.js, Firebase CLI

## Prerequisites
- [Node.js](https://nodejs.org/) (v20 or higher)
- [Firebase CLI](https://firebase.google.com/docs/cli) (`npm install -g firebase-tools`)

## Setup Instructions

1. **Clone the repository:**
   ```bash
   git clone <repository-url>
   cd safari-tour-company
   ```

2. **Install dependencies:**
   *(Run inside the functions directory and any other Node project directories if applicable)*
   ```bash
   npm install
   ```

3. **Firebase Login:**
   ```bash
   firebase login
   ```

4. **Environment Variables:**
   Copy `.env.example` to `.env` and fill in your Firebase configuration.
   ```bash
   cp .env.example .env
   ```

5. **Start Emulators:**
   ```bash
   npm run dev
   ```
   This will start the Firebase emulators for Auth, Firestore, Storage, and Hosting.

## Project Structure
```text
safari-tour-company/
├── public/                 # Static frontend assets (HTML, CSS, JS)
├── functions/              # Firebase Cloud Functions
├── scripts/                # Utility scripts (seeding, admin setup)
├── .firebaserc             # Firebase project aliases
├── firebase.json           # Firebase configuration
├── firestore.rules         # Security rules for Firestore
├── storage.rules           # Security rules for Cloud Storage
├── firestore.indexes.json  # Firestore composite indexes
└── package.json            # Root package configuration
```

## Available Scripts
- `npm run dev` - Start Firebase local emulators
- `npm run deploy` - Deploy all Firebase resources
- `npm run deploy:hosting` - Deploy only Hosting
- `npm run deploy:functions` - Deploy only Cloud Functions
- `npm run deploy:rules` - Deploy Firestore and Storage rules
- `npm run seed` - Run the database seed script
- `npm run setup-admin` - Setup admin user claims

## Deployment
Ensure you have selected the correct Firebase project alias (e.g., `firebase use production`) before deploying:
```bash
npm run deploy
```
