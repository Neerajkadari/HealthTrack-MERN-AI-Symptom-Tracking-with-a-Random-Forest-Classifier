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
| POST | `/api/auth/register` | anyone | `{full_name, email, password, confirm_password, date_of_birth, gender?, phone?}` → 201 `{message, patient_id, full_name, email}` |
| POST | `/api/auth/login` | anyone | `{email, password}` → `{access_token, token_type, expires_in, user}`; 10 attempts per 15 min per IP+email |
| GET | `/api/auth/me` | signed in | the user object |
| POST | `/api/auth/logout` | signed in | acknowledges; the token is revoked on the server |

The field names are the ones the ported client reads: it is the original project's React app, which expects the FastAPI backend's shapes.

`user` is `{id, role, full_name, email, patient_id}`. The password hash is never returned.

Failures carry the message twice and the field hints once: `{error: {message, code, fields?}, detail: "the same message", errors: [{field, message}]}`.

## Patient (`role: patient`)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/patients/me` | the profile, including the computed `age` |
| PATCH | `/api/patients/me` | any of `full_name`, `phone`, `gender`, `date_of_birth` |
| POST | `/api/patients/me/symptoms` | `{description, severity, duration?, notes?, client_request_id?}` → 201 the saved entry; 200 the same entry when that `client_request_id` was already saved |
| GET | `/api/patients/me/symptoms?limit&offset` | `{items, total, limit, offset}`, newest first |
| GET | `/api/patients/me/symptoms/:id` | one entry, 404 if it is not theirs |
| GET | `/api/patients/me/analytics/:section` | `summary`, `severity-trend`, `frequency`, `severity-distribution`, `patterns` (patterns and insights together), `insights` |
| POST | `/api/patients/me/assessments` | `{symptoms?: string[]}`; omit `symptoms` to use the last 14 days of entries → 201 one assessment |
| GET | `/api/patients/me/assessments?limit` | a list of assessments, newest first |

The same read routes answer by patient ID as well, because that is the path the client uses: `/api/patients/:patientCode/symptoms`, `/analytics/:section` and `/assessments`. A patient may only use their own code; a doctor may read any code; an admin may do neither.

`profile`: `{patient_id, full_name, date_of_birth, age, gender, email, phone, created_at, is_active}`.

`symptom`: `{id, patient_id, description, severity, duration, notes, created_at, safety_flags: [{code, label, message, matched_phrase}]}`.

`assessment`: `{id, patient_id, created_at, source, model_version, input_symptoms, predicted_condition, model_score, alternatives: [{condition, score}], safety_flags, symptom_log_ids, disclaimer}`.

`model_score` is the share of the 280 trees that voted for the predicted condition. It is a vote share, not a calibrated probability.

## Doctor (`role: doctor`)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/doctor/dashboard` | the clinic dashboard (also served at `/api/doctor/overview`) |
| GET | `/api/doctor/patients?q&flag&status&sort&page&page_size` | directory; `flag=all\|high_severity\|rule_alert`, `status=all\|active\|inactive`, `sort=recent\|severity\|name\|entries\|registered` |
| GET | `/api/doctor/patients/:patientCode` | `{profile, summary, history, severity_trend, frequency, severity_distribution, patterns, insights, assessments, safety_flags, disclaimer}` |
| GET | `/api/doctor/patients/:patientCode/symptoms?limit&offset` | their entries |
| GET | `/api/doctor/patients/:patientCode/analytics/:section` | same sections as the patient route |
| POST | `/api/doctor/patients/:patientCode/assessments` | run the model for that patient |
| GET | `/api/doctor/patients/:patientCode/assessments` | their previous results |

The dashboard body: `{metrics, severity_distribution, symptom_frequency, daily_trend, recent_activity, review_queue, rule_alerts, notes}`. The metrics are `{total_patients, active_patients, total_symptom_entries, total_assessments, new_patients_7_days, new_patients_30_days, patients_with_high_severity, high_severity_entries, rule_alert_entries, entries_last_14_days, window_days, high_severity_threshold}`.

A directory row: `{patient_id, full_name, age, gender, registered_at, is_active, total_entries, average_severity, last_entry_at, latest_severity, latest_description, high_severity_recent, rule_alert_recent}`.

## Admin (`role: admin`)

Account management only. These routes never return symptom text or model output; reading a patient's record is a clinical act and stays with doctors.

| Method | Path | Body / query | Returns |
|---|---|---|---|
| GET | `/api/admin/overview` | — | `{patients: {total, active, inactive}, doctors: {total, active}, admins: {total, active}, symptom_entries, assessments, audit_events, recent_activity}`; `recent_activity` is the newest 8 audit events |
| GET | `/api/admin/accounts` | `role=patient\|doctor\|admin`, `q`, `page`, `page_size` | `{items, total, page, page_size, pages}` |
| POST | `/api/admin/accounts` | `{role: doctor\|admin, full_name, email, password}` | 201 `{message, account}`; 409 if the email is taken, 400 with field messages |
| PATCH | `/api/admin/accounts/:role/:id` | `{full_name?, is_active?}` | `{message, account}`; 400 when an admin deactivates themselves or the last active admin |
| POST | `/api/admin/accounts/:role/:id/role` | `{new_role: doctor\|admin}` | `{message, account}`; 400 when an admin demotes themselves or the last active admin |
| GET | `/api/admin/audit` | `actor_role=patient\|doctor\|admin\|anonymous`, `action` (prefix), `page`, `page_size` | `{items, total, page, page_size, pages}` |

An account row is `{id, role, full_name, email, is_active, created_at, patient_id}`. An audit row is `{id, actor_id, actor_role, actor_name, action, target_type, target_id, detail, created_at}`.

Switching an account off keeps every record and blocks sign-in immediately, including requests made with a token issued before the switch: the auth middleware re-reads the account on every request.

## Assessments and model results

| Method | Path | Who |
|---|---|---|
| GET | `/api/assessments/:id` | the patient who owns it, or any doctor. Adds `patient_id` and `patient_name` |

## Model

| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/api/ml/info` | signed in | `{model_version, algorithm, training_rows, condition_count, symptoms, bundled_test_accuracy, dataset, limitations, disclaimer}` |
| GET | `/api/ml/symptoms` | signed in | the 132 symptom names the model accepts |

## Example: log a symptom, then ask for the trend

```bash
TOKEN=$(curl -s -X POST http://localhost:8080/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"patient@healthtrack.demo","password":"Patient1234"}' | jq -r .access_token)

curl -s -X POST http://localhost:8080/api/patients/me/symptoms \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"description":"Headache and nausea","severity":6,"duration":"2 days"}'

curl -s http://localhost:8080/api/patients/me/analytics/severity-trend \
  -H "Authorization: Bearer $TOKEN"
```
