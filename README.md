# School management application

## Requirements

- Node.js 22.5 or later (`node:sqlite` is used; no external database package is required).
- Install the project dependencies with `npm install`.

## Run locally

Start the web app and its localhost-only SQLite API together:

```powershell
npm run dev
```

The database is created automatically at `data/school.sqlite`. To use another file, set `DATABASE_PATH` before starting the API. The API binds to `127.0.0.1`; it deliberately refuses non-local addresses until authenticated network access is implemented.

For production, build the frontend and start the same server:

```powershell
npm run build
npm start
```

When a `dist` build exists, the server serves the frontend and `/api` from the same origin. Keep the SQLite file on the server's local disk; do not share the database file directly over a network folder.

## Settings persistence

The first migration creates the institution, academic-year, cycle, level, class, annual capacity, fee, service, branding, preference, and synchronization tables. Initial school structure matches the settings page. Compatible settings from the previous browser storage are imported once on first load. Amounts are stored as integer fils (`MAD` × 100); monthly tuition and the one-time-per-year registration fee are separate fee types.

`sync_outbox`, `sync_inbox`, and `sync_conflicts` provide the local foundation for later synchronization and manual conflict resolution. A remote synchronization connection and authenticated LAN/Internet access are not enabled yet.

Run the focused database tests and project checks with:

```powershell
npm test
npm run lint
npm run build
```
