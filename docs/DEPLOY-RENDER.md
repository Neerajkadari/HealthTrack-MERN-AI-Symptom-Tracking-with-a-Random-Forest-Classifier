# Deploy on Render with MongoDB Atlas

This is the deployment this project actually uses: **MongoDB Atlas** for the database and **Render** for the web service. Both are free and neither asks for a card.

Live: https://healthtrack-mern.onrender.com

## Why this pair

Atlas is the database, Render runs the Node service, and the same Node service also serves the built React files, so the whole app sits on one URL. Render's free instance sleeps after about 15 minutes idle; the next visit takes around a minute to wake up.

## 1. Database: MongoDB Atlas (free M0)

1. Sign in at [cloud.mongodb.com](https://cloud.mongodb.com) and create a free **M0** cluster (AWS, any region near you).
2. **Database Access → Add New Database User**: username `healthtrack_app`, a generated password, role **Read and write to any database**. Keep the password: it goes into the connection string.
3. **Network Access → Add IP Address → `0.0.0.0/0`**. Render's outbound addresses are not fixed, so the free deployment allows any address. For anything real, use Render's static outbound IPs instead.
4. **Clusters → Connect → Drivers** and copy the string. It looks like:
   `mongodb+srv://healthtrack_app:<password>@cluster0.xxxxx.mongodb.net/`

## 2. App: Render web service

1. Push the repository to GitHub.
2. On [dashboard.render.com](https://dashboard.render.com): **New → Web Service**, pick the repository.
3. Settings:
   - **Language** Node, **Branch** `main`, **Region** whichever is closest to the database.
   - **Build Command** `npm run build`
   - **Start Command** `npm start`
   - **Instance type** Free
4. Environment variables:

| Key | Value |
| --- | --- |
| `MONGODB_URI` | the Atlas string with the password filled in, plus `/healthtrack?retryWrites=true&w=majority` |
| `MONGODB_DB` | `healthtrack` |
| `JWT_SECRET` | a long random string (32+ characters) |
| `NODE_ENV` | `production` |
| `SEED_DEMO` | `true` for the first boot, so the demo accounts and sample entries exist |

5. **Create Web Service**. The first build takes a few minutes.

Render injects `PORT` itself; do not set it.

## 3. Check it

- `https://<service>.onrender.com/api/health` should return `{"status":"ok","database":"connected", ...}`.
- The sign-in page should load, and both demo logins should work: `doctor@healthtrack.demo` / `Doctor1234` and `patient@healthtrack.demo` / `Patient1234`.

## Notes that cost time if you skip them

- **`NODE_ENV=production` is required.** Express only serves the React build when it is set. Render does not set it for you.
- **`vite` is a dev dependency.** With `NODE_ENV=production` in the environment, `npm install` skips dev dependencies, so the build script installs the client with `--include=dev`. Without that, the build fails with `vite: not found`.
- **Free instances sleep.** First request after idle takes about a minute. Open the link once before sharing it.
- **Every push to `main` redeploys.** `SEED_DEMO=true` is safe to leave on: seeding reuses existing accounts and only adds entries when a patient has none.

## If you would rather use Railway

`docs/DEPLOY-RAILWAY.md` describes the one-project Railway setup (a MongoDB service plus the Node service) and `railway.json` still holds its build and start commands. The code is identical; only the dashboard differs.
