# TripPlanner

TripPlanner is an AI-powered trip-planning app. It combines a Next.js web
client with a FastAPI backend that generates itineraries, keeps trip context
and conversation history, and can look up destination photos.

## Features

- Account registration, login, and authenticated conversations
- AI-generated, day-by-day trip plans with budgets and transport options
- Streaming chat responses
- Saved conversation history and trip context, plus saved itinerary cards that remain available after chat deletion
- Destination photos from Unsplash, with photographer attribution
- Light and dark themes

## Tech stack

- **Frontend:** Next.js, React, Tailwind CSS, Sonner
- **Backend:** FastAPI, Google ADK, SQLAlchemy async, Alembic
- **Trip research:** Tavily
- **Destination photography:** Unsplash API
- **Local database:** SQLite

## Project layout

```text
TripPlanner/
├── backend/
│   ├── app/                 # FastAPI app, auth, trip agent and schemas
│   ├── migrations/          # Alembic migrations
│   ├── tests/               # Backend tests
│   ├── .env.example         # Backend environment variable template
│   ├── main.py              # Uvicorn entry point
│   └── requirements.txt
├── frontend/
│   ├── app/                 # Next.js routes and global styles
│   ├── components/          # Chat, sidebar, auth and trip UI
│   └── package.json
├── .gitignore
└── README.md
```

## Requirements

- Python 3.10 or later (Python 3.11 recommended)
- Node.js 20.9 or later and npm
- Google API key for the configured Gemini model
- Tavily API key for trip research
- Unsplash Access Key for destination photos (optional)

## Local setup

Run the backend and frontend in separate terminals.

### 1. Configure the backend

From the repository root, create a virtual environment and install dependencies:

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
Copy-Item .env.example .env
```

Edit `backend/.env` and set at least:

```dotenv
GOOGLE_API_KEY=your_google_api_key
TAVILY_API_KEY=your_tavily_api_key
JWT_SECRET_KEY=your_long_random_secret
```

For destination photos, also set:

```dotenv
UNSPLASH_ACCESS_KEY=your_unsplash_access_key
```

The Unsplash Secret Key is not used by this app. Keep all keys private and do
not commit `.env`.

Start the API from the `backend` directory:

```powershell
python -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

The API is available at `http://127.0.0.1:8000`; interactive API docs are at
`http://127.0.0.1:8000/docs`. If port 8000 is occupied, choose another port and
use that same port in the frontend API URL.

On startup, the backend validates required configuration, prepares its ADK
session tables, and applies Alembic migrations.

### 2. Configure and run the frontend

In another terminal:

```powershell
cd frontend
npm ci
```

Create `frontend/.env.local` with the backend URL:

```dotenv
NEXT_PUBLIC_API_URL=http://127.0.0.1:8000
```

Then start Next.js:

```powershell
npm run dev
```

Open `http://localhost:3000`.

## Configuration

Backend settings are loaded from `backend/.env` or the hosting environment:

| Variable | Required | Purpose |
| --- | --- | --- |
| `GOOGLE_API_KEY` | Yes | Google Gemini model access |
| `TAVILY_API_KEY` | Yes | Current travel and destination research |
| `JWT_SECRET_KEY` | Yes | Signing and validating authentication tokens |
| `JWT_ALGORITHM` | No | JWT signing algorithm; defaults to `HS256` |
| `JWT_ISSUER` | No | Expected token issuer |
| `JWT_AUDIENCE` | No | Expected token audience |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | No | Token lifetime |
| `UNSPLASH_ACCESS_KEY` | No | Destination photo lookup |
| `CORS_ORIGINS` | No | Comma-separated allowed browser origins |
| `DATABASE_URL` | No | SQLAlchemy async database URL |

The frontend reads `NEXT_PUBLIC_API_URL` at build time. It must contain only
the public backend base URL—never put API keys or other secrets in a
`NEXT_PUBLIC_` variable.

Without `DATABASE_URL`, the backend creates `backend/trip_planner.db` using
SQLite. This is suitable for local development. Production deployments should
use durable database storage; when switching to PostgreSQL, configure a
compatible async database driver and URL.

## Checks

Backend tests:

```powershell
cd backend
python -m pytest -q
```

Frontend lint, tests, and production build:

```powershell
cd frontend
npm run lint
npm test
npm run build
```

## Deployment

The workspace currently has a Git repository inside `frontend`, while the
project root itself is not a Git repository. For a monorepo deployment, create
or use a Git repository at the project root and push both `frontend` and
`backend`; otherwise the backend will not be available to the deployment
platform.

### Frontend on Vercel

1. Import the repository into Vercel.
2. Set the project **Root Directory** to `frontend`.
3. Set `NEXT_PUBLIC_API_URL=https://tripagent-3b5x.onrender.com`.
4. Deploy. Redeploy after changing this variable.

### FastAPI backend

Deploy `backend` as a persistent ASGI web service on a Python hosting provider
(for example, Render, Railway, or Fly.io). Configure:

- **Root directory:** `backend`
- **Install command:** `pip install -r requirements.txt`
- **Start command:** `uvicorn main:app --host 0.0.0.0 --port $PORT`
- All required backend environment variables from the table above
- `CORS_ORIGINS=https://trip-agentic.vercel.app`
- A durable production database in `DATABASE_URL`

Do not rely on an ephemeral host filesystem for SQLite in production: local
database files may be lost on redeploy or instance replacement. Streaming
responses also require a backend host that supports long-lived HTTP responses.

## Security

- Never commit `.env`, `.env.local`, database files, or credentials.
- Keep provider keys and the JWT secret on the backend only.
- Use a unique, strong `JWT_SECRET_KEY` in each deployed environment.
- Restrict `CORS_ORIGINS` to the frontend origins you control.

