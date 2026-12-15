# SentinelRisk — Intelligent Supplier Due Diligence & Risk Assessment System

## Tech Stack
- **Frontend:** React, Vite, Tailwind CSS, Lucide Icons, Axios, React Router
- **Backend:** Node.js, Express.js, JWT, bcryptjs, Multer, Helmet
- **Database:** MongoDB (Mongoose) — connects to `MONGODB_URI` in `backend/.env` or automatically falls back to a persistent embedded WiredTiger MongoDB instance (`backend/data/db`) if local MongoDB is not running.

## Quick Start (2 Terminals)

### 1. Start the Backend API (Terminal 1)
```powershell
npm.cmd run dev:backend
```
- API runs at: `http://localhost:5050`
- Health check: `http://localhost:5050/api/health`
- On first startup with an empty database, initial accounts and sample suppliers are seeded automatically.

### 2. Start the Frontend App (Terminal 2)
```powershell
npm.cmd run dev:frontend
```
- Open in browser: `http://localhost:5173`

## Demo Credentials
- **Administrator:** `admin@sentinelrisk.io` / `Admin@123`
- **Procurement Manager:** `manager@sentinelrisk.io` / `Manager@123`

## Useful Commands
- Run backend tests (unit + full API integration): `npm.cmd run test:backend`
- Build frontend for production: `npm.cmd run build:frontend`
- Re-seed database (when using external MongoDB): `npm.cmd run seed`
