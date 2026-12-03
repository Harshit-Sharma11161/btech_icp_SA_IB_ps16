# Prompts Log

Key prompts used to build the Browser Overlay Detection Dashboard in order:

1. **Phase 1 — Repo Scaffold & Spec**: Scaffold monorepo (`server/`, `client/`), ESLint/Prettier, Tailwind dark theme, `.env.example`, `SPEC.md`, and health check endpoint.
2. **Phase 2 — Server Foundation, Models, Auth & Seed**: Implement MongoDB connection, Mongoose schemas (`User`, `Exam`, `Session`, `Flag`, `Fingerprint`, `Threshold`), JWT + bcrypt auth routes with Zod validation and rate limiting, error middleware, and `seed.js`.
3. **Phase 3 — Exam, Session, Flag & Admin REST APIs**: Implement role-checked CRUD and paginated list endpoints for exams, sessions, flags, fingerprints/thresholds, HTTP signal fallback, and JSON/CSV report export.
4. **Phase 4 — Socket.IO Core**: Implement JWT socket auth, `session:join`, `proctor:join`, `heartbeat`, disconnect handling, throttled `exam:summary`, and 15s stale-heartbeat sweeper.
5. **Phase 5 — Scoring, Debounce & Flag Pipeline**: Implement 30s sliding-window signal scoring, sensitivity thresholds, 60s severity-escalating debounce, flag creation, live session counter updates, and unit tests.
6. **Phase 6 — Client Overlay Detector**: Implement `MutationObserver`, 5s periodic high-z/fixed overlay scan, extension/Cluely/Grammarly fingerprint matching, open shadow root detection, focus/visibility listeners, `[data-proctor]` exclusion, `WeakSet` deduplication, and 2.5s batcher.
7. **Phase 7 — Login & Candidate Exam Page**: Build Login UI with role redirect, Candidate exam list and exam view with consent gate, 3 MCQs + 1 text question, countdown timer, persistent monitoring badge, and Socket.IO/HTTP fallback signal transmission.
8. **Phase 8 — Proctor Console & Candidate Drill-Down**: Build live counts header, `react-virtuoso` virtualised candidate tile grid with status dot + text label + pulse + delta updates, live flag feed, and candidate drill-down timeline with notes and review verdict.
9. **Phase 9 — Admin Setup, Fingerprint Manager & Reports**: Build exam create/edit with searchable user multi-select and sensitivity slider, fingerprint & threshold manager table, and exam report view with Recharts chart and CSV export.
10. **Phase 10 — Redis Scaling, Load Test, Demo Overlay & Docs**: Wire optional `@socket.io/redis-adapter`, Redis counters/windows, and 3s buffered `insertMany` flag writes; add `spawnClients.js` load test, Manifest v3 `demo-overlay/`, and complete `README.md`.
