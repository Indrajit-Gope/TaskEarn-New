# TaskEarn — Micro-Task & Freelancing Marketplace

**Work • Complete Tasks • Earn Money**

TaskEarn is a full-stack micro-task and freelancing marketplace built with React, TypeScript, Tailwind CSS, Express, and SQLite (with atomic transactions, role-based access control, scrypt password hashing, and HMAC-signed session tokens).

---

## Key Features

- **Three Role Workspaces + Admin Moderation**:
  - **Worker**: Browse & filter tasks, apply (with duplicate prevention), upload image/document proof, track applications, manage wallet & UPI/Bank withdrawal requests, referral rewards, verified client reviews, and support tickets.
  - **Client**: Fund wallet (Demo Wallet simulated mode enabled by default), draft/publish/pause/edit/cancel tasks with automatic budget reservation & refunds, accept/reject applicants, approve/reject submitted work with automatic commission settlement, and rate workers.
  - **Owner / Super Admin**: Full platform control center with real-time database metrics, daily revenue charts, user & admin management, task moderation, withdrawal payout processing & reference tracking, configurable commission & minimum withdrawal thresholds, categories/FAQs/announcements CMS, CSV ledger exports, and immutable audit logs.
- **Security & Financial Integrity**:
  - Salted `scrypt` password hashing (`crypto.scryptSync` + `crypto.timingSafeEqual`).
  - HMAC-SHA256 signed Bearer tokens held strictly in memory on the client.
  - Public registration blocked from assigning `admin` or `owner` roles (`403 Forbidden`).
  - First-run Owner bootstrap route locks permanently once claimed (and optionally requires `TASK_EARN_OWNER_PASSCODE`).
  - Atomic database transactions (`db.transaction`) with SQL `CHECK` constraints preventing negative balances, duplicate credits, duplicate applications, duplicate submissions, and duplicate referrals.
  - Confined file uploads (`/api/uploads`) with MIME allowlist and 5 MB limit.
- **Localization & Themes**:
  - English & Bengali (`EN` / `বাংলা`) language support.
  - Light & Dark mode persisted preferences.

---

## Local Development

```bash
npm install
npm run dev
```

The Express + Vite server runs on `http://localhost:3000`.

### Production Build & Start

```bash
npm run build
npm start
```

---

## Environment Variables (`.env`)

Copy `.env.example` to `.env` and configure any optional external providers:

- `SESSION_SECRET`: Server signing key for session tokens (falls back to a per-process random 256-bit key in dev).
- `TASK_EARN_OWNER_PASSCODE`: Optional server passcode required to claim the initial Owner account. If unset, the first-run Owner setup tab on `/auth` lets you claim the Owner account once and locks itself immediately.
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`: Optional live payment gateway credentials. Real payment gateways stay disabled until configured and explicitly enabled by the Owner.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`: Optional email verification & password-reset mail relay.
- `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`: Optional SMS OTP delivery credentials.

---

## Deployment Notes (GitHub & Host)

1. Push the repository to GitHub (`.gitignore` excludes `.env`, `node_modules/`, `dist/`, `data/`, and `uploads/`).
2. Because TaskEarn runs a persistent Express server (`server.ts`) with SQLite (`data/taskearn.db`), deploy to a Node-capable container host (such as Cloud Run, Railway, Render, or a VPS with persistent disk) using `npm run build` and `npm start` on port `3000`.
3. If deploying to a serverless frontend platform like Vercel without a persistent disk, point the database layer to a hosted PostgreSQL/Firestore database before deploying.
