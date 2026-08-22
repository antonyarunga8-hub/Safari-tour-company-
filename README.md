# Wild Safari Tours 🦁🐘🏖️

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Firebase](https://img.shields.io/badge/Firebase-Serverless-FFCA28?style=flat&logo=firebase&logoColor=black)](https://firebase.google.com/)
[![JavaScript](https://img.shields.io/badge/JavaScript-ES6+-F7DF1E?style=flat&logo=javascript&logoColor=black)](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
[![HTML5/CSS3](https://img.shields.io/badge/Frontend-HTML5%20%2F%20CSS3-E34F26?style=flat&logo=html5&logoColor=white)](https://developer.mozilla.org/en-US/)

A modern, premium safari tour booking platform powered by a serverless Firebase backend and a lightweight vanilla HTML/CSS/JS frontend.

---

## 🖼️ Safari Tour Application Showcase & Gallery

<table width="100%">
  <tr>
    <td width="50%" align="center">
      <b>🦁 African Lion Pride</b><br><br>
      <img src="public/assets/images/lion-pride.jpg" alt="Lion Pride Safari" width="100%">
      <br><sub>Wildlife game drives & predator tracking</sub>
    </td>
    <td width="50%" align="center">
      <b>🐘 Kilimanjaro Elephants</b><br><br>
      <img src="public/assets/images/elephant-kilimanjaro.jpg" alt="Elephant Kilimanjaro" width="100%">
      <br><sub>Amboseli national park scenic tours</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <b>🌅 Wildebeest Migration</b><br><br>
      <img src="public/assets/images/wildebeest-migration.jpg" alt="Wildebeest Migration" width="100%">
      <br><sub>Maasai Mara annual migration packages</sub>
    </td>
    <td width="50%" align="center">
      <b>🏖️ Zanzibar Beach Extension</b><br><br>
      <img src="public/assets/images/zanzibar-beach.jpg" alt="Zanzibar Beach" width="100%">
      <br><sub>Tropical coastal holiday packages</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <b>🌍 Maasai Cultural Experience</b><br><br>
      <img src="public/assets/images/maasai-culture.jpg" alt="Maasai Culture" width="100%">
      <br><sub>Authentic cultural village visits</sub>
    </td>
    <td width="50%" align="center">
      <b>🚐 Custom Safari Land Cruisers</b><br><br>
      <img src="public/assets/images/safari-vehicle.jpg" alt="Safari Vehicle" width="100%">
      <br><sub>4x4 pop-up roof safari transport</sub>
    </td>
  </tr>
</table>

---

## 🛠️ Tech Stack

- **Frontend:** Vanilla HTML5, CSS3, JavaScript (ES6+)
- **Backend:** Firebase (Authentication, Firestore, Storage, Cloud Functions)
- **Tooling:** Node.js, Firebase CLI

## 📋 Prerequisites

- [Node.js](https://nodejs.org/) (v20 or higher)
- [Firebase CLI](https://firebase.google.com/docs/cli) (`npm install -g firebase-tools`)

## 🔧 Setup Instructions

1. **Clone the repository:**
   ```bash
   git clone https://github.com/antonyarunga8-hub/Safari-tour-company-.git
   cd safari-tour-company
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Firebase Login:**
   ```bash
   firebase login
   ```

4. **Environment Variables:**
   Copy `.env.example` to `.env` and fill in your Firebase configuration:
   ```bash
   cp .env.example .env
   ```

5. **Start Emulators:**
   ```bash
   npm run dev
   ```
   This starts local Firebase emulators for Auth, Firestore, Storage, and Hosting.

## 📁 Project Structure

```text
safari-tour-company/
├── public/                 # Static frontend assets (HTML, CSS, JS, Images)
│   └── assets/images/      # Safari photography & tour package banners
├── functions/              # Firebase Cloud Functions
├── scripts/                # Utility scripts (seeding, admin setup)
├── .firebaserc             # Firebase project aliases
├── firebase.json           # Firebase configuration
├── firestore.rules         # Security rules for Firestore
├── storage.rules           # Security rules for Cloud Storage
├── firestore.indexes.json  # Firestore composite indexes
└── package.json            # Root package configuration
```

## 📜 License

This project is licensed under the [MIT License](LICENSE) — Copyright © 2026 Antony Arunga.
