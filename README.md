# HealthTrack (MERN)

Patient symptom tracking that clinicians can follow. Patients log how they feel; doctors see the history, the severity trend, repeated patterns and rule-based safety flags. A Random Forest, written in JavaScript, adds a symptom-pattern check with its limits shown in the UI.

This is a **MERN rebuild** of an earlier HealthTrack that used FastAPI, SQLAlchemy, SQLite and a scikit-learn model in Python. Same product, different stack: **MongoDB, Express, React, Node**.

The front end is that original project's React + TypeScript app, ported whole: the same pages, components, layout, labels and flows, with its API layer rewired to this Express API. What changed on the client is small and deliberate: the router is `BrowserRouter` rather than a hash router, and the pages that call the model show a confirmation when a run finishes. Everything the pages read is served in the field names the original API used, so the port needed no redesign.

- Live URL: **https://healthtrack-mern.onrender.com** (see [docs/DEPLOY-RENDER.md](docs/DEPLOY-RENDER.md))
- Screenshots: [`screenshots/`](screenshots), including the admin portal (`12`-`14`), the doctor's model page (`16`), the empty-state dashboard (`17`), the clinic on a phone (`18`) and the two API documentation pages (`19`, `20`)
- API documentation is part of the app: **https://healthtrack-mern.onrender.com/docs** (Swagger UI, every route can be tried from the page) and **/redoc** (the same specification as one readable document). The specification lives in `server/src/docs/openapi.json`, beside the routes it describes, and a test fails if the two ever disagree.
- Deployed on Render with the database on MongoDB Atlas: one Node service that also serves the React build.

## What it does

| Role | Can do |
|---|---|
| Patient | Register, log a symptom (description, severity 1-10, duration, notes), see their history, a severity trend, plain-language pattern notes, and the model's result. Edit their profile. |
| Doctor | See every patient, a review queue of entries with high severity or a safety-rule hit, one patient's full record, and run the model for that patient. |
| Admin | See every patient, doctor and admin with their counts, create doctor or admin accounts, rename them, switch any account on or off, move staff between doctor and admin, and read the audit log. No clinical data. |

Rules the app enforces:

- A patient can only ever read their own record. There is no patient id in a patient's URL to tamper with.
- A doctor can read any patient's record and run the model, but can never write a patient's entry.
- An admin manages accounts only. Switching an account off keeps its records and blocks sign-in on the very next request.
- Every security-relevant action is written to an audit log: sign-ins, failed sign-ins, sign-outs, registrations, account creation, activation, renaming, role changes, and a doctor opening a patient record.
- Signing out revokes the token on the server, so a copied token stops working immediately.
- Repeated failed sign-ins lock that email for ten minutes (5 attempts), and a successful sign-in clears the count.
- A repeated form submission (double click, retried request) saves one entry, not two.
- Emergency phrases ("chest pain", "slurred speech") raise a red flag from the patient's own words. This is separate from the model, so a model mistake cannot hide an emergency.
- Model output is always shown with the score, the inputs it used, and a disclaimer.

## Stack

| Layer | Choice | Why |
|---|---|---|
| Database | MongoDB + Mongoose | Documents fit a symptom entry; schemas still validate every field. |
| API | Node + Express | REST routes, JWT auth, role middleware, one error shape. |
| Front end | React + TypeScript + React Router (Vite) | The original project's client, ported whole: three role-based portals, protected routes, no page reloads. |
| Model | Random Forest in plain JavaScript | No Python in a MERN app. 280 trees, same public dataset, 97.6% on the held-aside test rows. |
| Hosting | Render + MongoDB Atlas | One URL for the app, a free M0 cluster for the data, no card needed. |

## Run it on Windows (two double-clicks)

1. Extract the zip anywhere, for example `Desktop\healthtrack-mern`.
2. Double-click **`setup.bat`**. It checks Node.js (and offers to install it), checks every project file and lists anything missing, creates the settings file, installs the dependencies (asking first), makes sure the trained model exists, builds the web app, and offers the one-time download of the built-in database.
3. Double-click **`start.bat`**. It starts the database, starts the web server, waits until the app actually answers, then opens **http://localhost:8080**.

No MongoDB installation, no account, no terminal. Two windows open (`HealthTrack database` and `HealthTrack app`); close both to stop everything, or double-click **`stop.bat`** if you no longer have those windows. Entries are kept in `server\.data\mongo`, so they survive a restart.

To check the project, double-click **`run_tests.bat`**. It runs the API tests, the component tests and the browser tests in that order, and says which suite failed. The first browser run offers to download Chromium (about 130 MB) once.

### Two database modes

| Mode | When | Where the data lives |
|---|---|---|
| **Built-in** (default) | `MONGODB_URI` in `server\.env` is empty | `server\.data\mongo` on this PC. `start.bat` runs a MongoDB inside the project; nothing is installed. |
| **Configured** | `MONGODB_URI` is set in `server\.env`, e.g. a free Atlas cluster | In that database. `start.bat` uses it and does not start the built-in one. |

The deployed app on Railway always uses the configured mode (its MongoDB service). The built-in mode is for the laptop only.

## Run it on macOS or Linux

```bash
# 1. Install everything and build the web app
npm run build

# 2. Settings
cp .env.example server/.env

# 3. Start the built-in database in one terminal
npm run dev:db          # prints a mongodb://127.0.0.1:27018 URI

# 4. Start the API and the React dev server (two more terminals)
MONGODB_URI=mongodb://127.0.0.1:27018 npm run dev:server   # http://localhost:8080
npm run dev:client                                        # http://localhost:5173
```

Or, with a MongoDB of your own, set `MONGODB_URI` in `server/.env` and run `npm run seed` once to add the demo accounts.

Open http://localhost:5173 and sign in with one of the demo accounts.

| Account | Email | Password |
|---|---|---|
| Admin | `admin@healthtrack.demo` | `Admin1234` |
| Doctor | `doctor@healthtrack.demo` | `Doctor1234` |
| Patient | `patient@healthtrack.demo` (Asha Demo) | `Patient1234` |
| Patient | `ben.sample@healthtrack.demo` | `Patient1234` |
| Patient | `chloe.example@healthtrack.demo` | `Patient1234` |
| Patient | `dev.placeholder@healthtrack.demo` | `Patient1234` |
| Patient | `esha.test@healthtrack.demo` | `Patient1234` |
| Patient | `farid.fictional@healthtrack.demo` (no entries, shows the empty states) | `Patient1234` |

The six patients, their dates of birth and their symptom histories are the same records the original FastAPI version seeded.

All seeded data is synthetic. The sign-in page has two buttons that fill the demo credentials for you.

For a single-process run that serves the built React files (the way Railway runs it):

```bash
npm run build
NODE_ENV=production npm start   # http://localhost:8080
```

## Project layout

```
healthtrack-mern/
├── server/                     Express API + the model
│   ├── src/
│   │   ├── index.js            entry point: model, database, listen
│   │   ├── app.js              middleware, routes, static React build
│   │   ├── config.js           every environment variable in one place
│   │   ├── db.js               MongoDB connection with retries
│   │   ├── models/             User, SymptomLog, Assessment, Counter
│   │   ├── routes/             auth, patients, doctor, ml, health
│   │   ├── services/           analytics, assessment, patient codes, seed
│   │   ├── middleware/         auth, errors, rate limit
│   │   ├── lib/                errors, validation, async wrapper
│   │   └── ml/                 forest.js, model.js, safety.js, train.js, data/
│   ├── test/                   79 API, model and response-shape tests (node:test + real MongoDB)
│   │   └── e2e-server.js       the server the browser tests drive, with an in-memory database
├── client/                     React + TypeScript app (Vite), ported from the original
│   └── src/
│       ├── pages/patient/      dashboard, record, history, insights, profile
│       ├── pages/doctor/       overview, patients, patient detail, model
│       ├── pages/admin/        overview, accounts, audit
│       ├── components/         UI kit, charts (recharts), shared cards
│       ├── layouts/            the patient, doctor and admin shells
│       ├── api.ts              one fetch wrapper, one error type
│       ├── auth.tsx            session context
│       └── test/               component tests (Vitest + Testing Library)
├── e2e/
│   └── specs/                  browser tests: sign-in per role, symptom, review, admin, docs, phone
├── docs/                       architecture, data model, API, ML, interview guide, deploy
├── screenshots/                every page, captured from the running app
├── setup.bat                   Windows: checks everything, installs, builds
├── start.bat                   Windows: starts the database and the app, opens the browser
├── stop.bat                    Windows: stops the app and the built-in database
├── run_tests.bat               Windows: runs the API, component and browser test suites
├── playwright.config.js        how the browser tests start the app and drive Chromium
├── railway.json                build and start commands for Railway
└── .env.example                every setting, documented
```

## Commands

| Command (run at the repo root) | What it does |
|---|---|
| `npm run build` | Installs server and client dependencies, builds the React app into `client/dist`. |
| `npm start` | Starts the API (and serves `client/dist` when `NODE_ENV=production`). |
| `npm run dev:server` | API with auto-restart on change. |
| `npm run dev:client` | Vite dev server on 5173, proxying `/api` to 8080. |
| `npm run dev:db` | Starts the built-in local MongoDB (data in `server/.data/mongo`). |
| `npm run seed` | Creates the demo doctor and three demo patients with sample entries. Safe to run twice. |
| `npm run train` | Retrains the model from `server/src/ml/data/` and rewrites `model.json`. |
| `npm test` | Runs the API and model tests against an in-memory MongoDB. |
| `npm run test:api` | The same API tests, named for the full run. |
| `npm run test:client` | Component tests (Vitest + Testing Library) for the React pages. |
| `npm run test:e2e` | Builds the client, then runs the browser tests (Playwright) against a throwaway server on port 4100. |
| `npm run test:all` | All three suites in order. |
| `npm run build:client` | Builds the React app into `client/dist` without reinstalling dependencies. |

## Documentation

| Document | What is in it |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How the pieces fit, the request path, and the decisions with their trade-offs. |
| [docs/DATA-MODEL.md](docs/DATA-MODEL.md) | Every collection, every field, every index, and why the shape is what it is. |
| [docs/API.md](docs/API.md) | Every endpoint with its request, response and error cases. |
| [docs/ML.md](docs/ML.md) | How the model trains, how it predicts, what it cannot do, and the questions it invites. |
| [docs/INTERVIEW-GUIDE.md](docs/INTERVIEW-GUIDE.md) | The five questions this project exists to answer, plus a code tour and 20 likely questions. |
| [docs/DEPLOY-RENDER.md](docs/DEPLOY-RENDER.md) | Exact steps from an empty Atlas and Render account to a live URL. |
| [docs/DEPLOY-RAILWAY.md](docs/DEPLOY-RAILWAY.md) | The same deployment on Railway, if you prefer that host. |
| [docs/RUN-LOCALLY.md](docs/RUN-LOCALLY.md) | Local setup, including the two-terminal dev flow and common errors. |
| [docs/TEST-REPORT.md](docs/TEST-REPORT.md) | What was tested, how, and what the results were. |
| [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) | The errors people actually hit, and what each one means. |

## Honest limits

- The model is trained on a small, very regular public dataset. 97.6% on 42 held-aside rows says little about real patients. It is not clinically validated and its output is not a diagnosis.
- The score is the share of trees voting for a condition, not a calibrated probability.
- Real entries are one or two words, far fewer than a training row, so scores are often low and the UI says so.
- The login rate limiter counts in memory, so it is per process. Several instances would need Redis.
- The admin portal is deliberately narrow: an admin manages accounts (create a doctor, switch any account on or off) and never sees clinical data. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Licence

MIT. The training data is a public Kaggle dataset; its source and licence are recorded in `server/src/ml/data/DATASET.md`.
