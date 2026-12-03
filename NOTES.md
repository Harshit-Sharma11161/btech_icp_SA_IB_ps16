# Implementation Notes

- Plain JavaScript (ESM `"type": "module"` on both server and client) is used throughout for readability and viva clarity.
- `REDIS_URL` is optional: when unset or unavailable, Redis counters, signal windows, Socket.IO adapter, and flag write buffer fall back cleanly to in-memory structures.
- `PATCH /api/v1/admin/fingerprints` handles creating, editing, toggling fingerprints and updating thresholds in one endpoint (also accepts an `action` or `id` field, plus threshold updates).
- `GET /api/v1/fingerprints/active` exposes active fingerprint matchers (without admin secrets) so the candidate page can load server-configured fingerprints into the detector.
- `POST /api/v1/auth/register` defaults new public signups to `CANDIDATE` unless called by an authenticated `ADMIN`.
- Exam `fingerprintSetId` defaults to a generated ObjectId if not supplied so exams work out of the box without a separate set collection.
