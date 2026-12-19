# Interview guide

You built this, so the goal of this page is that you can defend every layer. Read it once with the code open, then practise the five answers out loud.

## The five questions you must be able to answer cold

### 1. Why JWT and not sessions?

A session stores the login on the server: the browser gets a session id, the server looks it up on every request. A JWT is signed by the server and carries the user id and role, so the server can verify it without storing anything. That is why this API can restart or scale without a shared session store.

The trade-off is honest: a token cannot be revoked before it expires, because nothing on the server remembers it. Two things limit the damage here. Tokens last 7 days, and **every request re-reads the user from MongoDB** and refuses the request if `isActive` is false, so deactivating an account takes effect immediately. Sign-out deletes the token in the browser. If real revocation were needed, I would add a `tokenVersion` field on the user and check it on each request.

Where it lives: `server/src/middleware/auth.js`, `server/src/routes/auth.js`.

### 2. What happens when I click "Save entry"?

1. React builds a body and a `clientRequestId`, and calls `POST /api/patients/me/symptoms` (`client/src/api.js`).
2. Express parses the JSON, verifies the token, loads the user, checks the role.
3. The route validates the fields (`server/src/lib/validate.js`) and runs the red-flag rules over the text (`server/src/ml/safety.js`).
4. Mongoose writes a document to `symptomlogs`. The unique partial index on `(patient, clientRequestId)` means a double click cannot create two entries.
5. `assessmentService` tries an automatic assessment: match words to the model vocabulary, build a 0/1 vector, ask the forest, save an `Assessment`. If anything there fails, it is logged and the entry still stands.
6. The response returns the entry plus the assessment; React renders the confirmation, any red-flag warning, and the model result with its score and disclaimer.

That is the whole full-stack path: a click becomes a document and comes back as a rendered card.

### 3. What does the index do for the dashboard?

The trend chart and the history ask for "this patient's entries, newest first". That is exactly `{patient: 1, createdAt: -1}`. Without it MongoDB reads every entry and sorts in memory; with it, it jumps straight to that patient's block and walks it backwards, so the query cost depends on the page size, not on how many entries exist in total.

There is a second index worth mentioning: the **unique partial** index on `(patient, clientRequestId)`. "Partial" means it only applies to documents that have the field, which is what lets seeded or scripted entries without a request id coexist with the idempotency guarantee.

Where it lives: `server/src/models/SymptomLog.js`.

### 4. How do you stop one patient reading another's?

Three layers, and only the last one matters for security:

- The patient routes are `/api/patients/me/*`. There is no patient id in the URL to change.
- Every query is scoped: `{ patient: req.user._id }` is part of the filter, not a check afterwards.
- Asking for someone else's entry by id returns **404, not 403**, because the API should not confirm that another patient's record exists.

The doctor routes are a separate tree behind `requireRole('doctor')`, and the patient code in the URL is looked up with `role: 'patient'` in the filter. The React route guard is convenience only; the server refuses the request either way.

### 5. What happens when the API is down?

The React wrapper (`client/src/api.js`) turns a failed request into an error the page shows: a failed fetch shows "Request failed", a 401 clears the stored token so the next render sends you to sign-in. Pages keep their last loaded data rather than blanking out.

On the server side, a missing database is not hidden: `/api/health` returns **503** with `database: disconnected`, which is what the platform health check reads. The server retries the database connection five times at boot with a growing delay, and exits non-zero if it never connects, so a broken deploy shows as a failed deploy instead of a half-working one.

## Code tour, file by file

| File | What to say |
|---|---|
| `server/src/index.js` | Boot order: warm the model, connect the database, seed if asked, listen, shut down cleanly on SIGTERM. |
| `server/src/app.js` | Builds the app without listening, which is what makes it testable. Middleware order: JSON, CORS, routes, JSON 404 for `/api`, static React build, SPA fallback, error handler last. |
| `server/src/config.js` | One place reads `process.env`. Same code on a laptop and on Railway. |
| `server/src/models/*.js` | Schemas plus the indexes that make the queries cheap. `toPublic()` decides what the browser may see, so a password hash cannot leak. |
| `server/src/middleware/auth.js` | Verify the token, then load the user: the token is a claim, the database row is the truth. |
| `server/src/routes/*.js` | Validate, check the role, call one service, shape the response. No business logic. |
| `server/src/services/analytics.js` | Plain arithmetic over the entries. No database calls, so it is unit tested directly. |
| `server/src/services/assessmentService.js` | The bridge between MongoDB and the model, including "never let an analysis failure lose an entry". |
| `server/src/ml/forest.js` | Gini impurity, bootstrap sampling, random feature subsets, vote share. About 150 lines. |
| `server/src/ml/model.js` | Loads `model.json`, maps names to the vector, ranks the answers. |
| `server/src/ml/safety.js` | The eight red-flag rules and the symptom synonyms. Deliberately outside the model. |
| `client/src/api.js` | The only place that calls `fetch`: headers, error shape, 401 handling. |
| `client/src/auth.jsx` | Session context; restores the session on reload by calling `/api/auth/me`. |
| `client/src/App.jsx` | Routes and the role guard. |
| `client/src/components/TrendChart.jsx` | Hand-written SVG chart: no chart library to explain. |

## Twenty likely questions

1. **Why MongoDB?** Entries are read as whole documents and rarely updated; the schema is small; and Mongoose still validates every field. The cost is no joins, which is why analytics are computed in JS.
2. **Why not store the trend?** It would go stale. Recomputing it from the entries means the chart can never disagree with the list, and the index makes the read cheap.
3. **Why is the patient code separate from the id?** A MongoDB ObjectId is unreadable and unshareable. `HT-P-2026-00007` can be read over a phone.
4. **How are patient numbers made unique?** An atomic `$inc` on a counter document; two simultaneous registrations cannot get the same number.
5. **What happens on a double submit?** Same `clientRequestId` returns the first entry with 200 instead of creating a second.
6. **Why 404 instead of 403 for someone else's record?** 403 would confirm the record exists.
7. **Why is the disclaimer in the API response, not just the UI?** So any client shows the same wording, and it cannot drift.
8. **What is the model's score?** The share of 200 trees voting for that condition. Not a probability.
9. **Why is the score often low?** A person types two words; a training row has about ten symptoms. Fewer inputs means fewer trees agree.
10. **Why keep safety rules out of the model?** A model mistake must never hide "chest pain".
11. **How do you handle a negated phrase?** A small check for "no / not / without" just before the phrase.
12. **What stops a regular-expression injection in the doctor search?** The search text is escaped before it becomes a regex.
13. **Why bcrypt and not SHA-256?** bcrypt is deliberately slow and salted, so a stolen hash table is expensive to attack.
14. **Why compare against a dummy hash when the email is unknown?** So a wrong email and a wrong password take the same time and the response cannot reveal which emails are registered.
15. **How would you scale the doctor directory?** Replace the in-memory merge with a `$lookup` from patients to a pre-aggregated stats collection, plus `$facet` for paging.
16. **What is the biggest weakness?** The model's data. It is small and regular, so the accuracy figure flatters it; real evaluation needs messier, real-world data.
17. **How do you deploy it?** Render runs the Node service, MongoDB Atlas holds the data, and the same service also serves the built React files so the app is one URL. `NODE_ENV=production` switches Express to serving `client/dist`, `MONGODB_URI` is the Atlas connection string, and the build script installs the client with its dev dependencies because Vite is only needed at build time.
18. **What did you learn rebuilding this from Python?** Document modelling: in SQL you normalise and join; here you decide what belongs in one document and accept that analytics move into application code.
19. **How does sign-out work when the token is a JWT?** The token carries a random id (`jti`). Signing out stores that id in a small collection, and every request checks it, so a copied token stops working at once instead of staying valid for an hour.
20. **Why is the failed-sign-in limit per email?** Because the account is what an attacker is trying to reach. An IP limit punishes a shared office and does nothing against someone with many addresses.
21. **What is in the audit log, and what is deliberately left out?** Who acted, what they did, to which account, and when: sign-ins, failed sign-ins, sign-outs, registrations, account changes, role changes, and a doctor opening a record. No symptom text, so the log is not a second copy of the clinical data.
22. **Why does the admin portal see so little?** Because an admin's job is access, not care. An admin creates doctor accounts and switches accounts on or off, and the admin API returns accounts and counts, never symptom text. If I had given the admin the clinical routes too, the third role would have added attack surface without adding a product capability.
20. **What would you do with two more weeks?** Playwright tests, refresh tokens, Redis for the rate limiter, a per-patient cached summary, and a bigger, messier evaluation set for the model.

## A three-minute demo script

1. Sign in as the patient (`patient@healthtrack.demo`). Point at the dashboard: the trend, the review line, the pattern notes.
2. Record a symptom: type "Itching and skin rash with mild fever", pick a severity, save. Show that it saved once and that the model answered with a score and a disclaimer.
3. Open Insights: the model's facts, its limits, the alternatives.
4. Sign out, sign in as the doctor. Overview: how many patients, how many need review. Open the patient directory, filter to "needs review", open a patient.
5. End on the API: open `/api/health` and explain that one endpoint reports the database and the model version, and that it is what the deploy checks.
