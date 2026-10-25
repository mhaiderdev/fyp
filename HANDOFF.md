# Handoff — LGU Smart AI Bus (run locally + ngrok)

Give this file to your teammate / paste into Cursor:

> Read `HANDOFF.md` and set up this repo so I can run it locally and expose it with ngrok for phone GPS testing. Follow every step. Do not skip MongoDB, `.env`, seed, or CORS updates after ngrok starts.

Repo: https://github.com/mhaiderdev/fyp.git

---

## What this project is

Monorepo FYP: React client + Express API + MongoDB + FastAPI ETA ML.

| Service | Port |
| --- | --- |
| Frontend (Vite) | 5173 |
| API (Express) | 4000 |
| ML (FastAPI) | 8000 |
| MongoDB | 27017 |

---

## Prerequisites (Windows)

- Node.js 18+
- MongoDB running locally (`MongoDB` Windows service, or `mongod`)
- Python 3.10+ (for ML)
- Git
- ngrok account + CLI: https://ngrok.com/download (run `ngrok config add-authtoken <token>` once)

---

## 1) Clone and install

```powershell
git clone https://github.com/mhaiderdev/fyp.git
cd fyp
npm install
```

ML venv:

```powershell
cd ml-service
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
cd ..
```

Optional ETA train (if model missing):

```powershell
cd ml-service
.\.venv\Scripts\python -c "from app.services.eta_model import train_and_select; print(train_and_select()['selected'])"
cd ..
```

---

## 2) Create env files (not in git)

```powershell
copy server\.env.example server\.env
copy client\.env.example client\.env
copy ml-service\.env.example ml-service\.env
```

### Recommended `client/.env` (works with Vite proxy + ngrok)

```env
VITE_API_BASE_URL=/api
VITE_SOCKET_URL=
VITE_GOOGLE_MAPS_API_KEY=
VITE_APP_NAME=LGU Smart AI Bus
```

Empty `VITE_SOCKET_URL` → client uses `window.location.origin` (needed for ngrok).

### `server/.env` (start with localhost; update after ngrok)

```env
NODE_ENV=development
PORT=4000
FRONTEND_URL=http://localhost:5173
MONGODB_URI=mongodb://127.0.0.1:27017/lgu_smart_ai_bus
JWT_SECRET=replace-with-a-long-random-secret
ML_SERVICE_URL=http://localhost:8000
SOCKET_PATH=/socket.io
SOCKET_CORS_ORIGIN=http://localhost:5173
```

Vite already proxies `/api` and `/socket.io` to port 4000 and allows tunnel hosts (`allowedHosts: true`).

---

## 3) Seed demo data

```powershell
npm run seed:demo -w server
```

This creates users, bus, route (4 campus stops), and resets `DEMO-TRIP-1` to **SCHEDULED**.

### Demo logins

| Role | Email | Password |
| --- | --- | --- |
| Driver | driver@lgu.edu.pk | DriverPass12! |
| Student | student@lgu.edu.pk | StudentPass12! |
| Manager | manager@lgu.edu.pk | ManagerPass12! |
| Admin | admin@lgu.edu.pk | change-me-now-please |

---

## 4) Run the app

```powershell
npm run dev
```

Or separate terminals:

```powershell
npm run dev -w client
npm run dev -w server
npm run dev --prefix ml-service
```

Checks:

- http://localhost:5173
- http://localhost:4000/api/health
- http://localhost:8000/health

---

## 5) Phone / friend testing with ngrok (HTTPS required for GPS)

Browsers block GPS on plain `http://192.168.x.x`. Use ngrok HTTPS.

### Start tunnel

```powershell
ngrok http 5173
```

Copy the `https://....ngrok-free.dev` (or `.ngrok-free.app`) URL.

### Update CORS to that URL

In `server/.env`:

```env
FRONTEND_URL=https://YOUR-NGROK-URL
SOCKET_CORS_ORIGIN=https://YOUR-NGROK-URL
```

Restart the **server** (or full `npm run dev`) so env reloads.

### Share the link

- Driver phone: open ngrok HTTPS URL → login driver → **My trips** → **Start trip** → **Allow location**
- Student (friend anywhere): same URL → login student → **Live map**
- If ngrok shows a warning page → **Visit Site**

### Important ngrok notes

- PC must stay on with `npm run dev` + `ngrok` running
- Free ngrok URL **changes** every restart → update `server/.env` again
- Do **not** commit real ngrok URLs or secrets
- After testing, you may set `FRONTEND_URL` / `SOCKET_CORS_ORIGIN` back to `http://localhost:5173`

---

## 6) Reset demo trip after Complete

If `DEMO-TRIP-1` is COMPLETED:

```powershell
npm run seed:demo -w server
```

Then refresh driver **My trips** → **Start trip** again.

---

## 7) What students see on Live map

- Live bus marker
- LIVE / STALE
- Scheduled depart / arrive
- Live ETA to last stop
- Last GPS update time

---

## Cursor agent prompt (copy-paste)

```
You are setting up the LGU Smart AI Bus repo from HANDOFF.md.

1. Confirm Node, MongoDB, Python, ngrok are available.
2. npm install; create .env files from examples using the recommended client/.env (VITE_API_BASE_URL=/api, empty VITE_SOCKET_URL).
3. Create ml-service venv and pip install -r requirements.txt.
4. Run npm run seed:demo -w server.
5. Start npm run dev (client+server+ml).
6. Start ngrok http 5173, read the public HTTPS URL.
7. Set server/.env FRONTEND_URL and SOCKET_CORS_ORIGIN to that HTTPS URL, restart server.
8. Reply with: local URLs, ngrok HTTPS URL, demo logins, and how to test driver GPS + student Live map.
```

---

## Troubleshooting

| Problem | Fix |
| --- | --- |
| Login AUTH_FAILED | `npm run seed:demo -w server` |
| Live map empty | Driver must Start trip + GPS sending |
| Phone GPS denied | Must use **HTTPS** ngrok URL, not LAN IP |
| Vite “host is not allowed” | `client/vite.config.ts` should have `server.allowedHosts: true` |
| CORS / cookie login fails on ngrok | `FRONTEND_URL` + `SOCKET_CORS_ORIGIN` must match exact ngrok HTTPS origin; restart server |
| Port in use | Stop old Node processes on 5173/4000/8000 |
