# UDSM Smart Presence — Separated HTML, CSS, JavaScript & Backend Folder

Organized code structure for the **University of Dar es Salaam (CoICT)** Smart Academic Presence Verification System (Facial Recognition + Wi-Fi Authentication).

## Folder Structure

- `html/`
  - `index.html` — Unified Login, Sign-Up, Email Verification & Sofascore-style 3-column Attendance Workspace
  - `login.html` — Standalone Login, Sign-Up, Email Verification & Password Reset page
  - `dashboard.html` — Standalone 3-column Academic Presence Dashboard
- `css/`
  - `tokens.css` — Color variables (`#0056D2` Blue, `#0A0F1A` Black, `#EA580C` Orange) & typography scale
  - `base.css` — Accessible reset, WCAG AA focus outlines, `>= 44px` interactive targets, reduced-motion rules
  - `layout.css` — Split backdrop auth view, Sofascore 3-column grid, session cards, modals, and admin tables
- `javascript/`
  - `api-client.js` — In-memory Bearer token store and safe JSON fetch wrapper
  - `auth.js` — Login, Sign-Up, 6-digit Email Verification, Password Reset, and Super Admin activation
  - `biometrics.js` — Student-only webcam frame capture, brightness quality check, and liveness verification
  - `dashboard.js` — Live sessions filtering, Sofascore 3-column inspector, live roster, and CSV export
  - `admin.js` — CSV student bulk upload, individual registration entry, and Session/Venue/User CRUD
- `backend/`
  - `server.js` — Standalone Node.js + Express REST API (`/api/*`) with `scrypt` password hashing, Nodemailer email verification, and MySQL / SQLite persistence
  - `package.json` — Backend dependencies and run scripts
- `springboot/`
  - `pom.xml` — Spring Boot 3.4 Maven build (Web, Data JPA, Security Crypto, MySQL Connector/J)
  - `src/main/resources/application.properties` — MySQL / phpMyAdmin datasource configuration
  - `src/main/java/ac/tz/udsm/presence/` — Spring Boot REST controller, JPA entities, and repositories
- `database/`
  - `udsm_presence.sql` — MySQL/MariaDB relational database schema (`udsm_presence`)
- `assets/`
  - `design-tokens.json` — Color, font, and accessibility specifications
  - `logos/` — Official UDSM Presence vector SVG logos
  - `profile-icons/` — Role profile avatars (Student, Lecturer, Super Admin, Registrar)

## Quick Start (Node.js or Spring Boot)

1. Configure optional environment variables (`DB_HOST=127.0.0.1`, `DB_USER=root`, `DB_PASSWORD`, `DB_NAME=udsm_presence`).
2. **Node.js backend:** Run `cd backend && npm install && npm start`, then open `http://localhost:3000/html/login.html`.
3. **Spring Boot backend:** Run `cd springboot && mvn spring-boot:run` (with `DB_PASSWORD` set), and optionally point `SPRING_BOOT_API_URL=http://127.0.0.1:8080` in the frontend proxy.
