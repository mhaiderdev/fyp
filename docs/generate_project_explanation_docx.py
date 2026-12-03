"""Generate a panel-ready Word explanation of the LGU Smart AI Bus FYP from the repo layout."""
from __future__ import annotations

from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Inches, Pt

OUT = Path(__file__).resolve().parent / "LGU_Smart_AI_Bus_Project_Explanation_Panel.docx"


def h(doc: Document, text: str, level: int = 1) -> None:
    doc.add_heading(text, level=level)


def p(doc: Document, text: str, bold: bool = False) -> None:
    para = doc.add_paragraph()
    run = para.add_run(text)
    run.bold = bold
    run.font.size = Pt(11)


def bullets(doc: Document, items: list[str]) -> None:
    for item in items:
        doc.add_paragraph(item, style="List Bullet")


def main() -> None:
    doc = Document()
    section = doc.sections[0]
    section.top_margin = Inches(0.9)
    section.bottom_margin = Inches(0.9)
    section.left_margin = Inches(1)
    section.right_margin = Inches(1)

    title = doc.add_paragraph()
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = title.add_run("LGU Smart AI Bus Monitoring and Management System")
    r.bold = True
    r.font.size = Pt(18)

    sub = doc.add_paragraph()
    sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
    s = sub.add_run(
        "Final Year Project — Project Explanation Guide for Panel Viva\n"
        "Based on the actual repository structure and source files"
    )
    s.font.size = Pt(11)

    p(
        doc,
        "This document explains what the project is, where each major piece lives in the codebase, "
        "how MERN is used, how live maps / GPS / ETA / routes / chatbot work, and what you should "
        "be ready to answer in front of the evaluation panel.",
    )

    # ------------------------------------------------------------------
    h(doc, "1. Project overview (one-minute pitch)")
    p(
        doc,
        "LGU Smart AI Bus is a university transport platform for Lahore Garrison University. "
        "It lets admins manage buses, routes, drivers, trips, fees, and analytics; lets drivers "
        "start trips, share live GPS, and show boarding QR codes; and lets students pay/apply for "
        "fees, generate boarding passes, scan trip QR, track their bus on a map, see ETA to their "
        "registered stop, get notifications, and ask a role-scoped assistant questions in English.",
    )
    bullets(
        doc,
        [
            "Problem: campus bus information is scattered; students need live location, fees, and boarding in one place.",
            "Solution: full-stack web system with real-time GPS (Socket.IO), MongoDB as source of truth, and an ETA microservice.",
            "Users / roles: SYSTEM_ADMIN, TRANSPORT_MANAGER, DRIVER, STUDENT_STAFF (see server/src/types/roles.ts).",
        ],
    )

    # ------------------------------------------------------------------
    h(doc, "2. What is MERN here? How each letter is used")
    bullets(
        doc,
        [
            "M — MongoDB: all persistent data (users, buses, routes, stops, trips, fees, boarding, locations, notifications). Connected in server/src/config/database.ts via Mongoose (MONGODB_URI).",
            "E — Express: HTTP API in server/src/app.ts. Routes under /api/* for auth, transport, tracking, fees, analytics, notifications/chat, WhatsApp.",
            "R — React: SPA in client/ (Vite + TypeScript + Tailwind). Pages, maps, QR, charts. Entry: client/src/main.tsx → App.tsx → AppRouter.tsx.",
            "N — Node.js: runtime for the Express server (server/src/index.ts). npm workspaces at repo root run client + server together.",
        ],
    )
    p(
        doc,
        "Extra (beyond classic MERN): Python FastAPI ML service for ETA (ml-service/), Socket.IO for live updates, "
        "Leaflet/OpenStreetMap for maps, optional WhatsApp gateway (Baileys).",
        bold=False,
    )

    # ------------------------------------------------------------------
    h(doc, "3. Repository map — where everything lives")

    h(doc, "3.1 Top-level folders", level=2)
    bullets(
        doc,
        [
            "client/ — Frontend (React + Vite). Browser UI only; talks to API via fetch + Socket.IO client.",
            "server/ — Backend (Node + Express + Mongoose + Socket.IO). Business logic and database access.",
            "ml-service/ — Separate Python FastAPI service for ETA model train/predict (port 8000).",
            "docs/ — Architecture notes, API docs, business rules, this explanation document.",
            "Root package.json — npm workspaces; npm run dev starts client + server + ml together.",
        ],
    )

    h(doc, "3.2 Frontend (client/) — important files", level=2)
    bullets(
        doc,
        [
            "client/src/main.tsx, App.tsx — React bootstrap.",
            "client/src/routes/AppRouter.tsx — All pages and role-protected routes (login, buses, routes, trips, live, fees, boarding, chat, etc.).",
            "client/src/layouts/AppLayout.tsx — Shell/nav for signed-in users.",
            "client/src/context/AuthContext.tsx — Login session state.",
            "client/src/context/DriverTrackingContext.tsx — Driver GPS watch + optional simulation; posts locations to API.",
            "client/src/services/apiClient.ts, transportApi.ts, authService.ts — HTTP calls to Express.",
            "client/src/components/maps/LiveMap.tsx — Leaflet map (OpenStreetMap tiles), bus/stop/student markers, route polyline.",
            "client/src/pages/LiveTrackingPage.tsx — Live tracking UI (loads trip/GPS + Socket updates).",
            "client/src/pages/DriverTripPage.tsx — Driver trips, start/stop, QR, alerts.",
            "client/src/pages/BoardingPage.tsx — Student boarding pass + QR scan.",
            "client/src/pages/FeesPages.tsx — Fees (admin + student), drivers admin UI, chatbot page, notifications, settings, trip detail.",
            "client/src/pages/BusesPage.tsx, RoutesPage.tsx, TripsPage.tsx, UsersPage.tsx, AnalyticsPage.tsx — Admin management screens.",
            "client/src/utils/qrToken.ts, decodeQrFromImage.ts — QR payload helpers / image decode.",
        ],
    )

    h(doc, "3.3 Backend (server/) — important folders", level=2)
    bullets(
        doc,
        [
            "server/src/index.ts — Starts HTTP server, connects MongoDB, attaches Socket.IO, cron-like intervals (trip expiry, pass validity).",
            "server/src/app.ts — Express app: helmet, CORS, cookies, mounts all /api routers.",
            "server/src/config/env.ts, database.ts — Environment + Mongo connection.",
            "server/src/routes/*.ts — HTTP endpoint definitions (auth, transport, tracking, fees, analytics, notifications/chat, WhatsApp).",
            "server/src/controllers/*.ts — Thin HTTP handlers where used (e.g. auth, health).",
            "server/src/services/*.ts — Core business logic (trips, boarding, fees, tracking, ETA bridge, chatbot, campus, WhatsApp, analytics).",
            "server/src/models/*.ts — Mongoose schemas = MongoDB collections.",
            "server/src/middleware/authMiddleware.ts, errorHandler.ts — JWT/cookies/CSRF/roles + errors.",
            "server/src/sockets/index.ts — Authenticated Socket.IO rooms (fleet, trip:*, driver:*).",
            "server/src/data/lguRoutes.ts — Official LGU route stop-name lists (dataset for seeding).",
            "server/src/data/stopCoordinates.ts — Landmark lat/lng for those stop names (Lahore / LGU area).",
            "server/src/scripts/seedAdmin.ts, seedDemo.ts, seedLguRoutes.ts — Database seed scripts.",
            "server/src/utils/geo.ts — Haversine distance, polyline projection, remaining distance along route.",
            "server/src/types/roles.ts — Roles and RBAC permissions.",
            "server/src/tests/*.ts — Vitest API tests.",
        ],
    )

    h(doc, "3.4 ML service (ml-service/)", level=2)
    bullets(
        doc,
        [
            "ml-service/app/main.py — FastAPI app: POST /predict-eta, POST /train, GET /evaluation, /model-info, /health.",
            "ml-service/app/services/eta_model.py — Synthetic dataset generation, train/select Random Forest vs Linear Regression, joblib model load/predict.",
            "ml-service/models/eta_model.joblib + eta_model_meta.json — Saved model + metrics (selected: random_forest on synthetic data).",
            "Express calls this via ML_SERVICE_URL (see server/src/services/etaService.ts). If ML is down, Express uses a distance/speed fallback.",
        ],
    )

    # ------------------------------------------------------------------
    h(doc, "4. Where data is stored (MongoDB collections / models)")
    p(
        doc,
        "Database: MongoDB. ODM: Mongoose. Connection string: MONGODB_URI in server/.env. "
        "Models live in server/src/models/.",
    )
    bullets(
        doc,
        [
            "User — accounts (name, email, hashed password, role, status, universityId, etc.).",
            "StudentStaffProfile — student boarding profile (route, selected stop, phone, pass validity, boarding card status).",
            "DriverProfile — driver license, phone, CNIC, assigned route, bus, emergency contact.",
            "Bus — fleet (code, registration/plate, capacity, status).",
            "Route — route code/name, fare, active flag, geometry polyline (lat/lng points).",
            "Stop — stop name, sequence, lat/lng, linked routeId.",
            "Trip — scheduled/in-progress/completed trip; driver, bus, route; lastLocation; passengerCount; liveEndsAt.",
            "LocationUpdate — historical GPS points for a trip.",
            "StudentLiveLocation — student’s live GPS when sharing location.",
            "FeeRecord — challan/voucher period, amount, status (PENDING/PAID/OVERDUE), dates.",
            "BoardingRecord / BoardingToken — boarding scans and QR tokens (scanCount, lastScanAt, eligibility).",
            "Notification — in-app alerts (boarding accepted, fees, etc.).",
            "DeviationIncident — off-route incidents (logic present; deviation flag currently gated in tracking).",
            "AuditLog, SystemConfig — audit trail and system settings.",
        ],
    )

    # ------------------------------------------------------------------
    h(doc, "5. Express / Node.js — API surface (how frontend talks to backend)")
    bullets(
        doc,
        [
            "Base: http://localhost:4000 (typical). Health: GET /api/health.",
            "/api/auth — login, logout, register, session (HttpOnly cookie JWT + CSRF).",
            "/api/transport — buses, routes, stops, drivers, trips (CRUD / state machine).",
            "/api/tracking — POST driver location, student location, live snapshots; Socket.IO emits updates.",
            "/api fees routes — apply, mark paid, my fees, challans.",
            "/api/analytics — KPIs and charts data.",
            "/api notifications + POST /api/chat — alerts + transport assistant.",
            "/api WhatsApp routes — optional WhatsApp web gateway QR / send.",
        ],
    )
    p(
        doc,
        "Node entry: server/src/index.ts creates HTTP server from Express app, then Socket.IO on the same server. "
        "Dev runner uses tsx watch (TypeScript directly).",
    )

    # ------------------------------------------------------------------
    h(doc, "6. Routes & stops dataset — where stops are added")
    bullets(
        doc,
        [
            "Canonical stop NAMES per LGU route: server/src/data/lguRoutes.ts (array LGU_ROUTES — R-01 … with ordered stop name strings ending at LGU).",
            "Coordinates for those names: server/src/data/stopCoordinates.ts (LANDMARKS map + resolveStopCoordinates). Approx public/OSM-style Lahore landmarks; LGU campus default ≈ 31.466352, 74.443526.",
            "Seed into MongoDB: npm run seed:lgu-routes -w server → server/src/scripts/seedLguRoutes.ts creates Route + Stop documents and route geometry.",
            "Demo seed: npm run seed:demo -w server also creates demo users/buses/trips for testing.",
            "Admin UI can also manage routes via client RoutesPage → transport API (not only seed files).",
            "Honesty for panel: stop coordinates are approximate landmarks for demo/FYP, not official surveyed GIS from the university.",
        ],
    )

    # ------------------------------------------------------------------
    h(doc, "7. Live maps — how they show, where location comes from")

    h(doc, "7.1 Map library", level=2)
    bullets(
        doc,
        [
            "Primary map UI: Leaflet + OpenStreetMap tiles in client/src/components/maps/LiveMap.tsx.",
            "Tiles: https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png — no Google key required for basic map.",
            "Markers: bus (B), stop (S), student (U). Optional route path as polyline. Auto fitBounds once; after user pan/zoom, map does not keep re-zooming.",
            "README also mentions optional Google Maps API key; current LiveMap implementation is Leaflet/OSM.",
        ],
    )

    h(doc, "7.2 Where GPS / location is taken from", level=2)
    bullets(
        doc,
        [
            "Driver: browser Geolocation API (navigator.geolocation.watchPosition / getCurrentPosition) in client/src/context/DriverTrackingContext.tsx while a trip is IN_PROGRESS. Points posted to POST /api/tracking/... (transportApi.postLocation).",
            "Server stores each point in LocationUpdate and updates Trip.lastLocation (server/src/services/trackingService.ts).",
            "Realtime push: Socket.IO emits to rooms (e.g. trip:<id>, fleet) so Live Tracking pages update without refresh (server/src/sockets/index.ts).",
            "Student: can share live location (StudentLiveLocation + POST student-location) so driver/admin maps can show student pin on related trip/route flows.",
            "Simulation mode: driver context can simulate movement for demos when real GPS is hard (status 'simulating').",
            "Stale / throttle: min interval from system settings; stale updates rejected; trip live session can auto-end after ~6 hours.",
        ],
    )

    # ------------------------------------------------------------------
    h(doc, "8. ETA — how it is calculated (files + algorithm)")

    h(doc, "8.1 Express bridge", level=2)
    p(
        doc,
        "File: server/src/services/etaService.ts — function predictForTripStop(tripId, stopId).",
    )
    bullets(
        doc,
        [
            "Load Trip, Stop, Route from MongoDB.",
            "Current position = trip.lastLocation, else first route geometry point, else stop coords.",
            "Compute remaining_distance_m with remainingDistanceAlongRoute() in server/src/utils/geo.ts (nearest polyline index → sum haversine segments to target stop).",
            "Build features: remaining_distance_m, recent_speed_mps, hour_of_day, day_of_week, historical_segment_avg_s.",
            "POST features to ML service {ML_SERVICE_URL}/predict-eta.",
            "If ML fails/timeout: FALLBACK — remainingSeconds = remainingDistanceM / 8 m/s (~29 km/h urban), min 60s. model_id: fallback-distance-speed.",
        ],
    )

    h(doc, "8.2 Geo algorithms (server/src/utils/geo.ts)", level=2)
    bullets(
        doc,
        [
            "Haversine formula — great-circle distance between two lat/lng points (meters).",
            "Project point onto segment — for distance-to-route / off-route checks.",
            "remainingDistanceAlongRoute — approximate remaining path distance along route polyline to target stop.",
        ],
    )

    h(doc, "8.3 ML service algorithm", level=2)
    bullets(
        doc,
        [
            "Train script: ml-service/app/services/eta_model.py → train_and_select().",
            "Dataset: SYNTHETIC development data (not real LGU telemetry) — clearly labeled in eta_model_meta.json.",
            "Features → target remaining_travel_seconds.",
            "Candidates compared: baseline historical avg, Linear Regression, Random Forest Regressor (scikit-learn).",
            "Selected model (per saved meta): Random Forest (~MAE ~2.1 minutes on synthetic holdout).",
            "Artifacts: models/eta_model.joblib + eta_model_meta.json.",
            "Panel line: “We use a supervised regression model for ETA with a documented heuristic fallback when the ML service is unavailable.”",
        ],
    )

    # ------------------------------------------------------------------
    h(doc, "9. Chatbot / Transport Assistant — is it “trained”? How does it work?")
    p(
        doc,
        "Important honesty for viva: the assistant is NOT a fine-tuned ChatGPT/LLM model. "
        "It is a role-scoped live retrieval + FAQ matcher over MongoDB. External LLM RAG is not configured.",
        bold=True,
    )
    bullets(
        doc,
        [
            "API: POST /api/chat in server/src/routes/notificationRoutes.ts → answerChat() in server/src/services/chatbotService.ts.",
            "UI: ChatbotPage in client/src/pages/FeesPages.tsx (English prompts; shows only the latest Q&A).",
            "Admin: live answers for buses, routes/stops, running trips, drivers (with email for admin), fee STATUS COUNTS only — does not dump other students’ PII.",
            "Student: own profile, own fees, own route/stop, own-route running buses + ETA, own-route driver name/phone/bus plate — NO driver email/password; NO other students’ data.",
            "Matching: keyword/regex intent detection (wants()) + small English FAQ list for how-to questions (boarding QR, fees help, tracking help).",
            "Passwords are never returned by the assistant for any role.",
            "If asked “how did you train the chatbot?” answer: “We engineered intents and wired them to authenticated DB queries; we did not train a neural language model for chat.”",
        ],
    )

    # ------------------------------------------------------------------
    h(doc, "10. Other major features & where the logic lives")

    h(doc, "10.1 Auth & security", level=2)
    bullets(
        doc,
        [
            "JWT in HttpOnly cookie, CSRF (csrf-csrf), helmet, rate limiting, CORS, bcrypt password hashes (server authService / password utils / authMiddleware).",
            "RBAC permissions in server/src/types/roles.ts; frontend ProtectedRoute checks roles.",
        ],
    )

    h(doc, "10.2 Trips & boarding QR", level=2)
    bullets(
        doc,
        [
            "Trip lifecycle in server/src/services/tripService.ts (schedule → in progress → complete; notify students on route).",
            "Boarding / QR verify: server/src/services/boardingService.ts; student BoardingPage; driver shows QR on My trips.",
            "Re-scan: increments scan notify without double-counting seat capacity (scanCount / lastScanAt on BoardingRecord).",
            "Socket rooms trip:<id> / driver:<userId> so boarding alerts go to the correct driver, not every driver on same route.",
        ],
    )

    h(doc, "10.3 Fees", level=2)
    bullets(
        doc,
        [
            "server/src/services/feeService.ts + feeRoutes; student My fees vs admin Fees management.",
            "Flow: student applies → challan → admin marks PAID → boarding pass eligibility.",
        ],
    )

    h(doc, "10.4 Notifications & WhatsApp", level=2)
    bullets(
        doc,
        [
            "In-app: notificationService + NotificationsPage.",
            "Optional WhatsApp Web via Baileys (whatsappWebGateway / whatsappService) — admin scans QR once in Settings.",
        ],
    )

    h(doc, "10.5 Analytics", level=2)
    bullets(
        doc,
        [
            "server/src/services/analyticsService.ts + client AnalyticsPage (Recharts).",
            "KPIs from MongoDB aggregates (trips, fees, boarding, etc.).",
        ],
    )

    # ------------------------------------------------------------------
    h(doc, "11. Technologies checklist (say these in viva)")
    bullets(
        doc,
        [
            "Frontend: React 19, TypeScript, Vite, Tailwind CSS 4, React Router, Leaflet, Socket.IO client, Recharts, html5-qrcode / qrcode.react / jsQR.",
            "Backend: Node.js ≥18, Express 4, TypeScript, Mongoose 8, Socket.IO, Zod validation, Helmet, cookie-parser, JWT, bcryptjs, Vitest.",
            "Database: MongoDB.",
            "ML: Python, FastAPI (Uvicorn), scikit-learn (Random Forest), joblib, pandas/numpy.",
            "Realtime: Socket.IO rooms.",
            "Maps: OpenStreetMap tiles via Leaflet.",
            "Optional: WhatsApp (Baileys), Google Maps key (documented optional).",
        ],
    )

    # ------------------------------------------------------------------
    h(doc, "12. Algorithms & techniques used (panel-friendly list)")
    bullets(
        doc,
        [
            "Haversine distance (geo).",
            "Polyline nearest-point / remaining path distance along route.",
            "Throttle + stale GPS rejection for live tracking.",
            "Supervised regression for ETA (Random Forest selected on synthetic data) + heuristic fallback (distance / assumed speed).",
            "Role-Based Access Control (RBAC).",
            "Trip state machine (scheduled / in progress / completed / expired live window).",
            "QR boarding token verify + capacity / eligibility rules.",
            "Intent-based retrieval chatbot (not LLM fine-tuning).",
            "WebSockets for push updates (publish/subscribe rooms).",
        ],
    )

    # ------------------------------------------------------------------
    h(doc, "13. How to run (short)")
    bullets(
        doc,
        [
            "Install: npm install; set server/.env, client/.env, ml-service/.env from examples.",
            "ML venv: cd ml-service → python -m venv .venv → pip install -r requirements.txt.",
            "Start MongoDB; seed: npm run seed:demo -w server (and seed:lgu-routes if needed).",
            "Dev: npm run dev → client :5173, API :4000, ML :8000.",
            "Demo logins are listed in README.md (change passwords after first use).",
        ],
    )

    # ------------------------------------------------------------------
    h(doc, "14. Likely panel questions — short model answers")

    qa = [
        (
            "What is your project?",
            "A MERN-based LGU campus bus system with live GPS tracking, fees/boarding QR, analytics, notifications, ETA microservice, and a role-scoped assistant.",
        ),
        (
            "Where is the frontend / backend / database?",
            "Frontend client/ (React). Backend server/ (Express on Node). Data in MongoDB via Mongoose models under server/src/models/.",
        ),
        (
            "How does live tracking work?",
            "Driver browser GPS → POST to Express → saved on Trip + LocationUpdate → Socket.IO push → Leaflet map on Live Tracking page.",
        ),
        (
            "How is ETA calculated?",
            "Remaining distance along route geometry + features sent to FastAPI Random Forest; if ML down, distance÷8 m/s fallback in etaService.ts.",
        ),
        (
            "Is your ETA trained on real LGU data?",
            "No — synthetic development dataset for FYP, clearly labeled in model meta. Production would retrain on real GPS logs.",
        ),
        (
            "How are routes/stops added?",
            "LGU stop lists in lguRoutes.ts, coords in stopCoordinates.ts, seeded by seedLguRoutes.ts into Route/Stop collections; also adminable via UI.",
        ),
        (
            "Is the chatbot AI / ChatGPT?",
            "No external LLM. Intent matching + live MongoDB queries scoped by role (chatbotService.ts). FAQ for how-to questions.",
        ),
        (
            "How do you protect student privacy in chat?",
            "Students only see their own profile/fees/route/ETA/driver public fields. Admin sees fleet and fee counts, not a dump of all student PII in chat.",
        ),
        (
            "What map API do you use?",
            "Leaflet with OpenStreetMap tiles (LiveMap.tsx). No paid key required for demos.",
        ),
        (
            "What is Socket.IO for?",
            "Realtime updates (location, boarding events) to subscribed rooms without page reload.",
        ),
        (
            "Security measures?",
            "HttpOnly JWT cookies, CSRF, helmet, bcrypt, role permissions, CORS, input validation with Zod.",
        ),
        (
            "Future work?",
            "Real historical GPS for ETA retraining, official GIS stop survey, payment gateway, stronger offline/mobile app, enable/tune route-deviation alerts with real thresholds.",
        ),
    ]
    for q, a in qa:
        p(doc, f"Q: {q}", bold=True)
        p(doc, f"A: {a}")

    # ------------------------------------------------------------------
    h(doc, "15. File quick-reference table (memorize paths)")
    bullets(
        doc,
        [
            "Express app mount → server/src/app.ts",
            "Server start → server/src/index.ts",
            "Mongo connect → server/src/config/database.ts",
            "ETA bridge → server/src/services/etaService.ts",
            "Geo math → server/src/utils/geo.ts",
            "Live GPS write → server/src/services/trackingService.ts",
            "Chatbot → server/src/services/chatbotService.ts",
            "Route seed data → server/src/data/lguRoutes.ts + stopCoordinates.ts",
            "Map UI → client/src/components/maps/LiveMap.tsx",
            "Driver GPS → client/src/context/DriverTrackingContext.tsx",
            "Pages router → client/src/routes/AppRouter.tsx",
            "ML predict/train → ml-service/app/main.py + app/services/eta_model.py",
            "Roles → server/src/types/roles.ts",
        ],
    )

    h(doc, "16. Closing tip for viva")
    p(
        doc,
        "Always separate three layers when answering: (1) UI in client, (2) API/business rules in server services, "
        "(3) persistence in Mongo models. For AI questions, clearly say ETA uses a trained sklearn model on synthetic data "
        "with a fallback, while the chatbot is retrieval/intent — not an LLM. That honesty scores better than claiming "
        "“we trained ChatGPT.”",
    )

    doc.save(OUT)
    print(f"Wrote {OUT}")


if __name__ == "__main__":
    main()
