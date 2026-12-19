# API

Base path: `/api`. Requests and responses are JSON. Protected routes need `Authorization: Bearer <token>`.

## Interactive documentation

The API documents itself, the way the original FastAPI version did:

| Path | What it is |
|---|---|
| `/docs` | Swagger UI: every route grouped by tag, with its request body, responses and error codes. "Try it out" sends a real request from the page. |
| `/redoc` | ReDoc: the same specification as one scrolling reference. |
| `/openapi.json` | The OpenAPI 3 document both pages read. |

The specification is a file, `server/src/docs/openapi.json`, kept beside the routes rather than generated from them: Express has no type hints to read. `server/test/docs.test.js` walks the router and fails if a real route is missing from the document or a documented path does not exist, so the two cannot drift apart silently.

Both pages are served by this app from its own `node_modules`, not a CDN, so they work offline and cannot break when someone else's CDN does.

Every error has the same shape:

```json
{ "error": { "message": "Please fix the highlighted fields.", "code": "bad_request",
             "fields": { "severity": "Severity must be between 1 and 10." } } }
```

| Status | When |
|---|---|
| 400 | invalid input (`bad_request`, `validation_error`) |
| 401 | not signed in, bad token, expired token, deactivated account (`unauthorized`) |
| 403 | signed in but the wrong role (`forbidden`) |
| 404 | not found, or not yours |
| 409 | duplicate email or duplicate unique value (`conflict`) |
| 422 | the model cannot use what was sent (`unknown_symptoms`, `no_recognised_symptoms`) |
| 429 | too many sign-in attempts (`rate_limited`) |
| 503 | health check while the database is down |

## System

| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/api/health` | anyone | `{status, database, model, uptimeSeconds, time}`; 503 when MongoDB is not connected |

## Auth

| Method | Path | Who | Body / notes |
|---|---|---|---|
| POST | `/api/auth/register` | anyone | `{fullName, email, password, confirmPassword, dateOfBirth, gender?, phone?}` → 201 `{token, user}` |
| POST | `/api/auth/login` | anyone | `{email, password}` → `{token, user}`; 10 attempts per 15 min per IP+email |
| GET | `/api/auth/me` | signed in | `{user}` |
| POST | `/api/auth/logout` | signed in | acknowledges; the client discards the token |

`user` is `{id, role, fullName, email, patientCode, dateOfBirth, gender, phone, isActive, isDemo, createdAt}`. The password hash is never returned.

## Patient (`role: patient`)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/patients/me` | `{profile}` including computed `age` |
| PATCH | `/api/patients/me` | any of `fullName`, `phone`, `gender`, `dateOfBirth` |
| POST | `/api/patients/me/symptoms` | `{description, severity, duration?, notes?, clientRequestId?}` → 201 `{entry, assessment}`; 200 `{entry, duplicate: true}` when that `clientRequestId` was already saved |
| GET | `/api/patients/me/symptoms?limit&offset` | `{entries, total, limit, offset}`, newest first |
| GET | `/api/patients/me/symptoms/:id` | one entry, 404 if it is not theirs |
| GET | `/api/patients/me/analytics/:section` | `summary`, `severity-trend`, `frequency`, `severity-distribution`, `patterns`, `insights` |
| POST | `/api/patients/me/assessments` | `{symptoms?: string[]}`; omit `symptoms` to use the last 14 days of entries |
| GET | `/api/patients/me/assessments?limit` | `{assessments}` |

`symptom` in a response: `{id, description, severity, duration, notes, safetyFlags, createdAt}`.

`assessment` in a response: `{id, createdAt, source, modelVersion, inputSymptoms, predictedCondition, modelScore, alternatives, safetyFlags, disclaimer}`.

## Doctor (`role: doctor`)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/doctor/overview` | `{totals, recentEntries}` |
| GET | `/api/doctor/patients?q&flag&sort&page&pageSize` | directory; `flag=flagged`, `sort=recent\|severity\|name` |
| GET | `/api/doctor/patients/:patientCode` | `{patient, summary, insights, recentAssessments}` |
| GET | `/api/doctor/patients/:patientCode/symptoms?limit&offset` | their entries |
| GET | `/api/doctor/patients/:patientCode/analytics/:section` | same sections as the patient route |
| POST | `/api/doctor/patients/:patientCode/assessments` | run the model for that patient |
| GET | `/api/doctor/patients/:patientCode/assessments` | their previous results |

## Admin (`role: admin`)

Account management only. These routes never return symptom text or model output; reading a patient's record is a clinical act and stays with doctors.

| Method | Path | Body / query | Returns |
|---|---|---|---|
| GET | `/api/admin/overview` | — | `{totals, patients, doctors, admins, recentActivity}`; each patient carries `totalEntries` and `lastEntryAt`, `recentActivity` is the newest 8 audit events |
| GET | `/api/admin/accounts` | `role=patient\|doctor\|admin`, `q`, `page`, `pageSize` | `{items, total, page, pageSize, pages}` |
| POST | `/api/admin/accounts` | `{role: doctor\|admin, fullName, email, password}` | 201 `{message, user}`; 409 if the email is taken, 400 with field messages |
| PATCH | `/api/admin/accounts/:role/:id` | `{fullName?, isActive?}` | `{message, user}`; 400 when an admin deactivates themselves or the last active admin |
| POST | `/api/admin/accounts/:role/:id/role` | `{newRole: doctor\|admin}` | `{message, user}`; 400 when an admin demotes themselves or the last active admin |
| GET | `/api/admin/audit` | `actorRole=patient\|doctor\|admin\|anonymous`, `action` (prefix), `page`, `pageSize` | `{items, total, page, pageSize, pages}` |

`totals` is `{patients, activePatients, inactivePatients, doctors, activeDoctors, admins, activeAdmins, entries, assessments, auditEvents}`.

Switching an account off keeps every record and blocks sign-in immediately, including requests made with a token issued before the switch: the auth middleware re-reads the account on every request.

## Assessments and model results

| Method | Path | Who |
|---|---|---|
| GET | `/api/assessments/:id` | the patient who owns it, or any doctor. Includes `patientCode` and `patientName` |

## Model

| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/api/ml/info` | signed in | version, algorithm, counts, test accuracy, dataset, limitations, disclaimer |
| GET | `/api/ml/symptoms` | signed in | the 132 symptom names the model accepts |

## Example: log a symptom, then ask for the trend

```bash
TOKEN=$(curl -s -X POST http://localhost:8080/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"patient@healthtrack.demo","password":"Patient1234"}' | jq -r .token)

curl -s -X POST http://localhost:8080/api/patients/me/symptoms \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"description":"Headache and nausea","severity":6,"duration":"2 days"}'

curl -s http://localhost:8080/api/patients/me/analytics/severity-trend \
  -H "Authorization: Bearer $TOKEN"
```
