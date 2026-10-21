# API documentation — Phase 2

Base URL (development): `http://localhost:4000`

Authentication uses **HttpOnly** JWT cookies (`lgu_auth`) plus a readable CSRF cookie (`lgu_csrf`). Mutating requests must send header `x-csrf-token` matching the CSRF cookie. Do not store long-lived credentials in `localStorage`.

## `GET /`

Service identity for the Express API.

## `GET /api/health`

Returns process health and dependency checks. `503` when MongoDB is not connected.

## Auth

### `POST /api/auth/login`

Body: `{ "email": string, "password": string }`

Sets auth + CSRF cookies. Returns user summary and permissions.

### `POST /api/auth/logout`

Requires CSRF header. Clears session cookies.

### `GET /api/auth/me`

Requires authenticated active session. Returns current user + permissions.

### `GET /api/auth/users`

Requires `users:manage` or `users:manage_limited`.

### `POST /api/auth/users`

Requires permission + CSRF. Creates provisioned accounts (not public self-registration for admin/manager).

### `PATCH /api/auth/users/:id/status`

Activate/disable. Managers limited to driver and student/staff accounts.

### `PATCH /api/auth/users/:id/role`

System admin only. Cannot change own role.

## ML service

Base URL (development): `http://localhost:8000`

### `GET /health`

Reports service health and whether an ETA model is loaded (`model_ready`).
