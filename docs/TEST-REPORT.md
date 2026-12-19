# Test report

## What is tested

111 automated tests in three suites, plus a manual pass through every screen against a real database.

```bash
npm run test:all        # all three suites, in order
npm run test:api        # 70 API and model tests
npm run test:client     # 17 component tests
npm run test:e2e        # 24 browser tests
```

On Windows, `run_tests.bat` runs the same three suites and reports which one failed.

| Suite | Runner | Tests | What it proves |
|---|---|---|---|
| API | `node:test` + supertest, against a real in-memory MongoDB | 70 | Every route, its validation, its role rules and the model |
| Components | Vitest + Testing Library in jsdom | 17 | The React pages render and behave, without a browser |
| Browser | Playwright driving Chromium | 24 | The real app works end to end, in the same production build the deployment serves |

## API tests

```bash
npm run test:api
```

They run against **mongodb-memory-server**, a real MongoDB that exists only for the run, so the unique indexes, the aggregation pipelines and the validation behave exactly as they do in production.

| File | Tests | Covers |
|---|---|---|
| `test/auth.test.js` | 10 | registration, duplicate email, weak password, future date of birth, sign-in, wrong password, `/me`, missing and malformed tokens, deactivated account |
| `test/symptoms.test.js` | 9 | saving an entry, severity outside 1-10 (0, 11, 5.5, "high"), empty description, idempotent re-submission, red-flag detection, negated phrase, newest-first ordering, cross-patient access, doctor blocked from patient routes |
| `test/analytics.test.js` | 7 | summary maths, frequency grouping of "Head ache"/"head ache!", patterns needing two entries, distribution bands, summary and trend routes, unknown section |
| `test/ml.test.js` | 11 | forest accuracy ≥ 90% on the held-aside rows, vocabulary size, prediction shape, safety rules, negation, synonym matching, assessment API, automatic assessment on save, unknown symptom (422), nothing recognised (422), model info |
| `test/adminAccounts.test.js` | 9 | account lists with paging and search, creating a doctor and an admin, refusing a patient role, renaming, the last-admin rule, doctor→admin role change, audit rows for sign-ins/registrations/admin actions, failed sign-ins logged as anonymous, a doctor opening a record audited |
| `test/doctor.test.js` | 7 | role boundaries both ways, overview counts, directory contents, search and flag filter, patient detail by code, unknown code 404, doctor running the model |
| `test/admin.test.js` | 7 | overview lists patients and doctors with counts, admin routes closed to patients and doctors, creating a doctor who can then sign in, duplicate email and weak password refused, switching a patient off blocks sign-in and an existing token, switching back on restores it, an admin cannot switch their own account off, a non-boolean status is refused |
| `test/docs.test.js` | 3 | `/openapi.json` is served, every documented path exists in the router, every router path is documented, and the spec carries request bodies for the routes that need them |
| `test/auditTrail.test.js` | 5 | a profile update, a symptom entry and a manual model run each write their audit row; a repeated submission writes one, not two; a symptom is not reported as saved when its audit row cannot be written; a failed sign-in still reports the real reason when the log is down |
| `test/openSymptoms.test.js` | 2 | the optional reviewer-mode API creates a patient once, under the code in the URL, so the same URL keeps working |

Result: **70 passed, 0 failed** (about 33 s, most of it the in-memory MongoDB starting up).

Model check on the bundled `Testing.csv`: **41/42 correct (97.6%)**, the same figure the earlier Python model reported. The single miss is a fungal infection predicted as impetigo.

## Component tests

```bash
npm run test:client
```

Vitest with jsdom: the React pages are rendered into a simulated DOM, the API module is replaced with a stub, and the assertions are about what a person would see. This is the layer that catches a page that crashes on an empty response without needing a server or a browser.

| File | Tests | Covers |
|---|---|---|
| `src/api.test.js` | 5 | the fetch wrapper: auth header, JSON body, error shape, field errors, a network failure |
| `src/pages/Login.test.jsx` | 3 | the form renders, the demo buttons fill the credentials, a failed sign-in shows the message |
| `src/pages/Register.test.jsx` | 1 | a successful registration shows the generated patient ID and a link to sign in |
| `src/pages/patient/Dashboard.test.jsx` | 1 | a patient with no entries sees the empty state, not a page of zeros |
| `src/pages/doctor/Model.test.jsx` | 1 | the model page shows the version, the accuracy and its limits |
| `src/pages/admin/Accounts.test.jsx` | 3 | the account tabs, the create form, and the switched-off state |
| `src/pages/patient/DashboardBanner.test.jsx` | 2 | the red-flag banner appears when an entry matched an emergency phrase, and the last-entry date is shown |
| `src/pages/patient/Insights.test.jsx` | 1 | the frequency chart, the severity distribution and the repeated-symptoms table all render from the API |

Result: **17 passed, 0 failed** (about 6 s).

## Browser tests

```bash
npm run test:e2e        # first run offers `npm run test:e2e:install` for Chromium
```

Playwright drives a real Chromium against the real app. `playwright.config.js` starts `server/test/e2e-server.js`, which runs the app in production mode (so Express serves the built React files, exactly as the deployment does) on port 4100, against an in-memory MongoDB with the demo accounts seeded. The suite therefore never touches a real database, and it starts and stops the server itself.

| File | Tests | Covers |
|---|---|---|
| `e2e/specs/auth.spec.js` | 6 | each of the three roles signs in and lands in its own portal, a wrong password is refused, a patient is sent to "Access denied" for the clinic and the admin area, signing out ends the session |
| `e2e/specs/patient.spec.js` | 5 | logging a symptom and seeing it on the dashboard, a newly registered patient seeing the empty state, the red-flag banner after an entry that mentions a warning sign, the insights page showing the counts as well as the model, the record form refusing an empty entry |
| `e2e/specs/doctor.spec.js` | 4 | the patient directory and one patient record, running the model on a record, the search filter, the model page and its stated limits |
| `e2e/specs/admin.spec.js` | 3 | creating a doctor who can then sign in, switching that account off (sign-in refused with the reason) and on again, the audit log filtering to the admin actions, an admin unable to switch their own account off |
| `e2e/specs/docs.spec.js` | 3 | `/docs` renders the operations, `/redoc` renders the reference, `/openapi.json` is valid and lists the real routes |
| `e2e/specs/mobile.spec.js` | 3 | the clinic overview, the patient list and the admin accounts page at 390 × 844 with no sideways scroll |

Result: **24 passed, 0 failed** (about 25 s, plus the client build).

## Manual pass

Run against the production build (`NODE_ENV=production`) with a seeded database, driven in a real browser:

- Sign-in page renders, demo buttons fill the credentials.
- Patient dashboard: correct counts, trend chart, pattern notes, and the empty state for a patient with no entries.
- Record form: submits, shows the saved entry, and shows the automatic assessment with its score and disclaimer.
- History: paging, severity pills, notes.
- Insights: latest result, alternatives, model facts, limitations.
- Profile: edit and save, header name updates.
- Doctor overview and directory: counts, search, filter, sort, paging.
- Doctor patient detail: profile, trend, pattern notes, model result, entries.
- Admin portal: overview, accounts (create, rename, switch off and on, role change), audit log with filters.
- `/docs` and `/redoc`: both render the specification and list every route.
- Phone viewport (390 px): the clinic and admin pages stack, tables scroll inside their card, and the page never scrolls sideways.

No browser console errors on any page.

## Windows scripts

Four batch files: `setup.bat`, `start.bat`, `stop.bat` and `run_tests.bat`.

**Static check:** all four are pure ASCII (so they behave on a default Windows code page), use CRLF line endings, and every `goto` target exists. `stop.bat` only stops processes named `node.exe`, so it cannot kill an unrelated program that happens to hold port 8080.

**End-to-end check of everything `setup.bat` and `start.bat` run**, from a clean copy of the project with no `node_modules`, no build and no `.env`:

| Check | Result |
|---|---|
| The eleven project files `setup.bat` verifies | all present |
| `server/.env` created from `.env.example` | created |
| Server and client dependency installs | succeeded |
| Web build | succeeded, `client/dist` produced |
| Built-in database starts and writes `mongo-uri.txt` | succeeded |
| API in production mode with that URI | `/api/health` returned `"status":"ok","database":"connected"` |
| Seeding and saving an entry | demo accounts created, entry saved |
| Restart (both windows stopped and started again) | the entry was still there (`total: 12`, newest "Persisted check entry") |
| Configured-URI mode (a MongoDB on the default port, as Atlas or Render provides) | `/api/health` ok, and the server logged `connecting to the configured MONGODB_URI` |

**`run_tests.bat`** runs the three suites this report describes, in order, and prints one summary line. The command sequences it runs are the same three npm scripts verified above.

The batch files themselves were not executed on Windows in this environment; their command sequences were run here, and the batch control flow was reviewed and checked for valid labels.

## What is not covered

- No load or performance testing. The directory's in-memory merge is fine at demo scale and documented as the thing to change at larger scale.
- The browser suite covers the main flows, not every screen: the patient's history, insights and profile pages are covered by the manual pass, and their data shapes by the API tests.
- The model is not clinically validated and the tests only assert it is accurate on its own small dataset.
