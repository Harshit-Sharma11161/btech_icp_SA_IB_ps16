# Browser Overlay Detection Dashboard — Technical Specification

## Overview
Consented online exam proctoring system that detects AI browser overlay extensions (Sider, Cluely, Grammarly, etc.) in the candidate's exam page, batches lightweight metadata signals to the server, scores them into debounced flags, and streams live status and flags to a virtualised proctor dashboard designed for up to 500 concurrent candidates.

## Tech Stack
- **Client:** React (Vite), Tailwind CSS, `socket.io-client`, `react-virtuoso`, `react-router-dom`, `recharts`, plain JavaScript (no TypeScript).
- **Server:** Node.js, Express, Socket.IO (`@socket.io/redis-adapter` optional with in-memory fallback), Mongoose, `ioredis`, `zod`, `bcrypt`, `jsonwebtoken`, `helmet`, `cors`, `express-rate-limit`.
- **Databases:** MongoDB (users, exams, sessions, raised flags, fingerprints, thresholds) + Redis (live counters, 30s signal windows, pub/sub adapter).

## Roles
- `CANDIDATE`: logs in, opens assigned exam, sees monitoring notice, starts monitored session, runs detector, submits exam.
- `PROCTOR`: views live session grid for assigned exams, views live flag feed, drills into candidate flag timeline, adds notes, marks flags reviewed (`SUSPICIOUS` | `CLEARED`), exports exam report.
- `ADMIN`: creates/edits exams, assigns candidates and proctors, configures sensitivity and fingerprints/thresholds, views/exports reports.

## API Conventions (`/api/v1`)
- Auth: `Authorization: Bearer <accessToken>`
- Success: `{ success: true, data, message? }`
- Error: `{ success: false, error: { code, message, details? } }`
- List pagination: `?page=1&limit=20&sort=-createdAt&search=...` returning `{ items, page, limit, total, totalPages }`.

### REST Endpoints
- `POST /api/v1/auth/register`
- `POST /api/v1/auth/login`
- `GET /api/v1/auth/me`
- `GET /api/v1/users` (ADMIN)
- `POST /api/v1/exams` (ADMIN)
- `PATCH /api/v1/exams/:id` (ADMIN)
- `GET /api/v1/exams` (role-filtered)
- `GET /api/v1/exams/:id` (PROCTOR assigned / ADMIN / CANDIDATE assigned)
- `POST /api/v1/exams/:id/sessions` (CANDIDATE assigned, within exam window -> `{ sessionId, wsToken, session }`)
- `POST /api/v1/sessions/:id/end` (CANDIDATE owner)
- `GET /api/v1/exams/:id/sessions` (PROCTOR assigned / ADMIN, paginated)
- `GET /api/v1/sessions/:id/flags` (PROCTOR assigned / ADMIN)
- `PATCH /api/v1/flags/:id` (PROCTOR assigned / ADMIN -> `reviewed`, `note`, `verdict`)
- `GET /api/v1/admin/fingerprints` (ADMIN -> fingerprints + thresholds)
- `PATCH /api/v1/admin/fingerprints` (ADMIN -> create/update/toggle fingerprint or threshold)
- `GET /api/v1/fingerprints/active` (authenticated -> active fingerprints for detector)
- `GET /api/v1/exams/:id/report?format=csv|json` (PROCTOR own exams / ADMIN)
- `POST /api/v1/sessions/:id/signals` (CANDIDATE owner -> HTTP fallback using socket signal handler)

## Data Models (MongoDB)
- `User`: `name`, `email` (unique), `passwordHash`, `role` (`CANDIDATE|PROCTOR|ADMIN`), `isActive`
- `Exam`: `title`, `startAt`, `endAt`, `sensitivity` (`LOW|MEDIUM|HIGH`), `candidateIds[]`, `proctorIds[]`, `fingerprintSetId`, `createdBy`
- `Session`: `examId`, `candidateId` (compound index), `status` (`ONLINE|OFFLINE|ENDED`), `startedAt`, `endedAt`, `lastHeartbeat`, `flagCount`, `maxSeverity`, `userAgent`, `screen`
- `Flag`: `sessionId` (indexed), `examId`, `code`, `severity` (`LOW|MED|HIGH`), `score`, `evidence`, `raisedAt`, `reviewed`, `reviewedBy`, `note`, `verdict` (`SUSPICIOUS|CLEARED`)
- `Fingerprint`: `name`, `tool`, `matcher`, `weight`, `severity`, `isActive`, `allowed`
- `Threshold`: `sensitivity` (`LOW|MEDIUM|HIGH`), `windowMs`, `flagScore`

## Signals & Scoring
- `KNOWN_FINGERPRINT` (`HIGH`, weight 10; downgraded to `LOW` if `allowed: true`)
- `FIXED_HIGH_Z_NODE` (`MED`, weight 5)
- `SHADOW_ROOT` (`MED`, weight 4)
- `WINDOW_BLUR` (`LOW`, weight 1)
- `TAB_HIDDEN` (`LOW`, weight 1)
- 30s per-session sliding window; thresholds: `LOW >= 12`, `MEDIUM >= 8`, `HIGH >= 5` (overridable via `Threshold` collection).
- Severity: `HIGH` if non-allowed `KNOWN_FINGERPRINT` in window or `score >= 10`; `MED` if `score >= 5`; else `LOW`.
- Debounce: same `code + sessionId` not re-flagged within 60s unless severity increases.
- Only raised flags are persisted to MongoDB (raw signals are never stored in MongoDB).

## Socket.IO Contract
- Handshake auth: `socket.handshake.auth.token` (JWT).
- Client -> server: `session:join { sessionId, token }`, `signals:batch { sessionId, signals[] }`, `heartbeat { sessionId, focused }`, `proctor:join { examId }`.
- Server -> room `exam:<examId>`: `flag:new`, `session:status`, `exam:summary` (throttled max 1/sec).
- Disconnect marks `OFFLINE`; sweeper every 15s marks `OFFLINE` if `lastHeartbeat` older than 30s.

## Privacy
- Metadata only: no keystroke logging, no screen capture, no DOM/HTML snapshots.
- App UI tagged with `data-proctor="1"` and excluded by detector.
- Neutral language: "flagged for review", never "cheater".
