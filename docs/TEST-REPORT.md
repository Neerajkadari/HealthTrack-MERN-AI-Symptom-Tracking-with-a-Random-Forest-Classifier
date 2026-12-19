# Test report

## What was tested

60 automated tests across eight files, plus a full manual pass through every screen against a real MongoDB.

```bash
npm test          # inside server/, or `npm test` at the repo root
```

The tests run against **mongodb-memory-server**, a real MongoDB that exists only for the test run. That means the unique indexes, the aggregation pipelines and the validation behave exactly as they do in production.

| File | Tests | Covers |
|---|---|---|
| `test/auth.test.js` | 8 | registration, duplicate email, weak password, future date of birth, sign-in, wrong password, `/me`, missing and malformed tokens, deactivated account |
| `test/symptoms.test.js` | 9 | saving an entry, severity outside 1-10 (0, 11, 5.5, "high"), empty description, idempotent re-submission, red-flag detection, negated phrase, newest-first ordering, cross-patient access, doctor blocked from patient routes |
| `test/analytics.test.js` | 7 | summary maths, frequency grouping of "Head ache"/"head ache!", patterns needing two entries, distribution bands, summary and trend routes, unknown section |
| `test/ml.test.js` | 9 | forest accuracy ≥ 90% on the held-aside rows, vocabulary size, prediction shape, safety rules, negation, synonym matching, assessment API, automatic assessment on save, unknown symptom (422), nothing recognised (422), model info |
| `test/adminAccounts.test.js` | 9 | account lists with paging and search, creating a doctor and an admin, refusing a patient role, renaming, the last-admin rule, doctor→admin role change, audit rows for sign-ins/registrations/admin actions, failed sign-ins logged as anonymous, a doctor opening a record audited |
| `test/doctor.test.js` | 9 | role boundaries both ways, overview counts, directory contents, search and flag filter, patient detail by code, unknown code 404, doctor running the model |
| `test/admin.test.js` | 7 | overview lists patients and doctors with counts, admin routes closed to patients and doctors, creating a doctor who can then sign in, duplicate email and weak password refused, switching a patient off blocks sign-in and an existing token, switching back on restores it, an admin cannot switch their own account off, a non-boolean status is refused |

## Results

```
# tests 60
# pass 60
# fail 0
```

Model check on the bundled `Testing.csv`: **41/42 correct (97.6%)**, the same figure the earlier Python model reported. The single miss is a fungal infection predicted as impetigo.

## Manual pass

Run against the production build (`NODE_ENV=production`) with a seeded database, driven in a real browser:

- Sign-in page renders, demo buttons fill the credentials.
- Patient dashboard: 11 entries, correct counts, trend chart, pattern notes.
- Record form: submits, shows the saved entry, and shows the automatic assessment with its score and disclaimer.
- History: paging, severity pills, notes.
- Insights: latest result, alternatives, model facts, limitations.
- Profile: edit and save, header name updates.
- Doctor overview: 3 patients, 24 entries, 2 needing review, latest entries across patients.
- Doctor directory: search, filter, sort, paging.
- Doctor patient detail: profile, trend, pattern notes, model result, entries.
- Phone viewport (414px): layout stacks correctly, no horizontal scrolling.

No browser console errors on any page.

## Windows scripts

`setup.bat` and `start.bat` were checked two ways.

**Static check:** both files are pure ASCII (so they behave on a default Windows code page), and every `goto` target exists.

**End-to-end check of everything they run**, from a clean copy of the project with no `node_modules`, no build and no `.env`:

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
| Configured-URI mode (a MongoDB on the default port, as Atlas or Railway provides) | `/api/health` ok, and the server logged `connecting to the configured MONGODB_URI` |

The batch files themselves were not executed on Windows in this environment; their command sequences were run here, and the batch control flow was reviewed and checked for valid labels.

## What is not covered

- No load or performance testing. The directory's in-memory merge is fine at demo scale and documented as the thing to change at larger scale.
- No end-to-end browser automation in the repo (the manual pass was driven externally). Adding Playwright would be the next step.
- The model is not clinically validated and the tests only assert it is accurate on its own small dataset.
