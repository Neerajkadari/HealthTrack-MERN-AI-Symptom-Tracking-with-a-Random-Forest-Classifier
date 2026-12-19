> **Note:** this project is deployed on **Render with MongoDB Atlas**. See [DEPLOY-RENDER.md](DEPLOY-RENDER.md) for the steps actually used. This file is kept for anyone who prefers Railway.

# Deploy on Railway

One project, two services:

- **MongoDB** (Railway's database template)
- **HealthTrack** (the Node app, which also serves the React build)

Result: one dashboard and one URL, full MERN. Railway's Free plan gives **$5 of usage credit per month with no credit card**. A sleeping service wakes on the first request, which takes a few seconds.

## Before you start

- The code is on GitHub (your own repository).
- A Railway account, signed in with GitHub or Google.

## Step 1: create the project and add MongoDB

1. Go to [railway.com](https://railway.com) → **New Project** → **Deploy from GitHub repo** → pick your HealthTrack repository. Railway starts a first build; it will fail for now because there is no database yet. That is expected.
2. On the project canvas click **+ New** → **Database** → **MongoDB** (or **Template** → search "MongoDB"). Wait until the MongoDB service shows **Active**.
3. Click the MongoDB service → **Variables** tab. Find the variable that holds the connection string. It is usually called **`MONGO_URL`** (older templates: `MONGO_URL` / `MONGO_PUBLIC_URL`; some call it `MONGODB_URI`). You will reference it in the next step, so you do not need to copy it.

## Step 2: configure the app service

Click the **HealthTrack** service (the one built from your repo) → **Variables** → **+ New Variable**, and add:

| Variable | Value | Why |
|---|---|---|
| `MONGODB_URI` | `${{MongoDB.MONGO_URL}}` | Reference to the database service. Type it exactly, including the `${{ }}`. Railway replaces it with the private connection string. **If your MongoDB service is named something else, use that name instead of `MongoDB`.** If the template's variable is named differently, reference that name instead, e.g. `${{MongoDB.MONGODB_URI}}`. |
| `MONGODB_DB` | `healthtrack` | Which database inside MongoDB to use. |
| `JWT_SECRET` | a long random string, 32+ characters | Signs login tokens. Without it the server warns and uses a per-process secret, which signs everyone out on each deploy. |
| `NODE_ENV` | `production` | Makes Express serve the React build. |
| `SEED_DEMO` | `true` | Creates the demo accounts and sample data on the first boot. Set it back to `false` afterwards (the seed is idempotent, so leaving it is safe too). |

Do **not** set `PORT`; Railway injects it.

## Step 3: confirm the build settings

`railway.json` in the repository root already tells Railway what to do:

- build command: `npm run build` (installs server and client dependencies, builds React into `client/dist`)
- start command: `npm start` (`node server/src/index.js`)
- health check: `/api/health`

Nothing to change in the dashboard unless Railway shows a different start command; if it does, set it to `npm start`.

## Step 4: give it a public URL

App service → **Settings** → **Networking** → **Generate Domain**. Open the URL.

You should see the sign-in page. Then check the API directly:

```
https://<your-domain>/api/health
```

Expected:

```json
{ "status": "ok", "database": "connected",
  "model": { "version": "healthtrack-js-rf-200-v1", "trees": 200 } }
```

If `database` is not `connected`, the `MONGODB_URI` reference is wrong. See the troubleshooting table below.

## Step 5: sign in

| Account | Email | Password |
|---|---|---|
| Doctor | `doctor@healthtrack.demo` | `Doctor1234` |
| Patient | `patient@healthtrack.demo` | `Patient1234` |

(The sign-in page has buttons that fill these in.) The demo accounts exist only if `SEED_DEMO=true` was set for at least one boot.

## Step 6: after the first deploy

- Set `SEED_DEMO` to `false`.
- Every `git push` to the connected branch redeploys automatically.
- To retrain the model, run `npm run train` locally, commit the new `server/src/ml/model.json`, and push.

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Deploy fails at `npm run build` | A client or server dependency failed to install | Open the build log; run `npm run build` locally to reproduce |
| App crashes with "Cannot read properties of undefined" at boot | `MONGODB_URI` is empty or misspelled | Check the reference: `${{MongoDB.MONGO_URL}}` must match the database service's name and variable name exactly |
| `/api/health` returns 503 with `database: disconnected` | MongoDB service is still starting, or the reference points at a public URL blocked by Railway | Wait a minute, then confirm you used the private variable, not the public one |
| Site loads but every page is blank | The build did not run, so `client/dist` is missing | Check that the build command is `npm run build` and `NODE_ENV=production` is set |
| Refreshing `/doctor/patients` gives a 404 | Express is not serving the SPA fallback | Confirm `NODE_ENV=production`; the fallback only runs in production |
| Everyone is signed out after each deploy | `JWT_SECRET` is not set | Set it once and keep it |
| First visit after an idle period is slow | Free-plan services sleep | Expected; the first request wakes the service |
