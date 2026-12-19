# Architecture

## The shape of the system

```
Browser (React SPA, one bundle)
   │  fetch /api/*  with  Authorization: Bearer <jwt>
   ▼
Express (Node) ── routes ── services ── Mongoose ── MongoDB
       │                        │
       │                        └── ml/ (Random Forest + safety rules, no web or db code)
       └── serves client/dist in production, so one service and one URL
```

In development the React dev server runs on 5173 and proxies `/api` to Express on 8080. In production Express serves the built files itself, and React Router handles every non-API path.

## One request, end to end

Take "a patient saves a symptom":

1. **React** (`pages/patient/Record.jsx`) validates nothing itself beyond HTML rules; it sends `POST /api/patients/me/symptoms` with a `clientRequestId` generated once per form.
2. **Express** (`routes/patients.js`) runs `authenticate` (verify JWT, load the user, check `isActive`), then `requireRole('patient')`.
3. The handler validates the body with `lib/validate.js` and runs the red-flag rules from `ml/safety.js` over the patient's words.
4. **Mongoose** writes a `SymptomLog`. The unique partial index on `(patient, clientRequestId)` turns a retry into the same document instead of a duplicate.
5. `services/assessmentService.js` tries an automatic assessment: match the text to the model vocabulary, build a 0/1 vector, ask the forest, save an `Assessment`. Any failure here is logged and swallowed, so it can never lose the entry.
6. The response carries the entry, its safety flags, and the assessment (or `null`).
7. React shows the confirmation, the red-flag warning if there is one, and the model's result with its disclaimer.

## Layers, and why the boundaries are where they are

- **`ml/forest.js`** is pure maths: arrays in, arrays out. No Express, no Mongoose. That is why the model can be unit tested and retrained without a database.
- **`ml/model.js`** adds the application view of the model: vocabulary, name-to-vector mapping, ranking, and the disclaimer text.
- **`services/`** holds the logic that needs both the database and the model (assessments) or neither (analytics arithmetic).
- **`routes/`** validate input, check roles, call one service, and shape the response. No business logic lives in a route.
- **`client/src/api.ts`** is the only place that calls `fetch`, so auth headers, error shapes and session expiry are handled once.
- **`routes/docs.js`** serves `/docs`, `/redoc` and `/openapi.json` from the app itself. The specification is a file beside the routes, and a test compares it with the router stack in both directions, so a new route cannot ship undocumented.
- **`server/test/e2e-server.js`** is the browser tests' server: the real app in production mode, on a throwaway in-memory database with the demo accounts seeded. It is a test harness, not a second way to run the product.

## Decisions and trade-offs

| Decision | Why | What it costs |
|---|---|---|
| One `users` collection with a `role` field, not three tables | All roles share the same fields; queries stay simple in a document store | `patientCode` is empty on doctor and admin documents |
| JWT, not server sessions | No session store to run; the token works across restarts | Sign-out is client-side; a stolen token is valid until it expires. The API re-reads the user every request, so deactivation is immediate. |
| Patient routes are `/patients/me/*` | No id in the URL means nothing to tamper with | A doctor needs a separate route tree (`/doctor/patients/:code`) |
| Patient code (`HT-P-2026-00007`) as the doctor's handle | Readable and shareable in a clinic | One extra indexed lookup per doctor request |
| Unique partial index for idempotency | A double click cannot create two entries, enforced by the database rather than by UI luck | A duplicate submission returns 200 instead of 201, which the client has to understand |
| Red-flag rules outside the model | A model mistake must never hide "chest pain" | Two systems to maintain, deliberately |
| Random Forest re-implemented in JavaScript | Keeps the stack MERN, and the algorithm is explainable line by line | No scikit-learn conveniences; training is ~1s in JS |
| The model artifact is a JSON file in the repo | Boot is instant and the deploy has no training step | 90 KB in the repo; retraining is a manual `npm run train` |
| Analytics computed in JS from the whole loaded history | The same functions serve both portals, they are testable without a database, and a number a patient sees is never quietly cut off at a cap | The view reads every entry a patient has; a very large history would need precomputed per-patient summaries |
| Directory merges one aggregation with one user query | Readable, and one query per screen instead of one per patient | In-memory merge and sort; fine at demo scale, noted in DATA-MODEL.md |
| An audit log written in the same request as the action, and a request that fails if the row cannot be written | The original committed both in one transaction; failing closed gives the same guarantee without one, so nobody is told an action succeeded when the log has no record of it | Every route that matters has to remember to call it, and a broken log makes writes fail loudly. The rows hold no clinical text |
| Token revocation on sign-out | A JWT cannot be un-signed, so the honest way to end a session early is a small revoked-token collection checked on every request | One extra indexed lookup per request, and a TTL index to keep the collection small |
| Failed sign-in lockout per email | An attacker with many addresses is not slowed by an IP limit, and an office behind one address is punished by it | The counter is in memory, so a restart clears it; a multi-instance deployment needs a shared store |
| A third role, admin, with a narrow scope | Someone has to create doctor accounts and switch a departed employee off; a public form that can mint clinical access would be a hole | Admins see accounts and counts only, never symptom text. Every admin action is written to the audit log they can read |
| In-memory rate limiter | No Redis to run | Per process, not per cluster |
| A built-in MongoDB for local runs (`server/src/dev/local-db.js`) | A Windows user should not have to install MongoDB to see the app; `start.bat` starts it and keeps the data in `server/.data/mongo` | One 80 MB download on first use, and about 300 MB of disk. The deployed app never uses this path: `MONGODB_URI` points at the Railway database or Atlas. |

## Security posture

- Passwords: bcrypt, cost 10. The plain password is never stored or logged.
- Login compares against a dummy hash when the email does not exist, so a wrong email and a wrong password take the same time.
- Every query is scoped: a patient's records are queried with `patient: req.user._id`, and another patient's entry returns 404 rather than 403 (the API does not confirm that someone else's record exists).
- Search input is escaped before it becomes a regular expression, so a typed `.*` cannot become a wildcard query.
- The API returns one error shape and never includes a stack trace or a database message.
- `JWT_SECRET` must be set in production. Without it the server warns loudly and uses a random per-process secret, which works but signs everyone out on each deploy.

## How it is tested

Three suites, each one command:

| Suite | What it runs | Command |
|---|---|---|
| API | 70 tests over routes, validation, roles and the model, against a real in-memory MongoDB | `npm run test:api` |
| Components | 17 tests over the React pages with a simulated browser (Vitest + Testing Library) | `npm run test:client` |
| Browser | 24 tests driving Chromium through the real app: each role's sign-in, logging a symptom, the empty state, the red-flag banner, the insights page, a doctor reviewing a record, admin account changes and the audit log, the two documentation pages, and the clinic at phone width | `npm run test:e2e` |

`npm run test:all` runs all three, and `run_tests.bat` does the same on Windows. The browser suite starts the app itself, so there is nothing to start first, and it never touches a real database.

## What would change at real scale

- Move the rate limiter to Redis so it counts across instances.
- Replace the doctor directory's in-memory merge with a single `$lookup` + `$facet` aggregation.
- Precompute per-patient analytics on write, or cache them, instead of recalculating per request.
- Add refresh tokens if sessions need to be revocable, or a token version field on the user.
- Put the model behind a versioned artifact with a documented evaluation set.
