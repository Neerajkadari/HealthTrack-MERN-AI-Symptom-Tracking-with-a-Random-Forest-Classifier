# Troubleshooting

The errors people actually hit, and what to do about each one.

## The app will not start

| What you see | What it means | What to do |
|---|---|---|
| `[db] connection attempt 5/5 failed` | The database address is wrong, or Atlas has not allowed your IP | Check `MONGODB_URI` in `server/.env`. On Atlas, Network Access must include `0.0.0.0/0` (Render) or your own IP (local) |
| `Error: listen EADDRINUSE :::8080` | Something else is using the port | `start.bat` picks 8081 automatically; otherwise set `PORT` in `server/.env` |
| `[config] JWT_SECRET is not set` | No secret, so the server made a temporary one | Set `JWT_SECRET` to a long random string. Without it every restart signs everyone out |
| `Cannot find module 'express'` | Dependencies were never installed | Run `setup.bat`, or `npm --prefix server install` |
| `vite: not found` during a build | `npm install` skipped dev dependencies because `NODE_ENV=production` | The build script installs the client with `--include=dev`; use `npm run build`, not a bare `npm install` |

## Sign-in problems

| What you see | What it means | What to do |
|---|---|---|
| "Incorrect email or password." | The email or password is wrong | Demo accounts are listed in the README |
| "Too many failed sign-in attempts. Try again in N minutes." | Five failures for that email inside ten minutes | Wait, or restart the API (the counter is in memory) |
| "This account has been deactivated. Contact an administrator." | An admin switched the account off | An admin can switch it back on from Accounts |
| "This session has been signed out." | The token was revoked by sign-out | Sign in again |
| "Your session expired. Sign in again." | Tokens last 60 minutes | Sign in again; `JWT_EXPIRES_IN` changes the window |

## Model and data questions

| What you see | What it means | What to do |
|---|---|---|
| "None of the recent entries match symptoms the model knows" | Nothing in the last entries maps onto the vocabulary | Describe symptoms in plain terms ("cough", "headache"), or pick symptoms from the list |
| A low score on a real entry | Real entries are one or two words; a training row has about ten symptoms | Expected. `npm run evaluate` shows the threshold table that explains it |
| The demo dashboards are empty | The database was never seeded | Set `SEED_DEMO=true` for one boot, or run `npm run seed` inside `server/` |
| `npm run train` overwrote model.json | That is what it does | `npm run evaluate` never writes the file; use it to inspect without changing anything |

## Deployment questions

| What you see | What it means | What to do |
|---|---|---|
| The first page load takes a minute | Render's free instance sleeps after about 15 minutes idle | Expected. Open the link once before showing anyone |
| `/api/health` says `"database":"disconnected"` | Atlas refused the connection | Check the connection string and the IP access list |
| A push did not redeploy | Auto-deploy is off, or the push went to another branch | Render deploys `main`; check the deploy log |
