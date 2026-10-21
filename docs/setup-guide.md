# Setup guide

## 1. Install Node dependencies

From the repository root:

```bash
npm install
```

## 2. Configure environment files

```bash
copy server\.env.example server\.env
copy client\.env.example client\.env
copy ml-service\.env.example ml-service\.env
```

Required values:

| Variable | Where | Purpose |
| --- | --- | --- |
| `MONGODB_URI` | `server/.env` | MongoDB connection |
| `JWT_SECRET` | `server/.env` | Auth signing secret (≥16 chars) |
| `FRONTEND_URL` | `server/.env` | CORS origin (default `http://localhost:5173`) |
| `ML_SERVICE_URL` | `server/.env` | FastAPI base URL |
| `GOOGLE_MAPS_API_KEY` | server/client `.env` | Optional until maps work begins |
| `VITE_API_BASE_URL` | `client/.env` | Frontend API base |

## 3. Install Python dependencies

```bash
cd ml-service
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
cd ..
```

## 4. Start MongoDB

Ensure MongoDB is running locally, or point `MONGODB_URI` at Atlas.

If the Windows MongoDB service cannot be started without elevation, run `mongod` manually with a local `--dbpath`.

## 5. Seed initial system admin

```bash
$env:SEED_ADMIN_EMAIL="admin@lgu.edu.pk"
$env:SEED_ADMIN_PASSWORD="change-me-now-please"
$env:SEED_ADMIN_NAME="System Administrator"
npm run seed:admin -w server
```

The seed script never embeds a permanent production password.

## 6. Run services

```bash
npm run dev
```

Or separately:

```bash
npm run dev:server
npm run dev:client
npm run dev:ml
```

## 7. Verify

- Frontend: http://localhost:5173
- API health: http://localhost:4000/api/health
- ML health: http://localhost:8000/health
- Auth tests: `npm run test -w server`
