# FL Food Inspections

Vite + React + TypeScript + Tailwind app for searching Florida restaurant
inspection reports (sourced from the public MyFloridaLicense/DBPR CSV
extracts). Search by business name, and filter/sort by county or ZIP code.

## Architecture

The app is **fully static**: `scripts/export_static.js` downloads and merges
the 7 district CSV extracts into a single compact `api/inspections.json` file
(~2MB, ~500KB gzipped), and the whole dataset is loaded once by the browser.
All searching, filtering, and sorting (by business name, county, or ZIP) then
happens client-side — there is no backend API server required at runtime.

This was a deliberate choice for **DreamHost shared hosting**: DreamHost's
shared plans do not support running Node.js or Passenger apps at all — only
VPS and Dedicated plans do (see DreamHost's "Supported and unsupported
technologies" article). A static site has no such restriction and is served
directly by Apache.

An optional Express server (`server/`) and `Dockerfile` are still included for
anyone who *does* have a VPS/Dedicated server or another Node-capable host and
wants a live-refreshing API instead — see "Alternative: VPS/Dedicated
deployment" below.

## Local development

```bash
npm install
npm run dev
```

`npm run dev` first regenerates `public/api/inspections.json` (via the
`predev` script) so the dev server has data to serve, then starts Vite.

## Building for deployment (static)

```bash
npm run build
```

This refreshes the data into `public/api/` and runs `vite build`. Vite copies
`public/` verbatim into `dist/`, so `dist/` ends up self-contained:
`index.html`, hashed JS/CSS assets, and `api/inspections.json` +
`api/counties.json`. Upload the contents of `dist/` to your web root.

## Deploying to DreamHost shared hosting

1. In the DreamHost panel, make sure the domain is set up for plain
   static/PHP hosting (the default) — do **not** try to configure it as a
   Node.js app, since shared plans don't support that.
2. From your machine (with SSH access configured):

   ```bash
   DREAMHOST_SSH=youruser@yourserver.dreamhost.com \
   DREAMHOST_PATH=/home/youruser/yourdomain.com \
   ./scripts/deploy_dreamhost.sh
   ```

   This builds the site locally and `rsync`s `dist/` to your domain's web
   root over SSH. Adjust `DREAMHOST_PATH` to match your actual domain
   directory (check the panel or run `pwd` after `cd`-ing to it over SSH).

3. Because the FL inspection data can change over time, refresh it
   periodically by re-running `./scripts/deploy_dreamhost.sh` (it always
   regenerates `api/inspections.json` before syncing). The included GitHub
   Actions workflow (`.github/workflows/refresh-and-deploy.yml`) automates
   this on a nightly schedule — set the `DREAMHOST_HOST`, `DREAMHOST_USER`,
   `DREAMHOST_PATH`, and `DREAMHOST_SSH_KEY` repository secrets to enable it.

### A note on credentials

Never commit SSH credentials, private keys, or `.rtf`/text files containing
passwords into the repository. Keep them in a password manager or as CI
secrets. `.gitignore` in this repo already excludes common secret file
patterns, but double-check before your first `git add`/`git push`.

## Alternative: VPS/Dedicated deployment (optional, live API)

If you have a DreamHost VPS/Dedicated server (or any other Node-capable
host), you can instead run the original Express API server, which fetches
and caches the CSVs server-side and polls for updates every 15 minutes:

```bash
./start.sh prod       # builds the frontend, then runs server/index.js
# or
./start.sh docker     # builds a Docker image (docker build/run)
# or
./deploy.sh           # fetch/build/restart via git+pm2/docker/node, see script for options
```

## Data sources

District CSV extracts are hosted at MyFloridaLicense (see
`scripts/export_static.js` for the URLs and `server/index.js` for the
alternative live-fetch version).

