# PC4U.

Minimal custom PC builder with deterministic compatibility checks, AI build review, saved rigs, community pre-builts, and order history.

## Tech Stack

- **Frontend:** React, Vite, Tailwind CSS, React Router
- **Backend:** Node.js, Express, MongoDB, Mongoose, JWT Auth, Helmet, Express Rate Limit
- **AI Review:** Google Gemini (`@google/genai`)

## Local Setup

### 1. Backend (`server/`)

```bash
cd server
npm install
cp .env.example .env
# Fill in MONGODB_URI, JWT_SECRET, GEMINI_API_KEY, and optional PORT / NODE_ENV / CLIENT_URL
npm run dev
```

Required / supported variables in `server/.env`:
- `PORT`
- `NODE_ENV`
- `CLIENT_URL`
- `MONGODB_URI`
- `JWT_SECRET`
- `GEMINI_API_KEY`
- `GEMINI_MODEL`

### 2. Frontend (`client/`)

```bash
cd client
npm install
npm run dev
```

Optional `client/.env` variables: see `client/.env.example`.
