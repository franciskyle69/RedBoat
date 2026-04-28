# WebProj

Full-stack project with:

- `backend/`: Express + TypeScript API (MongoDB, JWT, Stripe, Google OAuth, reCAPTCHA, email)
- `frontend/`: Vite + React web client

## Prerequisites

- Node.js (recommended: **18+**)
- npm (comes with Node)
- MongoDB connection string (Atlas or local)

## Quick start (development)

Open **two** terminals.

### 1) Backend (API)

```powershell
cd backend
npm install
```

Create `backend/.env` (do **not** commit it). Example:

```env
# Server
PORT=5000

# Database
MONGO_URI=mongodb://localhost:27017/redboat

# CORS (frontend dev server)
CLIENT_ORIGIN=http://localhost:5173

# JWT
JWT_SECRET=replace_me
JWT_EXPIRES_IN=7d

# Email (Gmail SMTP via App Password)
EMAIL_USER=replace_me
EMAIL_PASS=replace_me

# Google OAuth
GOOGLE_CLIENT_ID=replace_me
GOOGLE_CLIENT_SECRET=replace_me

# reCAPTCHA (server-side secret)
RECAPTCHA_SECRET_KEY=replace_me

# Stripe (server-side)
STRIPE_SECRET_KEY=replace_me
STRIPE_WEBHOOK_SECRET=replace_me

# Cloudinary (if used for uploads)
CLOUDINARY_CLOUD_NAME=replace_me
CLOUDINARY_API_KEY=replace_me
CLOUDINARY_API_SECRET=replace_me
```

Run the API:

```powershell
npm run dev
```

API will start on `http://localhost:5000` (unless you changed `PORT`).

Optional seed script (if you need test accounts):

```powershell
npm run seed:test
```

### 2) Frontend (web)

```powershell
cd ..\frontend
npm install
```

Create `frontend/.env` (do **not** commit it). Example:

```env
VITE_API_URL=http://localhost:5000
VITE_GOOGLE_CLIENT_ID=replace_me
VITE_RECAPTCHA_SITE_KEY=replace_me
VITE_STRIPE_PUBLISHABLE_KEY=replace_me
```

Run the web app:

```powershell
npm run dev
```

Vite will serve on `http://localhost:5173` by default.

## Production build (optional)

### Backend

```powershell
cd backend
npm run build
npm start
```

### Frontend

```powershell
cd frontend
npm run build
npm run preview
```

## Notes / troubleshooting

- **CORS**: If requests fail with CORS/cookie issues, ensure:
  - `backend/.env` has `CLIENT_ORIGIN=http://localhost:5173`
  - Your frontend is actually running on that origin/port
- **MongoDB**: The backend requires `MONGO_URI` to be set. If the server starts but immediately errors, check the connection string and network access.
- **Stripe webhooks**: The backend registers a webhook endpoint at `POST /payments/webhook` and expects the raw request body.

## Security note (important)

Environment files often contain **secrets** (DB passwords, JWT secret, Stripe keys, email app passwords).

- Keep `backend/.env` and `frontend/.env` **local only**
- Add `.env` to `.gitignore` (already recommended)
- If any secrets were ever committed or shared, **rotate them immediately**

