# ProctorShield — Browser Overlay Detection Dashboard

**PS16 | Full Stack Development End-Term 2026**

## Team

| Name | Roll No. | GitHub | Primary responsibility |
|---|---|---|---|
| Harshit | 2415000666 | Harshit-Sharma11161 | Candidate-side browser overlay detector and signal batching |
| Krishna | 2415000842 | ShikariBhau | Realtime events, Redis scaling, scoring, debounce, and load test |
| Abhishek | 2415000045 | abhishek241105 | Authentication, roles, exams, sessions, and admin APIs |
| Kunal | 2415000868 | kunalsharma1970 | Candidate page, proctor console, review workflow, and frontend integration |

## Features

- [x] Authentication with bcrypt password hashing, JWT access tokens, Zod validation, and auth rate limiting
- [x] Role-based access control (`CANDIDATE`, `PROCTOR`, `ADMIN`) enforced on every protected REST and Socket.IO handler
- [x] Exam creation/editing, sensitivity configuration (`LOW` | `MEDIUM` | `HIGH`), and searchable candidate/proctor assignment
- [x] Candidate monitored exam flow with consent notice, 3 MCQs + 1 text question, countdown timer, and persistent monitoring badge
- [x] Layered client detector (`MutationObserver`, 5s high-z/fixed scan, known extension fingerprints, open shadow roots, focus/visibility) with `[data-proctor="1"]` exclusion and 2.5s batching
- [x] Reconnect buffering and HTTP fallback (`POST /api/v1/sessions/:id/signals`) + 10s heartbeats and 15s stale-heartbeat sweeper
- [x] Server-side 30s sliding-window scoring, sensitivity thresholds, and 60s severity-escalating debounce (raw signals never hit MongoDB)
- [x] Virtualised Proctor Console (`react-virtuoso` grid + `React.memo` tiles + delta updates + live flag feed + throttled `exam:summary`)
- [x] Candidate drill-down flag timeline with evidence inspection, proctor notes, and `SUSPICIOUS` / `CLEARED` review verdicts
- [x] Admin fingerprint & threshold manager (including allowed-tool downgrade, e.g. Grammarly)
- [x] Integrity reports with Recharts signal-type chart, CSV export (`?format=csv`), and PDF export (`?format=pdf`)
- [x] Optional Redis pub/sub adapter, Redis counters/windows, and 3s buffered `insertMany` flag writes (graceful in-memory fallback when `REDIS_URL` is unset)
- [x] Load test (`server/loadtest/spawnClients.js`) and Manifest V3 demo overlay (`demo-overlay/`)

## Architecture

```text
Candidate Exam Page (React + Vite, tagged with data-proctor="1")
  └─ client/src/detector/ (MutationObserver, 5s scan, fingerprints, shadow DOM, focus)
       └─ 2.5s batcher -> Socket.IO signals:batch (or HTTP POST /sessions/:id/signals fallback)
            └─ Express + Socket.IO Server (JWT auth, Zod validation, role guards)
                 ├─ scoring/ (30s sliding window, sensitivity thresholds, 60s debounce)
                 ├─ redis/   (pub/sub adapter, live counters, sorted-set windows, 3s flag buffer)
                 │            └─ graceful in-memory fallback when REDIS_URL is unset
                 └─ MongoDB  (Users, Exams, Sessions, Fingerprints, Thresholds, raised Flags only)
                      └─ exam:<examId> room (flag:new, session:status, 1/s throttled exam:summary)
                           └─ Proctor Console (VirtuosoGrid delta tiles + live flag feed)
```

## Tech Stack

- **Frontend:** React 18 (Vite), Tailwind CSS, React Router, `socket.io-client`, `react-virtuoso`, Recharts, `lucide-react`
- **Backend:** Node.js (v24.12.0), Express, Socket.IO, `@socket.io/redis-adapter`, Mongoose, `ioredis`, Zod, `bcrypt`, `jsonwebtoken`, `helmet`, `cors`, `express-rate-limit`, `pdfkit`
- **Database & Scaling:** MongoDB + optional Redis
- **Tooling:** ESLint, Prettier, `concurrently`, `node --test`

## Local Setup

### Prerequisites
- Node.js 20+ (tested on Node `v24.12.0`, npm `11.6.2`)
- MongoDB running locally on `127.0.0.1:27017` (or MongoDB Atlas URI)
- Optional: Redis (`REDIS_URL`); leave blank in `.env` for single-node in-memory fallback

### Install and Run
1. Install root, server, and client dependencies:
   ```bash
   npm install
   npm --prefix server install
   npm --prefix client install
   ```
2. Copy environment templates:
   ```bash
   cp server/.env.example server/.env
   cp client/.env.example client/.env
   ```
   *(On Windows PowerShell use `Copy-Item server/.env.example server/.env` and `Copy-Item client/.env.example client/.env`.)*
3. Seed demo users, fingerprints, thresholds, and an active demo exam:
   ```bash
   npm run seed
   ```
4. Start both backend (`http://localhost:5000`) and frontend (`http://localhost:5173`):
   ```bash
   npm run dev
   ```
5. Run scoring unit tests and linting:
   ```bash
   npm test
   npm run lint
   ```

## Test Credentials

| Role | Email | Password |
|---|---|---|
| Admin | `admin@demo.com` | `Admin@123` |
| Proctor | `proctor@demo.com` | `Proctor@123` |
| Candidate 1–5 | `candidate1@demo.com` .. `candidate5@demo.com` | `Candidate@123` |

## API Documentation

Base URL: `/api/v1` · Auth header: `Authorization: Bearer <accessToken>`

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| `POST` | `/auth/register` | Public / Admin | Register account (`CANDIDATE` by default) |
| `POST` | `/auth/login` | Public | Authenticate and receive JWT access token |
| `GET` | `/auth/me` | Authenticated | Return current user profile |
| `GET` | `/users` | Admin | Paginated list of users for exam assignment |
| `GET` | `/exams` | Role-filtered | List exams (`?page&limit&sort&search`) |
| `POST` | `/exams` | Admin | Create exam (`title`, `startAt`, `endAt`, `sensitivity`) |
| `PATCH` | `/exams/:id` | Admin | Update exam config and assign `candidateIds` / `proctorIds` |
| `GET` | `/exams/:id` | Proctor, Admin, Candidate | Exam details (+ live summary for Proctor/Admin) |
| `POST` | `/exams/:id/sessions` | Assigned Candidate | Start or resume monitored session (`sessionId`, `wsToken`) |
| `POST` | `/sessions/:id/end` | Session Candidate | End active session |
| `GET` | `/exams/:id/sessions` | Proctor, Admin | Paginated exam sessions list |
| `GET` | `/sessions/:id/flags` | Proctor, Admin | Flag timeline with evidence for a session |
| `PATCH` | `/flags/:id` | Proctor, Admin | Mark reviewed, add note, set verdict (`SUSPICIOUS` \| `CLEARED`) |
| `GET` | `/fingerprints/active` | Authenticated | Active fingerprint matchers for client detector |
| `GET`, `PATCH` | `/admin/fingerprints` | Admin | List/add/edit/toggle fingerprints and thresholds |
| `GET` | `/exams/:id/report` | Proctor (own), Admin | Integrity report (`?format=json`, `?format=csv`, or `?format=pdf`) |
| `POST` | `/sessions/:id/signals` | Session Candidate | HTTP fallback calling the same scoring pipeline |

### Socket.IO Events
- Handshake auth: `socket.handshake.auth.token` (JWT)
- Client → Server: `session:join { sessionId, token }`, `signals:batch { sessionId, signals[] }`, `heartbeat { sessionId, focused }`, `proctor:join { examId }`
- Server → `exam:<examId>`: `flag:new`, `session:status`, `exam:summary` (throttled max 1/sec)

## Demo Overlay

- **Chrome Extension (Manifest V3):** Load unpacked folder `demo-overlay/` in `chrome://extensions` (Developer Mode) and open the Candidate Exam page. It injects `#sider-demo-overlay` (`position: fixed; z-index: 2147483647`) with a `chrome-extension://` iframe.
- **Console Snippet Alternative:** Paste `demo-overlay/console-snippet.js` into browser DevTools Console while taking a demo exam.

## Load Test Results

Run against 1 instance or split across 2 Redis-backed instances:
```bash
# Single server (500 clients, 20s):
node server/loadtest/spawnClients.js 500 20000

# Two server instances on ports 4000 and 4001 sharing Redis:
LOADTEST_URLS=http://127.0.0.1:4000,http://127.0.0.1:4001 node server/loadtest/spawnClients.js 500 20000
```

Measured local benchmarks (local Windows host, MongoDB 8.2, Redis 8.0.5 via WSL2, 20.1s duration, 1 in 20 clients emitting `KNOWN_FINGERPRINT` + `FIXED_HIGH_Z_NODE`, 25 total flags expected):

| Mode | Clients | Connected | Events/sec | Avg Latency | p95 Latency | Errors |
|---|---:|---:|---:|---:|---:|---:|
| In-memory (1 instance) | 500 | 500 | 115.9 | 48 ms | 169 ms | 0 |
| Redis (1 instance) | 500 | 500 | 115.7 | 137 ms | 476 ms | 0 |
| Redis (2 instances: 4000 + 4001) | 500 | 500 | 116.2 | 16 ms | 46 ms | 0 |

Cross-instance pub/sub + 3s buffered `insertMany` + live Redis key verification:
```bash
npm --prefix server run test:redis
```

## Honest Detection Write-up

### What We Can Detect
1. **Added Overlay DOM Nodes (`MutationObserver`):** Catches extensions injecting `position: fixed` or `absolute` nodes with `z-index > 9999` covering >10% of the viewport (`FIXED_HIGH_Z_NODE`).
2. **Periodic Shape Scan (every 5s):** Catches overlays that modify styles after insertion or exist before monitoring starts.
3. **Known Extension Fingerprints:** Matches configured selectors such as `iframe[src^="chrome-extension://"]`, Sider/Cluely id/class markers, and Grammarly elements (`KNOWN_FINGERPRINT`).
4. **Open Shadow Roots:** Detects non-proctor elements exposing `element.shadowRoot` (`SHADOW_ROOT`).
5. **Focus & Visibility Changes:** Tracks `window.blur` (`WINDOW_BLUR`) and `document.visibilityState === 'hidden'` (`TAB_HIDDEN`) as low-weight supporting signals.
6. **Self-UI Exclusion & Low Overhead:** All application UI carries `data-proctor="1"` and is skipped in `O(1)` during scans; `WeakSet` tracking prevents re-reporting static nodes; signals batch every 2.5s.

### What We Cannot Detect (100% Detection Is Not Claimed)
- **Closed Shadow Roots (`mode: 'closed'`):** Page JavaScript cannot inspect `element.shadowRoot` on closed shadow DOMs.
- **Native OS Windows / Browser Side Panels:** OS-level floating windows (e.g. desktop Electron overlays) or Chrome's built-in Side Panel outside the page DOM do not trigger DOM mutations.
- **Extensions with Randomized / Non-DOM Injections:** Extensions that avoid fixed high-z containers, inject via browser-privileged layers, or obfuscate class/id attributes will not match known fingerprints.
- **Legitimate Extensions & Accessibility Tools:** Screen readers, password managers, or Grammarly can trigger overlays or focus shifts; flags must always be reviewed by a human proctor.

## Known Limitations
- Local 500-client benchmarks were run on a single host against local MongoDB and WSL2 Redis; production cloud latency depends on network hops between app, MongoDB Atlas, and Upstash/managed Redis.
- Live deployment URLs and demo video links must be added prior to final submission.
