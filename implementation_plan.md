# Project Implementation Plan: Automated Campus Visitor Management System (VMS)

## 1. Project Overview
An automated web-based Visitor Management System designed for college campuses to replace manual paper logbooks. The system streamlines visitor registration, host approvals, QR-code pass generation, gate check-in/check-out scanning, overstay alerts, and administrative analytics.

---

## 2. Recommended Tech Stack
* **Frontend:** React.js (Vite) + Tailwind CSS + Lucide Icons
* **Backend:** Node.js + Express.js (REST API)
* **Database:** MongoDB (Mongoose ODM) or PostgreSQL (Prisma ORM) *(Plan below uses MongoDB/Node.js for rapid prototyping)*
* **Authentication:** JWT (JSON Web Tokens) + Role-Based Access Control (RBAC)
* **Key Libraries:**
  * `qrcode.react` / `qrcode` (QR Code generation)
  * `html5-qrcode` (Browser-based QR scanner for security gate)
  * `tesseract.js` (Optional: Client-side OCR for ID card auto-fill)
  * `recharts` (Admin dashboard analytics)
  * `jspdf` / `xlsx` (Exporting visitor logs)

---

## 3. System Roles & Permissions
1. **Public / Visitor (No Login):** Self-registration via gate QR scan, viewing/downloading digital QR pass.
2. **Security / Gatekeeper:** Walk-in registration, scanning QR passes for Check-In/Check-Out, monitoring live campus visitors & overstay alerts.
3. **Staff / Host (Faculty/HOD):** Approving/rejecting walk-in requests, pre-registering expected guests, viewing personal visitor history.
4. **Admin / Principal:** Full system oversight, analytics dashboard, managing staff/departments, blacklisting visitors, exporting reports.

---

## 4. Folder Structure

```text
campus-vms/
├── backend/
│   ├── config/
│   │   └── db.js                 # Database connection
│   ├── controllers/
│   │   ├── authController.js     # Login & token generation
│   │   ├── visitorController.js  # Registration, QR generation, status updates
│   │   ├── gateController.js     # QR scan check-in / check-out logic
│   │   └── adminController.js    # Analytics, logs export, user management
│   ├── middleware/
│   │   └── authMiddleware.js     # JWT verification & role guards
│   ├── models/
│   │   ├── User.js               # Admin, Staff, Security accounts
│   │   ├── VisitorLog.js         # Visitor details, QR token, timestamps, status
│   │   └── Blacklist.js          # Restricted visitors list
│   ├── routes/
│   │   ├── authRoutes.js
│   │   ├── visitorRoutes.js
│   │   ├── gateRoutes.js
│   │   └── adminRoutes.js
│   ├── server.js                 # Express app entry point
│   └── .env
│
└── frontend/
    ├── src/
    │   ├── components/
    │   │   ├── Navbar.jsx
    │   │   ├── ProtectedRoute.jsx
    │   │   ├── QRScanner.jsx     # Camera QR scanner component
    │   │   └── VisitorPassCard.jsx # Printable/Downloadable QR badge
    │   ├── context/
    │   │   └── AuthContext.jsx   # Global user & role state
    │   ├── pages/
    │   │   ├── public/
    │   │   │   ├── Home.jsx
    │   │   │   ├── SelfRegister.jsx
    │   │   │   └── DigitalPass.jsx
    │   │   ├── security/
    │   │   │   ├── GateDashboard.jsx
    │   │   │   └── WalkInEntry.jsx
    │   │   ├── staff/
    │   │   │   ├── StaffDashboard.jsx
    │   │   │   └── PreRegister.jsx
    │   │   ├── admin/
    │   │   │   ├── AdminDashboard.jsx
    │   │   │   ├── VisitorLogs.jsx
    │   │   │   └── ManageUsers.jsx
    │   │   └── Login.jsx
    │   ├── services/
    │   │   └── api.js            # Axios instance with auth headers
    │   ├── App.jsx               # Route definitions
    │   └── main.jsx
    └── package.json
```

---

## 5. Database Schema Design

### A. `User` Schema
```javascript
{
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true }, // Hashed
  role: { type: String, enum: ['ADMIN', 'STAFF', 'SECURITY'], required: true },
  department: { type: String }, // Applicable for STAFF
  phone: { type: String }
}
```

### B. `VisitorLog` Schema
```javascript
{
  passId: { type: String, required: true, unique: true }, // e.g., VMS-2026-8492
  visitorName: { type: String, required: true },
  phone: { type: String, required: true },
  email: { type: String },
  idProofType: { type: String, enum: ['AADHAAR', 'DRIVING_LICENSE', 'COLLEGE_ID', 'OTHER'] },
  idProofNumber: { type: String },
  photoUrl: { type: String }, // Base64 or Cloud URL
  visitorType: { type: String, enum: ['PARENT', 'VENDOR', 'GUEST', 'ALUMNI', 'INTERVIEW'] },
  purpose: { type: String, required: true },
  hostId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  department: { type: String, required: true },
  expectedDurationHours: { type: Number, default: 2 },
  status: { 
    type: String, 
    enum: ['PENDING', 'APPROVED', 'REJECTED', 'CHECKED_IN', 'CHECKED_OUT', 'EXPIRED'], 
    default: 'PENDING' 
  },
  isPreRegistered: { type: Boolean, default: false },
  checkInTime: { type: Date },
  checkOutTime: { type: Date },
  createdAt: { type: Date, default: Date.now }
}
```

### C. `Blacklist` Schema
```javascript
{
  phone: { type: String, required: true, unique: true },
  idProofNumber: { type: String },
  reason: { type: String, required: true },
  addedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  createdAt: { type: Date, default: Date.now }
}
```

---

## 6. Core API Endpoints

### Auth Routes (`/api/auth`)
* `POST /login` — Authenticate Admin, Staff, or Security and return JWT.
* `GET /me` — Get current logged-in user profile.

### Visitor Routes (`/api/visitors`)
* `POST /register` — Public self-registration (checks blacklist first; sets status to `PENDING`).
* `POST /pre-register` — Staff creates an `APPROVED` pass directly for an expected guest.
* `GET /pass/:passId` — Fetch digital pass details for QR display.
* `PATCH /:id/approve` — Staff approves or rejects a pending visitor request.
* `GET /host/:hostId` — Get pending and past visitors for a specific staff member.

### Gate / Security Routes (`/api/gate`)
* `POST /scan` — Accepts `passId` from QR scanner:
  * If status is `APPROVED` $\rightarrow$ Updates to `CHECKED_IN`, sets `checkInTime`.
  * If status is `CHECKED_IN` $\rightarrow$ Updates to `CHECKED_OUT`, sets `checkOutTime`.
  * If `PENDING`, `REJECTED`, or `CHECKED_OUT` $\rightarrow$ Returns error alert.
* `GET /live` — Returns all currently `CHECKED_IN` visitors + flags those exceeding `expectedDurationHours`.

### Admin Routes (`/api/admin`)
* `GET /stats` — Daily count, active visitors, department-wise breakdown, peak hours.
* `GET /logs` — Paginated & filtered visitor history (by date, status, department).
* `POST /users` — Create new Staff or Security accounts.
* `POST /blacklist` — Add phone/ID to blacklist.

---

## 7. Step-by-Step Build Phases (For AI Code Generation)

### Phase 1: Project Setup & Authentication
1. Initialize `backend` with Express, Mongoose, CORS, Dotenv, Bcrypt, and JSONWebToken.
2. Initialize `frontend` with Vite + React + Tailwind CSS + React Router DOM.
3. Implement `User` model, seed an initial `ADMIN` user, and build Login API + Frontend Login page with role-based redirection.

### Phase 2: Visitor Registration & Digital QR Pass
1. Create `VisitorLog` and `Blacklist` models.
2. Build `POST /api/visitors/register` endpoint with blacklist validation and unique `passId` generator.
3. Build `SelfRegister.jsx` (mobile-responsive form with webcam selfie capture) and `DigitalPass.jsx` (renders QR code containing `passId` + download button).

### Phase 3: Staff Approval & Pre-Registration Workflow
1. Build `StaffDashboard.jsx` displaying real-time `PENDING` requests for the logged-in faculty member.
2. Implement `Approve` / `Reject` actions.
3. Build `PreRegister.jsx` allowing staff to generate pre-approved QR pass links for upcoming guests.

### Phase 4: Security Gatekeeper Scanner & Overstay Alerts
1. Integrate `html5-qrcode` in `QRScanner.jsx`.
2. Build `POST /api/gate/scan` state-machine logic (Approved $\rightarrow$ Checked-In $\rightarrow$ Checked-Out).
3. Build `GateDashboard.jsx` showing live active visitors inside campus, highlighting rows in red where `(Current Time - checkInTime) > expectedDurationHours`, plus a Walk-In Entry form for visitors without smartphones.

### Phase 5: Admin Analytics & Report Export
1. Build `AdminDashboard.jsx` using `recharts` to visualize daily visitor traffic and department distribution.
2. Build `VisitorLogs.jsx` with search, date-range filters, and CSV/PDF export functionality.
3. Build `ManageUsers.jsx` for staff onboarding and blacklist management.

---

## 8. Edge Cases & Security Considerations
* **Single-Use QR Enforcement:** Once a visitor checks out (`CHECKED_OUT`), scanning the same QR code again must trigger an "Invalid / Expired Pass" warning at the gate.
* **Blacklist Check:** Automatically block registration if the visitor's phone number or ID number exists in the `Blacklist` collection.
* **Offline/Manual Fallback:** Allow Security to search by `passId` or phone number manually in `GateDashboard.jsx` in case a visitor's phone screen is cracked or camera fails to scan.