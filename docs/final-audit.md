# Phase 9 final audit notes

Date: 2026-10-14

## End-to-end scenario coverage

| Scenario | Status | Notes |
| --- | --- | --- |
| A Transport setup | Covered | Users, buses, routes/stops, driver profiles, trip scheduling, overlap rejection |
| B Live trip | Covered | Driver start + browser GPS + Socket.IO + stale flag + deviation incidents + complete |
| C ETA | Covered | Express feature build → ML `/predict-eta` or documented fallback; UI shows source/status |
| D Fees/boarding | Covered | Manual fees, own-fee view, boarding tokens, verify, capacity, duplicate rejection |
| E Analytics | Covered | DB KPIs, charts, authenticated CSV export, metric definitions |

## Security checks addressed

- Cookie HttpOnly auth + CSRF on mutating routes
- Role/permission middleware on APIs (not UI-only)
- Generic login failures; disabled accounts rejected
- Socket.IO auth via cookie; fleet/trip room authorization
- Zod validation on inputs; Mongoose enums/ranges
- No password hashes returned; secrets in `.env` only
- Login rate limiting enabled
- CORS locked to `FRONTEND_URL` with credentials

## Known honest limitations

- Google Maps requires `VITE_GOOGLE_MAPS_API_KEY` (otherwise coordinates list + config message)
- Online payment gateway not configured (manual fee management labeled)
- External LLM RAG not configured (FAQ + authenticated live retrieval fallback)
- ETA model uses synthetic development data until real LGU datasets are supplied
- Separate Recovery partition was removed when reclaiming disk space after Ubuntu deletion

## Automated tests

- `npm run test -w server` — auth + transport lifecycle
- `pytest` in `ml-service` — train/predict smoke (when sklearn installed)

## Credentials you must supply

1. MongoDB URI (local/Atlas)
2. JWT secret
3. Optional Google Maps JS API key
4. Optional LLM key only if replacing FAQ fallback later
