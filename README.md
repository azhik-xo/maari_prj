# Automated Campus Visitor Management System (Campus VMS)

Monorepo for the Automated Campus Visitor Management System built across four structured phases to replace manual campus paper logbooks with online visitor registration, host approvals, approval-gated QR passes, gatekeeper check-in/check-out scanning, overstay alerts, and admin analytics.

## Repository Structure

```text
mari_prj/
├── package.json                 # Monorepo root scripts (dev, test, build, seed)
├── scripts/
│   └── dev.mjs                  # Concurrent backend + frontend dev runner
├── implementation_plan.md       # System architecture and phased roadmap
└── campus-vms/
    ├── backend/                 # Express + Mongoose REST API + node:test suite
    │   ├── config/db.js         # MongoDB Atlas/local URI + dev in-memory fallback
    │   ├── controllers/         # auth, visitor, security, admin controllers
    │   ├── middleware/          # JWT verification and RBAC role guards
    │   ├── models/              # User, Visitor, Blacklist schemas
    │   ├── routes/              # /api/auth, /api/visitors, /api/gate, /api/admin
    │   ├── tests/               # Integration tests (auth, visitor, security, admin)
    │   ├── utils/               # Seed script & shared visitor/QR helpers
    │   ├── .env.example
    │   └── server.js
    └── frontend/                # React + Vite + Tailwind CSS v4 SPA
        ├── src/components/      # Navbar, ProtectedRoute, QRScanner, VisitorPassCard, StatusBadge
        ├── src/context/         # AuthContext (JWT session + role redirect)
        ├── src/pages/
        │   ├── public/          # Home, SelfRegister (/register), DigitalPass (/pass/:id)
        │   ├── staff/           # StaffDashboard (/staff)
        │   ├── security/        # GateDashboard (/security), WalkInEntry
        │   ├── admin/           # AdminDashboard (/admin), VisitorLogs, ManageUsers, ManageBlacklist
        │   └── Login.jsx        # Role-aware Sign In page
        ├── src/services/api.js  # Axios client with Bearer interceptor
        └── src/utils/           # Form constants & client-side Tesseract OCR parser
```

## Implemented Phases

- **Phase 1 — Project Setup & Authentication:** Express + Mongoose API, `User` schema (`ADMIN`, `STAFF`, `SECURITY`), JWT authentication (`/api/auth/login`, `/api/auth/me`), RBAC middleware, seeded role accounts, React + Tailwind CSS v4 frontend, and accessible Sign In page with role-based redirection.
- **Phase 2 — Visitor Self-Registration & Approval-Gated QR Pass:** `Visitor` and `Blacklist` schemas, public `/register` form with dynamic host directory and webcam/upload photo capture, `StaffDashboard` approval/rejection workflow, and `/pass/:id` live badge view where QR tokens/codes unlock only after host approval.
- **Phase 3 — Security Gatekeeper Module:** `/api/gate/scan` state machine (`APPROVED -> CHECKED_IN -> CHECKED_OUT`, single-use enforcement, blacklist/expiry checks), `/api/gate/walk-in` quick entry with client-side `tesseract.js` ID card OCR auto-fill, `html5-qrcode` camera + manual pass scanner, and `/api/gate/live` campus monitor with overstay alerts.
- **Phase 4 — Admin Analytics, Reports & Management:** `/api/admin/analytics` (7-day trends, department & visitor-type distribution, peak hours), `/api/admin/logs` paginated filtering + safe CSV export, `/api/admin/users` CRUD, and `/api/admin/blacklist` restriction management.

## Getting Started

1. **Install dependencies:**
   ```bash
   npm run install:all
   ```
2. **Configure environment variables:**
   Copy `campus-vms/backend/.env.example` to `campus-vms/backend/.env` and set `MONGO_URI` and `JWT_SECRET`.
   *(If `MONGO_URI` is unreachable in development and `ALLOW_MEMORY_DB_FALLBACK=true`, the backend automatically starts an ephemeral `mongodb-memory-server` instance.)*
3. **Seed initial role accounts:**
   ```bash
   npm run seed
   ```
   Default accounts:
   - **Admin:** `admin@campus.edu` / `Admin@123`
   - **Staff:** `staff@campus.edu` / `Staff@123`
   - **Security:** `security@campus.edu` / `Security@123`
4. **Run development servers (API on `:5000`, Frontend on `:5173`):**
   ```bash
   npm run dev
   ```
5. **Run tests and production build:**
   ```bash
   npm test
   npm run build
   ```
