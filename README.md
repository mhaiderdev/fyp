# LGU Smart AI Bus Monitoring and Management System

University Final Year Project for Lahore Garrison University (LGU). Full-stack transport management: buses, drivers, routes, schedules, trips, live browser GPS tracking, route deviation, AI/heuristic ETA, analytics, fees, QR boarding, notifications, and FAQ assistant.

## Stack

| Layer | Technology |
| --- | --- |
| Frontend | React, Vite, TypeScript, Tailwind CSS, Socket.IO client, Recharts |
| Backend | Node.js, Express, MongoDB, Mongoose, Socket.IO |
| ML | Python FastAPI (ETA; sklearn when installed, heuristic fallback otherwise) |

## Quick start

```bash
npm install
copy server\.env.example server\.env
copy client\.env.example client\.env
copy ml-service\.env.example ml-service\.env

cd ml-service
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
cd ..

# Start MongoDB, then:
npm run seed:demo -w server
npm run dev
```

- Frontend: http://localhost:5173
- API: http://localhost:4000/api/health
- ML: http://localhost:8000/health

## Demo accounts (after `seed:demo`)

| Role | Email | Password |
| --- | --- | --- |
| Admin | admin@lgu.edu.pk | change-me-now-please |
| Manager | manager@lgu.edu.pk | ManagerPass12! |
| Driver | driver@lgu.edu.pk | DriverPass12! |
| Student | student@lgu.edu.pk | StudentPass12! |

Change passwords after first login. Demo route geometry is synthetic (Lahore-area coordinates), not official LGU GIS.

## What is included

- **Auth / RBAC** — HttpOnly cookies, CSRF, roles, provisioning, audit log
- **Transport** — buses, routes/stops, drivers, trip state machine, conflict checks
- **Live tracking** — browser Geolocation, Socket.IO, stale GPS, route deviation
- **ETA** — ML service + Express fallback; labels model vs heuristic/fallback
- **Analytics** — KPIs from DB, charts, CSV export, metric definitions
- **Fees / boarding** — fee records, eligibility policy, QR tokens, capacity checks, checklist
- **Notifications / chatbot** — event alerts + FAQ/live retrieval assistant (no fake LLM)

## Optional Google Maps

Set `VITE_GOOGLE_MAPS_API_KEY` / `GOOGLE_MAPS_API_KEY`. Without it, live tracking still shows real coordinates and honest “map not configured” messaging.

## Scripts

```bash
npm run seed:demo -w server
npm run test -w server
npm run lint
```

## Docs

See `/docs` for architecture, business rules, API notes, setup, and `final-audit.md`.

## Train ETA model

```bash
cd ml-service
.\.venv\Scripts\python -c "from app.services.eta_model import train_and_select; print(train_and_select()['selected'])"
# or POST http://localhost:8000/train
```

Selected model metrics are exposed at `GET http://localhost:8000/evaluation`.
