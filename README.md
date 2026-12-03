Browser Overlay Detection Dashboard

**PS16 | Full Stack Development End-Term 2026**  
**Team:** [Add team name]  
**Status:** Project README draft — update the implementation checklist and links before submission.

## Team

| Name | Roll No. | GitHub | Primary responsibility |
|---|---|---|---|
| Harshit | [2415000666] | [Harshit-Sharma11161] | Candidate-side browser overlay detector and signal batching |
| Krishna | [2415000842] | [ShikariBhau] | Realtime events, Redis scaling, scoring, debounce, and load test |
| Abhishek | [2415000045] | [abhishek241105] | Authentication, roles, exams, sessions, and admin APIs |
| Kunal | [2415000868] | [kunalsharma1970] | Candidate page, proctor console, review workflow, and frontend integration |

Each member should commit from their own GitHub account. All members share integration, code review, demo preparation, documentation, and viva readiness.

## Project Overview

The Browser Overlay Detection Dashboard is a proctoring aid for monitored online exams. It collects lightweight browser integrity signals from a candidate's exam page, combines signals on the server, and displays reviewable flags to a proctor in real time.

The detector uses multiple best-effort signals, such as suspicious fixed-position DOM elements, known extension fingerprints, unexpected shadow roots, focus changes, and visibility changes. Individual signals can be noisy, so the system scores and debounces them before raising a flag. A flag is evidence for a human proctor to review; it is not an automatic finding of misconduct.

Detection runs in the candidate's exam page while monitoring is active. Candidates should be informed that integrity monitoring is in progress. The system collects integrity metadata only. It must not capture screens or record keystrokes.

## Features and Implementation Status

Mark an item complete only after it is implemented and verified in the current repository.

- [ ] Authentication with hashed passwords and protected routes
- [ ] Role-based access for Candidate, Proctor, and Admin
- [ ] Exam creation, updates, and candidate/proctor assignment
- [ ] Candidate monitored session start, heartbeat, reconnect, and end
- [ ] Layered overlay and extension signal detection
- [ ] Client-side batching and reconnect buffering
- [ ] Server-side signal scoring, severity assignment, and duplicate debounce
- [ ] Real-time proctor updates over exam-specific WebSocket rooms
- [ ] Redis pub/sub or Socket.IO Redis adapter for multi-instance operation
- [ ] Proctor session grid, flag feed, candidate timeline, and review notes
- [ ] Admin fingerprint and sensitivity configuration
- [ ] Exam report and CSV/PDF export
- [ ] Seed data and demo accounts for each role
- [ ] Load test and results report for concurrent sessions
- [ ] Demo overlay script or browser extension
- [ ] Deployment and demo video

## Roles

| Role | Capabilities |
|---|---|
| Candidate | Join an assigned exam, take the monitored test, and send integrity signals and heartbeats for the active session. |
| Proctor | Monitor assigned exams, view live session status and flags, inspect evidence, add notes, and mark flags reviewed. |
| Admin | Create and configure exams, assign candidates and proctors, manage fingerprints and thresholds, and view or export reports. |

## Architecture

```text
Candidate exam page
  └─ Detector module: DOM/fingerprint/focus signals → batch buffer
       └─ WebSocket (HTTP fallback if disconnected)
            └─ Express + Socket.IO server
                 ├─ Validate session and signal payloads
                 ├─ Score signals and debounce duplicate flags
                 ├─ Redis: pub/sub, live counters, recent signal windows
                 └─ MongoDB: users, exams, sessions, configuration, raised flags
                      └─ Exam room events → Proctor console
```

The client batches signals instead of sending one event per DOM mutation. The server persists raised flags and their relevant evidence, rather than writing every raw signal to MongoDB. The proctor interface should receive summary and delta updates and virtualise large session lists.

## Technology Stack

Planned stack from the project brief; replace this list if the implementation uses different libraries.

- **Frontend:** React with Vite or Next.js, Tailwind CSS, and a component library
- **Realtime client:** Socket.IO client
- **Detector:** TypeScript or JavaScript using `MutationObserver`, DOM scans, and browser focus/visibility events
- **Backend:** Node.js, Express, and Socket.IO
- **Database:** MongoDB with Mongoose
- **Live state and scaling:** Redis with the Socket.IO Redis adapter
- **Validation and security:** Zod/Joi/express-validator, bcrypt, JWT, Helmet, CORS configuration, and auth rate limiting
- **Load testing:** k6, Artillery, or a Node.js Socket.IO client script
- **Deployment:** [Add actual frontend, API, database, and Redis providers]

## Repository Structure

The repository initially contained only this README. The current implementation adds the following frontend; the backend, detector, database, and Redis services are not present in this checkout.

```text
overlay-proctor/
├── client/
│   ├── index.html
│   ├── package.json
│   └── src/
│       ├── App.jsx          # Candidate and proctor workflows
│       ├── styles.css       # Responsive app and exam layouts
│       └── services/        # Configurable REST and Socket.IO clients
├── PROMPTS.md
└── README.md
```

The current client includes a candidate exam list, instructions, monitored exam view, timer, question palette and submission state. The proctor view includes overview counts, candidate search/filter/sort, a flag feed, timeline and review notes. Sample records appear only when `VITE_DEMO_MODE=true`; they are labeled as demo data. The live client requires API and event mappings supplied through the environment because this repository does not contain implemented routes or confirmed team contracts. Admin screens, reports, exports, and a backend are not implemented here.

## Local Setup

### Prerequisites

- Node.js and npm versions compatible with the project (record the exact versions here)
- MongoDB connection string
- Redis connection string if Redis-backed realtime scaling is enabled
- Git

### Install and run

The frontend lives under `client/`. There is no `server/` directory in this checkout.

1. Clone the team repository and enter it:

   ```bash
   git clone [TEAM_REPOSITORY_URL]
   cd [REPOSITORY_DIRECTORY]
   ```

2. Install the frontend dependencies and choose demo mode or configure the confirmed backend contract. Do not commit `.env` files or real secrets.

   ```bash
   cd client
   npm install
   copy .env.example .env.local
   npm run dev
   ```

   Set `VITE_DEMO_MODE=true` for the local sample experience. For live use, set it to `false`, configure `VITE_API_URL`, map each service key in `VITE_API_ENDPOINTS`, and map confirmed Socket.IO event names in `VITE_SOCKET_EVENTS`. The `.env.example` documents the keys. No backend service or seed script is included in this checkout.

Document the exact working commands, required Node version, and seed behavior after verifying them on a fresh checkout.

## Environment Variables

Copy `.env.example` to `.env` and document every variable read by the application in `.env.example`. The names below are common examples only; make them match the actual code.

| Variable | Purpose | Example value |
|---|---|---|
| `PORT` | Backend HTTP/WebSocket port | `5000` |
| `MONGODB_URI` | MongoDB connection string | `mongodb://127.0.0.1:27017/overlay_proctor` |
| `REDIS_URL` | Redis connection string | `redis://127.0.0.1:6379` |
| `JWT_ACCESS_SECRET` | Secret used to sign access tokens | Use a long random local secret |
| `JWT_ACCESS_EXPIRES_IN` | Access token lifetime | `15m` |
| `CLIENT_ORIGIN` | Allowed frontend origin for CORS | `http://localhost:5173` |
| `VITE_API_URL` | Frontend API base URL, if using Vite | `http://localhost:5000/api/v1` |
| `VITE_SOCKET_URL` | Frontend Socket.IO server URL, if configured separately | `http://localhost:5000` |

Never use the example values as production secrets. Keep real credentials in local environment files or the deployment provider's secret manager.

## API Overview

The paths below are the original project proposal only. No backend route is implemented in this checkout, so the frontend does not assume these paths. Map the service keys to the agreed routes after Abhishek confirms the API contract. Protected endpoints must check the caller's role and resource access on the server.

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| `POST` | `/auth/register` | Public/Admin, per implementation policy | Create an account or an admin-managed candidate account |
| `POST` | `/auth/login` | Public | Authenticate and return/set session credentials |
| `POST` | `/exams` | Admin | Create an exam and its configuration |
| `PATCH` | `/exams/:id` | Admin | Update exam details and assignments |
| `GET` | `/exams/:id` | Proctor/Admin | Read exam details and live summary |
| `POST` | `/exams/:id/sessions` | Assigned Candidate | Start a monitored session |
| `POST` | `/sessions/:id/end` | Session Candidate | End the active session |
| `GET` | `/exams/:id/sessions` | Proctor/Admin | List exam sessions with pagination |
| `GET` | `/sessions/:id/flags` | Proctor/Admin | Read a session's flag timeline |
| `PATCH` | `/flags/:id` | Proctor/Admin | Add a note, review a flag, or record a verdict |
| `GET`, `PATCH` | `/admin/fingerprints` | Admin | List and update fingerprints and thresholds |
| `GET` | `/exams/:id/report` | Proctor/Admin | View or export an exam report |
| `POST` | `/sessions/:id/signals` | Session Candidate | HTTP fallback for batched signals when WebSocket is unavailable |

Use a consistent JSON success/error format, validate request bodies on the server, and paginate list endpoints. Update this table to reflect the routes actually implemented.

## Realtime Events

| Event | Direction | Purpose |
|---|---|---|
| `session:join` | Candidate → server | Authenticate and join the candidate's exam/session room |
| `signals:batch` | Candidate → server | Send a batch of compact signal codes, severities, timestamps, and limited metadata |
| `heartbeat` | Candidate → server | Report session liveness and focus state periodically |
| `proctor:join` | Proctor → server | Subscribe an authorised proctor to an exam room |
| `flag:new` | Server → proctor room | Push a newly raised flag and review evidence |
| `session:status` | Server → proctor room | Push candidate online/offline/flagged status changes |
| `exam:summary` | Server → proctor room | Push aggregate online and flag counts |

The server must validate the session token and room permissions. On reconnect, the client should resend buffered signals or use the HTTP fallback. A missed heartbeat should update session status according to the configured timeout.

## Data Model Summary

- **User:** name, unique email, password hash, role, active status
- **Exam:** title, exam window, sensitivity, assigned candidates/proctors, fingerprint configuration
- **Session:** exam and candidate references, status, start/end times, last heartbeat, flag count, maximum severity, limited browser context
- **Flag:** session and exam references, signal code, severity, score, evidence, raised time, review status, reviewer, note, verdict
- **Fingerprint:** name/tool, matcher, weight, severity, active status
- **Threshold configuration:** sensitivity, scoring window, and threshold values

Use indexes for frequent lookups (for example, session by exam and candidate, and flags by session and raised time). Keep raw high-volume signals in short-lived/aggregated live state where appropriate; persist raised flags and the evidence needed for review.

## Detection, Scoring, and Privacy

### Detection signals

The detector may combine the following lightweight signals. Document which ones are actually implemented and tested:

- New fixed or absolute high-z-index elements covering a meaningful portion of the viewport
- Periodic scans for overlay-shaped elements
- Known extension markers, such as configured selectors or extension iframe URLs
- Unexpected open shadow roots or foreign top-level nodes
- Window blur, focus, and document visibility changes
- Large unexplained DOM node-count changes
- Supporting signals such as paste or shortcut events, if included

Tag application-owned elements (for example, with `data-proctor="1"`) and exclude them from detection. Debounce repeated observations of the same persistent element. Tune thresholds by sensitivity; do not claim perfect detection. Browser security restrictions mean some extension resources and closed shadow roots cannot be inspected from a normal page.

### Privacy commitments

- Show a clear monitoring notice on the candidate exam page.
- Collect only metadata needed for integrity review.
- Do not record keystrokes or capture the candidate's screen.
- Present flags as reviewable signals, not automatic accusations.
- Restrict flag evidence and reports to authorised proctors/admins.

## Demo and Test Accounts

Fill these details only after creating and verifying the accounts. Do not put real personal or production credentials in this public README.

| Role | Demo email | Demo password |
|---|---|---|
| Admin | [Add seeded demo account] | [Add disposable demo password] |
| Proctor | [Add seeded demo account] | [Add disposable demo password] |
| Candidate | [Add seeded demo account] | [Add disposable demo password] |

**Demo overlay:** [Add instructions or path to the test script/extension.]  
**Demo video:** [Add the 3–5 minute demo link.]  
**Live frontend:** [Add URL.]  
**Live backend/API:** [Add URL.]  
**API documentation:** [Add Postman, Swagger, or collection link.]

## Load Test

The project should include a script that opens concurrent Socket.IO candidate connections and sends small signal batches at the intended interval. Record actual results; do not claim support for 500 users based only on architecture.

| Metric | Result |
|---|---|
| Concurrent connections | [Record measured count] |
| Signal batches per second | [Record measured rate] |
| Median / p95 event-to-dashboard latency | [Record measurements] |
| Server CPU and memory | [Record environment and measurements] |
| Test duration and machine/provider | [Record details] |

Run command: `[Add actual load-test command]`  
Results report: `[Add file path or link]`

## Reports and Known Limitations

Reports should summarise sessions and flags by candidate and signal type, and should support the export formats actually implemented. A report must preserve the distinction between a detector signal and a human-reviewed verdict.

Known limitations to update based on the implementation:

- In-page detection cannot guarantee detection of every browser extension or overlay.
- Some extension resources are inaccessible unless explicitly exposed by the extension.
- Focus changes and overlay-shaped elements can have legitimate causes and may produce false positives.
- Detection quality depends on the configured fingerprints, scoring weights, thresholds, and browser behavior.
- Load-test results apply to the recorded test environment and do not by themselves guarantee production capacity.

## Project Work Split

| Member | Ownership |
|---|---|
| Harshit | Detector module, fingerprints, scans, batching, and detection limitations |
| Krishna | WebSocket rooms/events, Redis scaling, scoring, debounce, flags pipeline, and load test |
| Abhishek | Authentication, role checks, exam/session APIs and models, admin configuration APIs, and seed data |
| Kunal | Candidate exam UI, proctor console, live feed/grid, candidate drill-down and review UI, and frontend integration |

All members contribute to integration, review, the README and prompt log, demo overlay/video, deployment, and preparation to explain the full system in the viva.

## Prompt Log and Contribution

Maintain [`PROMPTS.md`](./PROMPTS.md) with the 10–20 most important prompts used, in order, and a short note describing what each produced. Review AI-generated changes, commit working increments with meaningful messages, and ensure every member can explain their contribution and the system's main flows.

## License

This is a team examination project. Add a license only if the team has chosen one and has the right to apply it.
