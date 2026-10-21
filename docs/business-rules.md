# Business rules (foundation notes)

These rules will expand as modules land. Phase 2 adds authentication constraints.

1. The backend remains authoritative for permissions, trip lifecycle, capacity, and fee eligibility.
2. The ML service must not independently change university user accounts, payments, or trip assignments.
3. Do not present hardcoded dashboard statistics as live operational data.
4. If an integration is missing (MongoDB, Maps key, trained ETA model), show an honest unavailable/setup state.
5. Secrets never belong in frontend code or Git-tracked files.
6. Do not trust role values sent by the browser; enforce RBAC on the server.
7. Reject disabled accounts and unauthorized role changes.
8. Public visitors cannot self-register as SYSTEM_ADMIN or TRANSPORT_MANAGER.
9. Do not store long-lived auth credentials in localStorage.
