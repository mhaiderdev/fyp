# Architecture — Phase 1

## System overview

LGU Smart AI Bus Monitoring and Management System uses a client-server architecture with a separate ML service:

```
React (Vite)  --REST-->  Express API  --Mongoose-->  MongoDB
      |                      |
   Socket.IO <---------------+
                             |
                             +--HTTP--> FastAPI ML service
```

## Responsibility boundaries

| Layer | Owns | Does not own |
| --- | --- | --- |
| Client | UI, routing, API/Socket consumers | Business rules, secrets, persistence |
| Server | Auth (later), permissions, trip state, fees, MongoDB, Socket.IO fan-out | Model training / raw ML inference internals |
| ML service | ETA inference and model evaluation | User accounts, payments, trip assignment |

The Express backend is the source of truth for permissions, trip states, capacity, fee eligibility, and critical business decisions.

## Phase 1–2 foundation

- Environment validation at API startup
- Health endpoint that reports MongoDB, ML reachability, and Maps key presence
- Socket.IO bootstrap without authorized tracking channels yet
- UI shell with reusable components and honest unavailable states
- Cookie-based JWT sessions, CSRF, RBAC permission matrix, audit logging

## Next phases (not implemented yet)

Transport entities, live tracking, ETA models, analytics, fees, chatbot, and end-to-end audit.
