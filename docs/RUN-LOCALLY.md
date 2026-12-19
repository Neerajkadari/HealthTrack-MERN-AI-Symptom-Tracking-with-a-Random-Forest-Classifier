# Run it locally

## Windows: two double-clicks

Extract the zip, then:

### 1. `setup.bat` (once)

Double-click it. It works through six steps and tells you what it finds:

| Step | What it checks | If something is missing |
|---|---|---|
| 1 | Node.js 20 or newer | Offers to install it with `winget`; otherwise opens the download page |
| 2 | npm | Points you back at the Node.js installer |
| 3 | Every project file the app needs (package files, `.env.example`, the trained model, the training data, the client sources) | Lists each missing file by name. Those come with the project, so it asks you to re-extract the zip or pull from GitHub |
| 4 | `server\.env` | Copies it from `.env.example` |
| 5 | Dependencies | **Asks first**, then installs server and client packages |
| 6 | The model, the web build, and the database | Retrains the model if it is missing, builds the web app, and **asks** before downloading the built-in MongoDB (about 80 MB, one time) |

Nothing is downloaded or installed without a `Y`. At the end it prints the next step.

### 2. `start.bat` (every time)

Double-click it. It:

1. Checks setup has been run (dependencies, `server\.env`, web build).
2. Picks a free port: 8080, or 8081 if 8080 is already in use.
3. Starts the database:
   - **built-in mode** if `MONGODB_URI` in `server\.env` is empty: launches a MongoDB inside the project, waits for it to be ready, and reuses one that is already running;
   - **configured mode** if `MONGODB_URI` is set: uses that database and starts nothing local.
4. Starts the web server on that port.
5. Waits until `http://localhost:<port>/api/health` answers `"status":"ok"`, then opens the browser.

Two windows open and stay open: **HealthTrack database** and **HealthTrack app**. Close both to stop everything. The app window shows the API log; the database window shows the connection string and the data folder.

### Where the data lives

- Built-in mode: `server\.data\mongo`. It survives restarts. **To start empty, close both windows and delete `server\.data`.**
- Configured mode: wherever your MongoDB is (Atlas, Railway, a local install).

The folder takes about 300 MB once MongoDB has run (WiredTiger preallocates its journal). That is normal.

### Switching to your own MongoDB (for example Atlas)

Open `server\.env` in Notepad, set the line:

```
MONGODB_URI=mongodb+srv://user:password@cluster0.xxxxx.mongodb.net/?retryWrites=true
```

Save, then run `start.bat` again. It now says "Database: the MongoDB configured in server\.env" and does not start the built-in one. Run `npm run seed` once if you want the demo accounts in that database.

### Common Windows problems

| Problem | Fix |
|---|---|
| `'node' is not recognized` | Node.js is not installed, or the window was open before it was installed. Close all windows, open a new one, run `setup.bat` again. |
| `setup.bat` says files are missing | The zip was not fully extracted. Extract it again into a fresh folder. |
| `npm install` fails | No internet, a proxy, or antivirus blocking npm. Fix that and run `setup.bat` again. |
| The database window closes immediately | Something already uses port 27018. Close the other window, or set `LOCAL_DB_PORT=27019` in `server\.env`. |
| The app window closes immediately | Open it before it closes: the message says what is wrong, usually a missing `server\.env` or a database that did not start. |
| The page loads but says "Failed to fetch" | The app window is not running. Start it again with `start.bat`. |
| Port 8080 busy | Nothing to do: `start.bat` moves to 8081 and prints the URL. |

## macOS or Linux

```bash
npm run build                       # install everything and build the web app
cp .env.example server/.env         # settings (MONGODB_URI empty = built-in database)
npm run dev:db                      # terminal 1: built-in MongoDB on 27018
MONGODB_URI=mongodb://127.0.0.1:27018 npm run dev:server   # terminal 2: API on 8080
npm run dev:client                  # terminal 3: React on 5173
```

Open http://localhost:5173. The dev server proxies `/api` to 8080, so the paths match production.

To run it as one process, the way Railway does:

```bash
npm run build
NODE_ENV=production npm start       # http://localhost:8080
```

## Demo accounts

| Role | Email | Password |
|---|---|---|
| Doctor | `doctor@healthtrack.demo` | `Doctor1234` |
| Patient | `patient@healthtrack.demo` | `Patient1234` |
| Patient | `aarav@healthtrack.demo` | `Patient1234` |
| Patient | `meera@healthtrack.demo` | `Patient1234` |

Created by `npm run seed`, or automatically on the first boot with `SEED_DEMO=true`.

## Tests

```bash
npm test
```

Runs the 42 API and model tests against an in-memory MongoDB. No database setup needed.
