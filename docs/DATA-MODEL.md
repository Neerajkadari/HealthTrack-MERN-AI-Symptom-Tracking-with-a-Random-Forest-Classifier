# Data model

Four collections. Every field below exists in `server/src/models/`.

## `users`

One document per account. Patients, doctors and admins live in the same collection, separated by `role`.

| Field | Type | Notes |
|---|---|---|
| `role` | string, `patient`, `doctor` or `admin` | indexed |
| `fullName` | string, max 120 | |
| `email` | string, unique, lower-cased | the login identity |
| `passwordHash` | string | bcrypt, cost 10 |
| `patientCode` | string, unique, sparse | `HT-P-YYYY-NNNNN`, patients only |
| `dateOfBirth` | date | patients |
| `gender` | `female`, `male`, `non-binary`, `prefer_not_to_say` | patients, optional |
| `phone` | string, max 30 | optional |
| `isActive` | boolean | checked on every request |
| `isDemo` | boolean | labels seeded accounts |
| `createdAt`, `updatedAt` | date | from Mongoose timestamps |

Indexes: `email` (unique), `role`, `patientCode` (unique, sparse).

## `auditlogs`

One row per security-relevant action. Written in the same request as the action.

| Field | Type | Notes |
|---|---|---|
| `actorId` | ObjectId → users, nullable | null for an anonymous event such as a failed sign-in with an unknown email |
| `actorRole` | string, `patient`/`doctor`/`admin`/`anonymous` | indexed with `action` |
| `action` | string, max 60 | e.g. `auth.login`, `auth.login_failed`, `patient.symptom_create`, `patient.profile_update`, `patient.assessment_manual`, `doctor.view_patient` |
| `targetType`, `targetId` | string, nullable | what the action touched |
| `detail` | string, max 300 | a short note; never clinical text |
| `createdAt` | date | indexed, newest-first reads |

## `revokedtokens`

The tokens that were signed out, so sign-out is real and not just a deleted cookie.

| Field | Type | Notes |
|---|---|---|
| `jti` | string, unique | the token's own id claim |
| `expiresAt` | date | a TTL index deletes the row once the token would have expired anyway |

`age` is computed at read time from `dateOfBirth`, never stored, so it cannot drift.

## `symptomlogs`

One document per entry. This is the core of the product; everything else is derived from it.

| Field | Type | Notes |
|---|---|---|
| `patient` | ObjectId → users | indexed |
| `description` | string, max 500 | what the patient typed |
| `severity` | integer 1-10 | validated by the API and by the schema |
| `duration` | string, max 100 | optional, free text ("2 days") |
| `notes` | string, max 2000 | optional |
| `clientRequestId` | string, max 64 | optional; makes a retry idempotent |
| `safetyFlags` | array of `{code,label,message,matchedPhrase}` | rule hits found in the patient's words |
| `createdAt` | date | server clock, not the browser's |

Indexes:

- `{patient: 1, createdAt: -1}`: the index behind every history query and the trend chart.
- `{patient: 1, clientRequestId: 1}` **unique**, with `partialFilterExpression: { clientRequestId: { $type: 'string' } }`: the idempotency guarantee. The partial filter is what lets entries saved without a request id (seeds, scripts) coexist.

## `assessments`

A saved model result, kept so a result can be shown again without re-running the model.

| Field | Type | Notes |
|---|---|---|
| `patient` | ObjectId → users | indexed |
| `symptomLogIds` | [ObjectId] | the entries the input came from |
| `inputSymptoms` | [string] | the model's own symptom names |
| `predictedCondition` | string | the top condition |
| `modelScore` | number 0-1 | share of trees voting for it, not a probability |
| `alternatives` | array of `{condition, score}` | the next three |
| `safetyFlags` | [string] | rule codes present on the inputs |
| `modelVersion` | string | e.g. `healthtrack-js-rf-200-v1` |
| `source` | `manual` or `auto` | who asked for it |
| `createdAt` | date | |

Index: `{patient: 1, createdAt: -1}`.

## `counters`

| Field | Type | Notes |
|---|---|---|
| `_id` | string | e.g. `patient-2026` |
| `seq` | number | last number handed out |

`findOneAndUpdate({$inc: {seq: 1}}, {upsert: true, new: true})` is atomic on a single document, so two simultaneous registrations cannot get the same patient number. Including the year in the key restarts numbering each January without a cleanup job.

## Why this shape

- **Documents, not joins.** A symptom entry is read as a whole and never partially updated, which is what a document store is good at. The relationships are references (`patient`), not embedded copies, because a patient has many entries and an entry belongs to exactly one patient.
- **Derived data is computed, not stored.** The trend, frequency, patterns and insights are all calculated from `symptomlogs` on request. Nothing can go stale, and every number can be recomputed by hand. The cost is a read per dashboard, which the `(patient, createdAt)` index keeps cheap.
- **The model's output is stored, its reasoning is not.** An assessment records inputs, answer, score, alternatives and model version, so an old result is explainable after a retrain. The trees themselves live in `model.json`, not in the database.

## At larger scale

- The doctor directory currently merges one `$group` aggregation over `symptomlogs` with one `users` query in memory. At tens of thousands of patients, replace it with `$lookup` from patients to a pre-aggregated stats collection, plus `$facet` for paging.
- Analytics reads the patient's whole history on each request, so the numbers match the record. At a scale where that is too slow, store a rolling per-patient summary updated on write.
- `symptomlogs` would be a good candidate for a time-series collection if writes ever dominate.
