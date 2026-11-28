# RentalHRM — Rental House Management

A lightweight Next.js web app for managing rental apartments and rooms: tenants, contracts,
monthly utility consumption (water & electricity), rent + utility payments, and a full activity
history — with role-based access control.

## Tech stack

- **Next.js 16** (App Router, Server Components, Server Actions, Turbopack)
- **TypeScript**, **Tailwind CSS 4**, **lucide-react** icons
- **Prisma 6** + **SQLite** (single-file database, zero external setup)
- **NextAuth v5 (Auth.js)** with the Credentials provider, optional **Google** sign-in (configured
  in the UI), authenticator-app **2FA**, and JWT sessions, workspace-aware login
- **qrcode** (server-side QR generation) + **html5-qrcode** (browser camera scanning)
- Installable **PWA** (web app manifest + service worker)
- **Vitest** unit, integration and security tests with saved reports in `test-reports/`
- **Docker-ready** — multi-stage `Dockerfile` + `docker-compose.yml`, built locally, listening on
  port 80 inside the external `tunnel_net` network

## Features

- **Multi-tenant workspaces** — the whole app is organized into isolated **workspaces**, each
  with its own apartments, users, currency, facilities, rates and permissions. A **Super Admin**
  (no workspace of their own) can see every workspace from a dedicated `/super-admin` area,
  create new workspaces with their first administrator, enable/disable a workspace, and **enter**
  any workspace to view and manage it exactly like that workspace's Administrator (a banner
  makes it obvious when they're doing this, with a one-click "Exit to Super Admin"; every action
  taken this way is still attributed to the Super Admin in the activity log). An **Administrator**
  can create additional, fully separate workspaces for themselves (reusing the same email/password),
  switch between all of them instantly from a dropdown in the header (no re-entering a password) or
  from **Workspaces** in the navigation, set one as their default so login goes straight there, and
  manage Manager/Staff/Viewer accounts within their own workspace.
- **Sign in with just email + password** — the login form never asks which workspace up front. If
  that email + password matches more than one account (e.g. an Administrator of several
  workspaces, or someone who's both a workspace user and the Super Admin), a quick "continue as…"
  step lists only the accounts it's actually valid for, with an optional "remember this as my
  default" so it's skipped next time.
- **Self-service sign-up + setup wizard** — anyone can create their own workspace from `/signup`
  (workspace name, their name, email, password) without needing an invite (this page can be
  disabled per-deployment via `ALLOW_SELF_SIGNUP=false`, so only the Super Admin creates
  workspaces — see "Environment variables"). They're signed in automatically and walked through
  a 5-step **setup wizard** (`/setup`): currency, first apartment, first room, water/electricity
  utility rates, then a summary of what was configured.
  Every step can be skipped and finished later — a banner reminds the Administrator to finish
  setup until they do.
- **Apartments** — create/edit apartment buildings, an optional map link (opens the location in
  a new tab), see all rooms and how many people currently live there.
- **Rooms** — size, type, floor, floor plan link, facilities (AC, kitchen, Wi-Fi, ...), rental fee,
  status (vacant / occupied / maintenance).
- **Contracts** — start a contract (tenant, occupant count, deposit, rent, period), end it, or
  terminate it early with a reason. Full contract history is kept per room, including multiple
  attached contract documents (PDF or image) with small, low-quality thumbnails for fast loading.
  A contract can also opt into **fixed / pre-paid utilities**: tick the box and enter a flat
  monthly price for water and/or electricity. Whichever price is left blank keeps that utility on
  the normal dynamic (post-paid, metered) billing, so a contract can mix the two — e.g. a fixed
  water fee with electricity still billed by meter.
- **Lease agreement PDF** — starting a contract auto-generates a print-ready agreement from the
  workspace's contract template (**Settings → Contract template**). The built-in template is a
  bilingual Khmer / English *House Lease Agreement* (Kingdom of Cambodia header, Party A / Party B,
  12 articles, signature blocks). The landlord (Party A) details are entered once on the same page,
  and the tenant's nationality on the Start-contract form. Placeholders cover Khmer dates and
  numerals and amounts in words, e.g. `{{rentalFeeKm}} ({{rentalFeeWordsKm}})` →
  "៣០០$ (បីរយដុល្លារអាមេរិកគត់)". The editor lists every placeholder and markup rule, and has a
  live preview. A workspace that already customized its template keeps it until it clicks
  **Reset to default**.
- **Utility consumption** — record monthly water & electricity meter readings per room. Usage is
  automatically multiplied by the current per-unit rate to compute the monthly utility cost —
  unless that utility is fixed in the room's active contract, in which case the reading is still
  recorded for history but the agreed flat price is charged instead.
  Each room has a printable **QR code** that deep-links straight to its reading form, and a
  **Scan QR** button opens the device camera to jump to the right room instantly. **Export QR
  codes** on the Utilities page turns whatever the page is currently filtered to (every room, one
  apartment, or a single room) into a print-ready A4 PDF — six cut-out cards per page, each with
  the room number, apartment name and address next to its QR code.
- **Multi-currency display** — an administrator can switch their workspace between USD and
  Cambodian Riel (KHR); all amounts are stored in USD and converted for display using a
  configurable exchange rate.
- **Payments** — rent + utility cost are combined automatically into one payment per room/month.
  A dedicated Payments page lets you filter by status, month, and either a whole apartment or a
  single room (filters apply instantly as you change them), generate missing invoices, and mark
  payments as paid/overdue. Generated invoices already include any fixed utility fees (they're
  known up front, no meter reading needed); metered utilities are added when the reading is
  recorded.
- **Dashboard reminders** — a "Needs attention" section (and a header notification badge) surfaces
  overdue payments, rooms missing this month's utility reading, and contracts expiring within 30
  days, each linking straight to the fix.
- **Activity log** — every create/update/delete, contract change, utility entry and payment status
  change is recorded with who did it and when, filterable by entity type and by either a whole
  apartment or a single room.
- **Access control** — a 5-tier role hierarchy (`Super Admin → Admin → Manager → Staff →
  Viewer`), with a fully **customizable permission matrix** per workspace: an administrator can
  check/uncheck exactly what Manager/Staff/Viewer can do from **Settings → Roles & permissions**
  (Administrators always keep full access, so it's impossible to lock every admin out). Every
  signed-in user has a **"My access"** page explaining exactly what their role can and cannot do.
- **Navigation** — breadcrumbs on every page, a horizontal top nav bar on desktop and an
  always-visible icon strip on mobile (both highlight the right section even on sub-pages), and a
  version/release-date footer.
- **Mobile-friendly & installable** — responsive card layouts for tables on small screens, a 2×2
  stat grid on the dashboard, and a web app manifest + service worker so the app can be installed
  to a phone's home screen ("Add to Home Screen" / PWA install).
- **Maintenance mode** — the Super Admin can lock the whole platform from `/super-admin` before
  running an update, a migration or a restore: everyone else is parked on a "system is being
  updated" page (with an optional custom note like "back around 9pm") while the Super Admin keeps
  full access — see "Updating a running deployment".
- **Pagination** — every list view is paginated (10/30/50/100 rows per page, remembered per
  browser via a cookie) so pages stay fast even with a lot of data.

### Accounts, security and licensing

- **First user becomes the administrator** — on a brand-new installation (no administrator yet)
  `/signup` turns into "Create the administrator account": the very first person to sign up (with
  a password, or with Google once configured) becomes the platform administrator (Super Admin).
- **Approval for new registrations** — after that, people who register themselves (only when
  `ALLOW_SELF_SIGNUP=true`) get their own workspace but stay **pending**: they can sign in, but the
  whole app is greyed out and every action is refused until the administrator approves them under
  **Super Admin → Users** (a badge in the header counts pending registrations).
- **User management** — **Super Admin → Users** lists every account on the platform with search
  and filters (pending / expired / deactivated). The administrator can add users to any workspace,
  remove users, reset passwords, reset a user's 2FA, deactivate/activate, approve, set an
  **expiration date**, or **renew** an account by a number of days. Workspace administrators can
  also remove users and reset passwords inside their own workspace.
- **Account expiration** — when a (non-administrator) account passes its expiry date it can still
  sign in, but every feature is greyed out and disabled (the UI is `inert` and the server rejects
  every write) until it is renewed. Accounts without an expiry date never expire.
- **License keys** — **Super Admin → License keys** generates single-use keys
  (`HRM-XXXXX-XXXXX-XXXXX-XXXXX`) with any duration (presets or a custom number of days, up to
  10 years), optionally in batches with a note. Keys are shown once and stored only as SHA-256
  hashes; unused keys can be revoked. An expired user enters a key on **My account** to reactivate
  (time is added on top of any remaining time); the administrator can also renew directly without
  a key.
- **Google Single Sign-On** — the administrator enters the Google OAuth client ID and client
  secret in **Super Admin → Settings** (the secret is encrypted at rest with AES-256-GCM). It takes
  effect within seconds — no restart or environment variable. A verified Google email signs in to
  the matching account(s); unknown emails follow the sign-up rules above.
- **Two-factor authentication (all users)** — every account, including the administrator, can
  turn on authenticator-app 2FA (Google Authenticator, Microsoft Authenticator, 1Password, ...)
  from **My account** by scanning a QR code and confirming a code. After the password or Google
  step, the session is parked on `/two-factor` until a valid code is entered. The administrator can
  reset a user's 2FA if they lose their phone.
- **Brute-force protection** — sign-in, 2FA codes and license redemption are rate limited.

### Experience

- **Onboarding tour** — new users get a spotlight tour of the main areas on their first sign-in
  (a different tour for the administrator). The compass button in the header, or **My account →
  Take the tour**, restarts it at any time.
- **Dark mode and light mode** — a Light / Dark / Match-system switch on every page (sign-in,
  app, admin area, account page), remembered per browser and applied before first paint.
- **Professional icons, no emojis** — every input field has an icon next to or inside it
  (enforced by an automated test, which also rejects any emoji in the source).
- **Version everywhere** — the current version and release date are shown on the sign-in page,
  the landing page, inside the app, the admin area and the account page.
- **Landing page** — signed-out visitors to `/` see a public landing page (enabled by default);
  the administrator can switch it off in **Super Admin → Settings**, sending visitors straight to
  sign-in.
- **Updates show up immediately** — HTML is never cached, static assets are content-hashed, the
  service worker is re-checked on every load, and open tabs poll `/api/version`: when a new build
  goes live they clear the service-worker caches and reload themselves. Sessions from before an
  update keep working (new session fields are optional) and sessions belonging to removed or
  deactivated accounts are cleared automatically instead of looping.

## Getting started

### Prerequisites

- Node.js and npm installed.
- Windows PowerShell opened as your normal user.
- Docker Desktop (only if you plan to deploy via Docker — see "Docker deployment" below).

### First-time setup (Windows PowerShell)

```powershell
Set-Location C:\Project\hrm

# Run once if PowerShell reports that npm.ps1 cannot be loaded.
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned -Force

# Verify Node.js and npm are available.
node --version
npm --version

# Install the project dependencies.
npm install

# Prepare and seed the local SQLite database.
npm run db:migrate
npm run db:seed

# Start the development server.
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). You'll be redirected to `/login`.

The execution-policy command changes only the current Windows user's policy. If you cannot
change that policy, run npm through `npm.cmd` instead:

```powershell
npm.cmd install
npm.cmd run dev
```

### Daily development

The quickest way to start working: one command handles the execution-policy fix,
installs dependencies if missing, applies migrations/seed if the database doesn't
exist yet, then starts the dev server.

```powershell
npm run start:project
```

Or, if setup is already done, just:

```powershell
npm run dev
```

Press `Ctrl+C` in the terminal to stop the development server.

### Cleaning build output

Removes generated/compiled files (`.next`, `*.tsbuildinfo`, `next-env.d.ts`) so the
project folder stays minimal. Safe to run any time — everything is regenerated on
the next `npm run dev` / `npm run build`.

```powershell
npm run clean
```

To also remove `node_modules` for a fully minimal checkout (you'll need `npm install`
again afterwards):

```powershell
npm run clean:all
```

### Production build (without Docker)

`npm run dev` is only for local development (unoptimized, hot-reloading). For a real
deployment, build the app once and run the optimized production server instead:

**1. Set production environment variables.** Don't reuse the local dev `.env` — it has a
placeholder `AUTH_SECRET` meant only for `npm run dev`. Create a separate `.env.production`
(or set real environment variables on the host) with:

```
DATABASE_URL="file:./prod.db"
AUTH_SECRET="<generate a long random string>"
NEXTAUTH_URL="https://your-domain.com"
```

Generate `AUTH_SECRET` in PowerShell (optional — if it's left out, the app generates one on
first start and stores it in `data/.auth-secret`; see "Environment variables"):

```powershell
$bytes = New-Object byte[](32)
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
[Convert]::ToBase64String($bytes)
```

**2. Install dependencies and apply database migrations non-interactively.**

```powershell
npm ci
npm run db:migrate:deploy
```

**3. Build the optimized production bundle.**

```powershell
npm run build
```

**4. Start the production server.** `next start` (unlike `next dev`) runs the compiled,
optimized build — no hot-reload, no dev overlay:

```powershell
npm run start
```

By default this listens on port `3000` on all interfaces. To use a different port, either
set the `PORT` environment variable or pass `-- -p <port>`:

```powershell
$env:PORT = 8080
npm run start
```

**5. Keep it running.** `npm run start` runs in the foreground and stops if the terminal
closes or the process crashes. For a real deployment, run it under a process manager that
restarts it automatically and starts it on boot — e.g. [pm2](https://pm2.keymetrics.io/):

```powershell
npm install -g pm2
pm2 start npm --name rentalhrm -- run start
pm2 save
```

Prefer an isolated, reproducible deployment instead? See "Docker deployment" below — it
wraps all of the steps above (migrations, build, start, restart policy) into a single
`docker compose up`.

### Creating the Super Admin account (production)

The Super Admin is the one account that belongs to no workspace and can see/manage every
workspace on the platform (see "Demo accounts" below for what it can do).

**Easiest: first sign-up.** On a fresh database with no Super Admin, open `/signup` (or click
"Create the administrator account" on `/login`): the first account created there becomes the
Super Admin. Every later self-registration only creates a workspace **Administrator**, pending
approval. `npm run
db:seed` does create a Super Admin, but with a hardcoded demo password and a pile of
unrelated sample data, so it's dev/demo-only and unsuitable for production.

**Alternatively**, use `prisma/create-super-admin.ts` (via `npm run db:create-super-admin`), which
only ever touches the Super Admin account and always requires a real name/email/password
supplied through environment variables — nothing hardcoded, no demo data:

```powershell
$env:SUPER_ADMIN_NAME = "Jane Doe"
$env:SUPER_ADMIN_EMAIL = "jane@example.com"
$env:SUPER_ADMIN_PASSWORD = "<a strong, unique password>"
npm run db:create-super-admin
```

Run this once after `npm run db:migrate:deploy` has created the database schema. Sign in
at `/login` with the email/password above — since that email isn't used anywhere else, you'll
go straight in with no extra step.

Re-running the command with the same email updates that Super Admin's name/password
instead of creating a duplicate, so it also works as a password-reset tool if you ever
need to rotate the credentials.

### Demo accounts (created by `npm run db:seed`) — or start fresh at `/signup`

RentalHRM is multi-tenant: every account except the Super Admin belongs to a **workspace**
(a fully isolated "system" with its own apartments, users, and settings).

You don't have to seed demo data to try the app — open
[http://localhost:3000/signup](http://localhost:3000/signup) to create your own workspace
and administrator account, then follow the setup wizard (unless `/signup` has been disabled
via `ALLOW_SELF_SIGNUP=false` — see "Environment variables" below — in which case a Super
Admin must create workspaces from `/super-admin` instead). If you'd rather explore with
ready-made sample data instead, run `npm run db:seed` and use these accounts — just email +
password, no workspace to pick since none of these emails are reused elsewhere:

| Role          | Email               | Password    |
| ------------- | -------------------- | ----------- |
| Super Admin   | superadmin@hrm.local | SuperAdmin123! |
| Administrator | admin@hrm.local      | Admin123!   |
| Manager       | manager@hrm.local    | Manager123! |
| Staff         | staff@hrm.local      | Staff123!   |
| Viewer        | viewer@hrm.local     | Viewer123!  |

- **Super Admin** signs in the same way as everyone else — just email + password. They see every
  workspace on the platform (Settings are replaced by a `/super-admin` area), can create new
  workspaces (each with its own first administrator), and can click **Enter workspace** on any
  workspace's detail page to work inside it exactly like its Administrator — full view/modify
  access, with a banner and one-click **Exit to Super Admin** to leave.
- Every other role signs in with just their email and password too. If that email + password is
  valid for more than one account (e.g. an Administrator who's created several workspaces for
  themselves, or someone who happens to be both the Super Admin and a workspace user), a quick
  "continue as…" step lists only the matching accounts — with an optional "remember this as my
  default workspace" so it's skipped on future logins. Once signed in, switch workspaces anytime
  from the dropdown in the header or from **Workspaces** in the navigation — no password needed
  again, since it's only ever offering accounts already proven valid at sign-in.
- An Administrator can create additional, fully separate workspaces for themselves from
  **Workspaces** in the navigation — it appears in the switcher immediately, no need to log out
  and back in.
- Within a workspace, an Administrator can create Manager/Staff/Viewer (and other
  Administrator) accounts from **Users**, and fine-tune exactly what each role can do from
  **Roles & permissions**.

## Environment variables

Copy `.env` (already included with sane local defaults) and adjust for production:

```
DATABASE_URL="file:./dev.db"
AUTH_SECRET="<generate a long random string>"
NEXTAUTH_URL="https://your-domain.com"
ALLOW_SELF_SIGNUP="true"
```

- `ALLOW_SELF_SIGNUP` — controls whether the public `/signup` page (self-service
  workspace + administrator creation) is reachable once an administrator exists. Defaults to
  **enabled** when unset. Self-registered accounts stay pending until the administrator approves
  them. Set to `"false"` to disable it entirely — the "Create your workspace" link disappears
  from `/login` and `/signup` itself redirects away — so the only way to add people is the
  Super Admin's **Users** page or **New workspace** button, making
  every user in the system one the Super Admin explicitly created. (On a brand-new database
  `/signup` is always available so the first administrator can be created.)
- `AUTH_SECRET` — **optional.** Signs sessions and derives the key that encrypts stored secrets
  (the Google client secret and 2FA seeds). When it is unset or still a template placeholder,
  the app generates a strong random secret on first start and keeps it in
  `<DATA_DIR>/.auth-secret` (`data/.auth-secret` locally, `/app/data/.auth-secret` on the Docker
  data volume), so sessions survive restarts. Set it explicitly only if you want to manage it
  yourself (e.g. several servers sharing one database). Changing or deleting it signs everyone
  out, and means re-entering the Google client secret and users re-enrolling 2FA.
- `DATA_DIR` — where runtime data such as the generated secret lives (default `./data`).
- `NEXTAUTH_URL` — **optional.** Leave it unset: every link and redirect (sign-in, sign-out,
  access redirects, QR codes, Google's redirect URI) uses the domain the browser requested, taken
  from the tunnel's `Host` / `X-Forwarded-Host` and `X-Forwarded-Proto` headers. Empty and
  localhost values (`http://localhost:3000`, `127.0.0.1`, `0.0.0.0`) are ignored, so an old value
  can never send users to localhost. Set it only to force one canonical public URL.
- Google sign-in needs **no** environment variables: configure it in **Super Admin → Settings**.
  Its redirect URI is `https://<your domain>/api/auth/callback/google` (shown on that page).

## Docker deployment

The app ships with a production-ready multi-stage `Dockerfile` and a `docker-compose.yml`
that persist the SQLite database and uploaded contract documents in named volumes, so
they survive image rebuilds and container restarts.

Deployment rules this setup follows:

- **Built locally.** The `app` image is always built from this repository on the server
  (`build:` + `pull_policy: build`); Compose never tries to pull an application image from
  Docker Hub, so there are no "missing image" errors. (Only the `node:20-alpine` base image
  is fetched by `docker build`.)
- **Port 80 inside, nothing on the host.** The app listens on port `80` in its container and
  no `ports:` are published. It joins the external Docker network **`tunnel_net`**, where your
  tunnel / reverse proxy container (for example `cloudflared`) reaches it at `http://app:80`.
- **No auto-updater.** Nothing in `Dockerfile` or `docker-compose.yml` updates the app on its
  own; you decide when to rebuild (see "Updating a running deployment").

| Service | Image | Network | Role |
| --- | --- | --- | --- |
| `app` | `rentalhrm:local`, built from source | `tunnel_net` (external) | Next.js + Prisma + SQLite on port 80 |

### Prerequisites

- Docker Engine 20.10+ with the `docker compose` plugin (Docker Desktop on Windows/macOS).
- The shared network, created once per host:

  ```powershell
  docker network create tunnel_net
  ```

- A tunnel or reverse proxy container attached to `tunnel_net` that forwards your public
  hostname to `http://app:80` (e.g. a Cloudflare Tunnel ingress rule `service: http://app:80`).

### Step-by-step

**1. Copy the Docker env template and fill in real values.**

```powershell
Copy-Item .env.docker.example .env.docker
```

Open `.env.docker` and set:

- `AUTH_SECRET` — **optional.** Leave it empty and the container generates a strong secret on
  first start, stored on the `db-data` volume (`/app/data/.auth-secret`), so it survives
  rebuilds. `docker compose up` works even with no env file at all. To manage it yourself,
  generate one in PowerShell:

  ```powershell
  $bytes = New-Object byte[](32)
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  [Convert]::ToBase64String($bytes)
  ```

  (or `openssl rand -base64 32`). It also encrypts stored secrets, so keep it stable.
- `NEXTAUTH_URL` — **optional; leave it empty.** The app then uses the domain each request
  arrives on through your tunnel, so it never redirects to `localhost`.
- `ALLOW_SELF_SIGNUP` — `false` (default) means only the administrator adds people; `true`
  lets people register their own workspace, pending the administrator's approval.

**2. Run the pre-deployment checks, then build and start.**

```powershell
npm run deploy        # runs npm test + npm run test:security, then docker compose up -d --build
```

or, without the checks:

```powershell
docker compose --env-file .env.docker up -d --build
```

This builds the image locally, creates the `db-data` and `uploads-data` volumes, applies
database migrations automatically, and starts the app in the background.

**3. Check it's running.**

```powershell
docker compose --env-file .env.docker ps
docker compose --env-file .env.docker logs -f app
```

**4. Create the administrator.** Open your public URL and click **Create the administrator
account** — on an empty database the first sign-up becomes the Super Admin. (The
`create-super-admin` script still works too:
`docker compose --env-file .env.docker exec -e SUPER_ADMIN_NAME=... -e SUPER_ADMIN_EMAIL=... -e SUPER_ADMIN_PASSWORD=... app npx tsx prisma/create-super-admin.ts`.)

**5. Configure the platform** in **Super Admin → Settings**: Google sign-in (client ID +
secret, redirect URI shown on the page) and the landing page toggle. Then turn on 2FA for
the administrator account under **My account**.

To explore with sample data instead (hardcoded demo passwords — never in a real deployment):

```powershell
docker compose --env-file .env.docker exec app npx prisma db seed
```

**6. Stop it** (data is preserved in the volumes):

```powershell
npm run docker:down          # stops the app container
npm run docker:down:all      # docker compose down (volumes are kept)
```

### Updating a running deployment

```powershell
# 1. In the app: sign in as Super Admin -> /super-admin -> "Maintenance mode" ->
#    (optionally type a note) -> "Turn on maintenance mode".
#    Everyone else is locked out from this moment; you keep working normally.

# 2. Pull/copy the new code, run the checks, then rebuild and restart the app:
npm run deploy

# 3. Back in /super-admin, click "Turn off maintenance mode".
```

`docker-entrypoint.sh` applies any new database migrations as the new container boots.
Open browser tabs notice the new release through `/api/version` and reload themselves, so
nobody keeps running stale code or cached assets after the update. While the container is
restarting, the tunnel shows its own "origin unavailable" page for those few seconds.

### What the container does on every start

`docker-entrypoint.sh` starts as root only to repair ownership of the data volumes (any file or
folder not owned by the app user — for example the root-owned `maintenance` folder an older
release left inside `db-data`), then re-executes itself as the unprivileged `nextjs` user with
`su-exec`. As `nextjs` it checks the data and upload directories (the maintenance flag directory
falls back to a temporary one with a warning if it is still not writable, since it is only a
cache of a database setting), runs `prisma migrate deploy` (safe, non-interactive — only applies
migrations that haven't run yet), enables SQLite write-ahead logging, then starts the server on
port 80.

### Persistent data

| Volume | Mounted at | Contains |
| --- | --- | --- |
| `db-data` | `/app/data` | the SQLite database (`prod.db`) and the maintenance-mode flag |
| `uploads-data` | `/app/data/uploads` | uploaded contract documents and payment QR images |

> **Upgrading from an older deployment:** the previous setup also had a `proxy` (nginx)
> container, an optional `watchtower` container and a `maintenance-data` volume. They are no
> longer used; after `docker compose up -d --build --remove-orphans` you can delete the old
> volume with `docker volume rm <project>_maintenance-data`. The maintenance flag is rebuilt
> from the database automatically, and the root-owned `maintenance` folder the old volume left
> inside `db-data` is re-owned on the next start (this used to stop the container with
> "/app/data/maintenance is not writable by nextjs").

Back up the volumes before upgrading in production:

```powershell
docker run --rm -v hrm_db-data:/data -v ${PWD}:/backup alpine tar czf /backup/db-backup.tar.gz /data
```

(adjust the `hrm_db-data` volume name prefix to your project folder; `docker volume ls`
shows the actual name). The in-app **Backup** buttons export JSON backups as well.

### Why uploads aren't served from `public/`

Next.js scans the `public/` directory **once, while the server boots**, and only serves the
files it found then. Anything written there afterwards is invisible to the router and
returns a 404 page until the process restarts.

Uploads are therefore written to `UPLOADS_DIR` (default `/app/data/uploads`, a persistent
volume) and served by the `/uploads/[...path]` route handler, which reads from disk on
every request. Their public URLs are unchanged (`/uploads/contracts/...`), and files still
sitting in the old `public/uploads` folder are read as a fallback. Uploads are only readable
by signed-in users, are sent with `Cache-Control: private`, and support HTTP range requests.

### Running behind a tunnel or reverse proxy

Nothing needs configuring for the domain: the app uses whatever domain the browser requested
(`Host` / `X-Forwarded-Host` and `X-Forwarded-Proto`, which Cloudflare Tunnel and other proxies
forward). Redirects therefore always stay on your real domain, never `localhost` or the
container's internal address (`http://0.0.0.0:80`). Leave `NEXTAUTH_URL` empty; localhost values
are ignored. Set it only to force one canonical URL:

```ini
NEXTAUTH_URL=https://hrm.example.com
```

Next.js rejects a Server Action (any form submit, including file uploads) when the
browser's `Origin` header doesn't match the `Host` the container sees. That works as long as the
tunnel forwards the original `Host` (Cloudflare Tunnel does by default; don't set
`httpHostHeader`). If a proxy rewrites `Host`, or the app answers on more than one hostname, list
the public hostnames in `ALLOWED_ORIGINS` (comma-separated, read at startup):

```ini
ALLOWED_ORIGINS=hrm.example.com,www.hrm.example.com
```

Make sure the tunnel/proxy allows request bodies of at least 10MB (the upload limit,
`serverActions.bodySizeLimit` in `next.config.js`) and forwards `Host` /
`X-Forwarded-*` headers.

### Useful Docker commands

All of these use `--env-file .env.docker` under the hood:

```powershell
npm run deploy          # npm test + npm run test:security, then build + start
npm run docker:build    # docker compose build
npm run docker:up       # docker compose up -d --build
npm run docker:update   # rebuild + restart the app
npm run docker:logs     # docker compose logs -f app
npm run docker:seed     # seed demo data into the running container
npm run docker:down     # stop the app
npm run docker:down:all # docker compose down: removes containers, keeps volumes/data
```

### Notes

- **Never reuse the local dev `.env`** for a real deployment. Always use a separate
  `.env.docker` with a freshly generated secret.
- The image installs OS packages (`openssl`, `libc6-compat`) required by Prisma's query
  engine and `sharp` on Alpine Linux, plus `su-exec`. The app server runs as the unprivileged
  `nextjs` user (the entrypoint only uses root to fix volume ownership; Compose sets
  `net.ipv4.ip_unprivileged_port_start=0` so `nextjs` can bind port 80).
- During local development and testing use `npm run dev` rather than Docker — it is much
  lighter on the development machine.

## Useful scripts

- `npm install` — install or update project dependencies.
- `npm run start:project` — one-shot setup + start (execution policy, install, migrate/seed if needed, dev server).
- `npm run dev` — start the dev server (use this, not Docker, for local fixes and testing).
- `npm run build` / `npm run start` — production build & start.
- `npm run lint` — run ESLint.
- `npm test` — type check + lint + all Vitest suites; writes `test-reports/TEST_REPORT.md`,
  `test-reports/vitest-results.json` and appends to `test-reports/history.csv`.
  **Run it every time a feature is added or removed.**
- `npm run test:unit` — just the Vitest suites.
- `npm run test:security` — pre-deployment security check (dependency audit, security tests,
  live HTTP probes against `BASE_URL`, default `http://localhost:3000`); writes
  `test-reports/SECURITY_REPORT.md`. Set `SECURITY_TEST_EMAIL` / `SECURITY_TEST_PASSWORD` /
  `SECURITY_TEST_WORKSPACE` to also attempt a real session-escalation attack.
- `npm run deploy` — `npm test` + `npm run test:security`, then `docker compose up -d --build`.
- `npm run db:migrate` — run Prisma migrations (dev).
- `npm run db:migrate:deploy` — apply migrations non-interactively (used in Docker/production).
- `npm run db:seed` — re-seed demo data.
- `npm run db:create-super-admin` — create (or reset the password of) the platform Super
  Admin account from `SUPER_ADMIN_NAME`/`SUPER_ADMIN_EMAIL`/`SUPER_ADMIN_PASSWORD` env vars.
- `npm run db:studio` — open Prisma Studio to browse the database.
- `npm run clean` / `npm run clean:all` — remove build output (and `node_modules`).
- `npm run docker:build` / `docker:up` / `docker:update` / `docker:down` / `docker:down:all` /
  `docker:logs` / `docker:seed` — thin wrappers around `docker compose --env-file .env.docker`.

## Project structure

- `prisma/schema.prisma` — data model: `Workspace` at the root, with `User`, `Apartment`,
  `Facility`, `UtilityRate`, `AppSetting`, `RolePermission` and `ActivityLog` scoped to it
  directly; `Room`/`Contract`/`Payment`/`UtilityReading`/`ContractDocument` scoped indirectly
  through their apartment. Platform-wide: `PlatformSetting` (maintenance, landing page, Google
  SSO), `LicenseKey`, `LanguagePack`, `LoginPreference`. `User` carries `approvalStatus`,
  `expiresAt`, `totpSecret`/`totpEnabled` and `tourCompletedAt`.
- `prisma/migrations/*` — additive migrations; `..._add_accounts_security_licensing` marks every
  pre-existing user as approved (and as having seen the tour) so upgrades change nothing for them.
- `src/auth.ts` — Auth.js config built per request (Credentials + optional Google from the
  database), the 2FA-pending flag, and the `jwt` callback that only accepts HMAC-signed session
  updates (`src/lib/session-update.ts`).
- `src/proxy.ts` — route protection: stale-session cleanup, 2FA parking, maintenance mode,
  landing-page routing and sign-in redirects.
- `src/lib/auth-guard.ts` — `requireUser()` (also enforces 2FA and removed accounts),
  `requireWorkspaceUser()`, `requireActiveWorkspaceUser()` (blocks pending/expired accounts),
  `requirePermission()` and `requireSuperAdmin()`, used by every page and server action.
- `src/lib/account-status.ts`, `src/lib/license-keys.ts`, `src/lib/licenses.ts` — approval/expiry
  rules and license key generation, hashing and redemption.
- `src/lib/totp.ts`, `src/lib/two-factor.ts` — RFC 6238 authenticator codes and enrollment.
- `src/lib/auth-identity.ts` — first-user-becomes-administrator and Google account resolution.
- `src/lib/platform-settings.ts`, `src/lib/secret-box.ts` — landing page / Google settings and
  AES-256-GCM encryption of stored secrets.
- `src/lib/rate-limit.ts` — brute-force limiter for sign-in, 2FA and license redemption.
- `src/lib/release.ts`, `src/app/api/version`, `src/components/VersionWatcher.tsx`, `public/sw.js`
  — release detection and cache busting after updates.
- `src/components/theme/*` — Light/Dark/System toggle and the pre-paint theme script; dark mode
  itself is a palette remap in `src/app/globals.css`.
- `src/components/tour/*` — the onboarding tour and its steps.
- `src/lib/rbac.ts` — permission matrix per role, customizable per workspace via `RolePermission`.
- `src/lib/workspace.ts`, `src/lib/login-candidates.ts`, `src/lib/actions/workspace-switch.ts` —
  workspace creation, "which accounts does this email + password open", and workspace switching.
- `src/lib/currency.ts`, `src/lib/attention.ts`, `src/lib/qrcode.ts`, `src/lib/pagination.ts`,
  `src/lib/utility-billing.ts`, `src/lib/room-qr-sheet-pdf.ts`, `src/lib/contract-pdf.ts`,
  `src/lib/lease-text.ts`, `src/lib/pdf-layout.ts`, `src/lib/invoice-pdf.ts` — domain helpers and
  PDF rendering (Khmer text is shaped glyph by glyph; see the comments in `pdf-layout.ts`).
- `src/lib/maintenance.ts` / `src/lib/maintenance-flag.ts` — maintenance mode (database row plus a
  small JSON mirror read by `proxy.ts`).
- `src/app/(app)/*` — the workspace app (dashboard, apartments, rooms, utilities, payments, logs,
  settings, `/setup` wizard).
- `src/app/(account)/account` — **My account**: status, license key, 2FA, theme, tour.
- `src/app/super-admin/*` — workspaces, **Users**, **License keys**, languages, **Settings**.
- `src/app/login`, `src/app/signup`, `src/app/two-factor`, `src/app/welcome` — public pages.
- `tests/` — `unit/`, `integration/` (real SQLite database `prisma/test.db`) and `security/`.
- `scripts/run-tests.mjs`, `scripts/security-check.mjs` — test and security report writers.
- `Dockerfile` / `docker-compose.yml` / `docker-entrypoint.sh` — production container.
- `.github/workflows/docker-publish.yml` — optional CI workflow that publishes an image to GHCR;
  the Compose deployment does not use it (it always builds locally).

## System structure

```mermaid
flowchart LR
  subgraph Client["Browser (PWA)"]
    UI["React UI<br/>Server Components + Client Components"]
    SW["Service worker<br/>public/sw.js"]
    VW["VersionWatcher<br/>polls /api/version"]
    TH["Theme script + toggle<br/>localStorage"]
  end

  subgraph Edge["Host"]
    TUN["Tunnel / reverse proxy<br/>on tunnel_net"]
  end

  subgraph App["app container (port 80)"]
    PX["proxy.ts<br/>session, 2FA, maintenance,<br/>landing, sign-in redirects"]
    AUTH["Auth.js (src/auth.ts)<br/>Credentials + Google<br/>JWT sessions"]
    PAGES["App Router pages<br/>(app) (account) super-admin<br/>login signup two-factor welcome"]
    ACT["Server Actions<br/>require* guards"]
    API["Route handlers<br/>/api/auth /api/version<br/>/api/backup /uploads"]
    LIB["Domain libs<br/>rbac, licenses, totp,<br/>account-status, pdf, billing"]
    PRISMA["Prisma Client"]
  end

  subgraph Data["Volumes"]
    DB[("SQLite<br/>prod.db")]
    UP[("uploads/")]
    MF[("maintenance flag")]
  end

  GOOGLE["Google OAuth"]

  UI -- HTTPS --> TUN -- "http://app:80" --> PX
  PX --> PAGES
  PX --> API
  UI -- "form submit" --> ACT
  PAGES --> LIB
  ACT --> LIB
  API --> LIB
  PAGES --> AUTH
  ACT --> AUTH
  PX --> AUTH
  AUTH --> PRISMA
  LIB --> PRISMA --> DB
  API --> UP
  PX --> MF
  AUTH <-- OAuth 2.0 --> GOOGLE
  VW --> API
  SW -. "static assets only" .- UI
```

**Component communication (one request):**

```mermaid
sequenceDiagram
  participant B as Browser
  participant P as proxy.ts
  participant A as Auth.js
  participant G as auth-guard
  participant S as Page / Server Action
  participant D as Prisma + SQLite

  B->>P: GET /payments (session cookie)
  P->>A: decode JWT
  A-->>P: user, role, workspace, twoFactorPending
  alt 2FA pending
    P-->>B: 307 /two-factor
  else maintenance on (not Super Admin)
    P-->>B: 307 /maintenance
  else signed out
    P-->>B: 307 /login (or /welcome for "/")
  else
    P->>S: render
    S->>G: requireWorkspaceUser / requirePermission
    G->>D: account still active? approved? expired?
    G-->>S: user (or redirect /account)
    S->>D: workspace-scoped queries
    S-->>B: HTML / RSC (Cache-Control: no-store)
  end
```

## Workflows

### Password sign-in with two-factor authentication

```mermaid
sequenceDiagram
  actor U as User
  participant L as /login
  participant LA as loginAction
  participant A as Auth.js authorize + jwt
  participant T as /two-factor
  U->>L: email + password
  L->>LA: submit (rate limited per email and IP)
  LA->>LA: findLoginCandidates (bcrypt per account)
  alt several accounts
    LA-->>U: "Continue as..." picker
  end
  LA->>A: signIn(credentials)
  A->>A: jwt: twoFactorPending = user.totpEnabled
  alt 2FA enabled
    A-->>U: redirect /two-factor
    U->>T: 6-digit code (5 tries / 5 min)
    T->>A: unstable_update(HMAC-signed "two-factor-verified")
    A-->>U: session unlocked, redirect home
  else
    A-->>U: redirect home
  end
```

### Google single sign-on

```mermaid
sequenceDiagram
  actor Adm as Administrator
  actor U as User
  participant S as Super Admin Settings
  participant DB as PlatformSetting
  participant A as Auth.js (config built per request)
  participant G as Google
  Adm->>S: client ID + client secret
  S->>DB: store (secret AES-256-GCM encrypted)
  U->>A: "Continue with Google"
  A->>DB: read Google config (cached 15 s)
  A->>G: OAuth authorization
  G-->>A: verified email + name
  A->>A: signIn: ensureGoogleAccount(email)
  alt no administrator yet
    A->>DB: create Super Admin
  else email has accounts
    A->>A: use them (default workspace preferred)
  else self sign-up enabled
    A->>DB: new workspace + PENDING admin
  else
    A-->>U: /login?error=GoogleNoAccount
  end
  A-->>U: session (then 2FA if enabled)
```

### Sign-up, first administrator and approval

```mermaid
flowchart TD
  V["Visitor opens /signup"] --> Q{"Administrator exists?"}
  Q -- No --> F["Create the administrator account<br/>(name, email, password)"]
  F --> SA["User role SUPER_ADMIN<br/>(created inside a transaction)"]
  SA --> SAH["Signed in -> /super-admin"]
  Q -- Yes --> E{"ALLOW_SELF_SIGNUP?"}
  E -- No --> R["Redirect to /login"]
  E -- Yes --> W["Create workspace + ADMIN<br/>approvalStatus = PENDING"]
  W --> P["Signed in -> /account<br/>app greyed out and inert"]
  P --> AP{"Administrator approves<br/>in Super Admin > Users"}
  AP -- Approved --> OK["Full access"]
```

### Account expiry and license keys

```mermaid
flowchart TD
  ADM["Administrator"] -->|"set expiry date"| U[("User.expiresAt")]
  ADM -->|"renew N days"| U
  ADM -->|"generate keys (N days)"| K[("LicenseKey<br/>SHA-256 hash only")]
  ADM -.->|"hand out key"| USR["Expired user"]
  U --> C{"Expiry date passed?"}
  C -- Yes --> X["Can sign in<br/>features greyed out<br/>writes redirected to /account"]
  X --> RED["My account > License key"]
  RED --> CHK{"key exists, unused,<br/>not revoked?"}
  CHK -- No --> ERR["Error shown"]
  CHK -- Yes --> CL["Claim key atomically<br/>(updateMany where redeemedAt is null)"]
  CL --> EXT["expiresAt = max(now, expiresAt) + N days"]
  EXT --> ACT["Account active again"]
  C -- No --> ACT
```

### User management (administrator)

```mermaid
flowchart LR
  A["Super Admin > Users"] --> ADD["Add user to a workspace<br/>(role, optional expiry)"]
  A --> APR["Approve pending"]
  A --> EXP["Set / clear expiry"]
  A --> REN["Renew N days"]
  A --> PW["Reset password"]
  A --> TFA["Reset 2FA"]
  A --> DEA["Deactivate / activate"]
  A --> DEL["Remove user<br/>(not self, not last admin)"]
  WA["Workspace admin > Users"] --> WADD["Add / change role"]
  WA --> WPW["Reset password"]
  WA --> WDEL["Remove user"]
  ADD & APR & EXP & REN & PW & TFA & DEA & DEL & WADD & WPW & WDEL --> LOG[("ActivityLog")]
```

### Restricted (pending or expired) accounts

```mermaid
flowchart TD
  R["Request from pending/expired user"] --> T{"Type"}
  T -- "page under (app)" --> L["Layout renders banner<br/>content greyed + inert"]
  T -- "server action" --> G["requireActiveWorkspaceUser /<br/>requirePermission"]
  G --> RD["redirect /account<br/>(nothing is written)"]
  T -- "/account" --> OKA["Allowed: license key,<br/>2FA, theme, tour"]
```

### Onboarding tour

```mermaid
flowchart LR
  S["First sign-in<br/>tourCompletedAt = null"] --> O["Tour opens automatically"]
  B["Compass button / My account > Take the tour"] --> O
  O --> ST["Spotlight steps on data-tour targets<br/>(Next / Back / Esc)"]
  ST --> D["Finish or skip -> completeTourAction<br/>tourCompletedAt = now"]
```

### Theme (dark / light)

```mermaid
flowchart LR
  T["Toggle: Light / Dark / System"] --> LS[("localStorage.theme")]
  LS --> SCR["Inline head script<br/>before first paint"]
  SCR --> H["html.dark class"]
  H --> CSS["globals.css remaps Tailwind<br/>slate/white/status colour variables"]
```

### Landing page

```mermaid
flowchart TD
  V["Signed-out visit to /"] --> P["proxy.ts -> /welcome"]
  P --> Q{"landingPageEnabled?"}
  Q -- Yes --> W["Landing page<br/>Sign in / Create account"]
  Q -- No --> L["/login"]
  ADM["Super Admin > Settings"] -->|"toggle (default on)"| Q
```

### Updates without stale caches

```mermaid
sequenceDiagram
  participant Tab as Open browser tab
  participant SW as Service worker
  participant App as New release
  Note over App: deploy: new build id
  Tab->>App: GET /api/version (every 60 s and on focus, no-store)
  App-->>Tab: { release: "0.1.0+<build id>" }
  alt release differs from the page's
    Tab->>SW: delete all caches, registration.update()
    Tab->>App: location.reload()
    App-->>Tab: fresh HTML (no-store) + new hashed assets
  end
```

### Property management

```mermaid
flowchart LR
  WS["Workspace"] --> AP["Apartments"] --> RM["Rooms<br/>(facilities, status)"]
  RM --> CT["Contracts<br/>(tenant, rent, deposit,<br/>fixed utilities, documents)"]
  CT --> PDF["Lease agreement PDF<br/>(contract template)"]
  RM --> UR["Utility readings<br/>(QR scan -> form)"]
  RATES["Utility rates"] --> UR
  CT --> PAY["Monthly payments<br/>rent + utilities"]
  UR --> PAY
  PAY --> INV["Invoice PDF / image<br/>+ payment methods"]
  AP & RM & CT & UR & PAY --> LOG[("Activity log")]
  PAY & UR & CT --> ATT["Dashboard 'Needs attention'<br/>+ notification bell"]
```

### Workspaces, switching and Super Admin access

```mermaid
flowchart TD
  LOGIN["Sign-in verifies every account<br/>for this email + password"] --> AW["availableWorkspaces in session"]
  AW --> SW["Workspace switcher"]
  SW --> SIG["Server action signs<br/>{switch-workspace, userId, workspaceId}"]
  SIG --> JWT["jwt callback: verify HMAC,<br/>check list + database, swap identity"]
  SADM["Super Admin"] --> ENT["Enter workspace<br/>(impersonation cookie)"]
  ENT --> ASADM["Acts as that workspace's Administrator<br/>banner + Exit"]
```

### Maintenance mode, backup and restore

```mermaid
flowchart LR
  SA["Super Admin"] -->|"turn on + note"| PS[("PlatformSetting")]
  PS --> MF[("state.json mirror")]
  MF --> PX["proxy.ts parks everyone else<br/>on /maintenance"]
  SA -->|"Backup"| BK["/api/backup/export<br/>JSON per workspace or all"]
  SA -->|"Restore"| RS["Restore from JSON<br/>replaces workspace data"]
```

### Testing and deployment pipeline

```mermaid
flowchart LR
  DEV["Change a feature"] --> T["npm test<br/>tsc + eslint + vitest"]
  T --> TR[("test-reports/TEST_REPORT.md<br/>history.csv")]
  T --> SEC["npm run test:security<br/>audit + security tests + live probes"]
  SEC --> SR[("test-reports/SECURITY_REPORT.md")]
  SEC --> DEP["docker compose up -d --build<br/>(npm run deploy)"]
```

## Testing

Run `npm test` after every change (feature added or removed). It runs the type checker, ESLint
and all Vitest suites, and saves the report in `test-reports/`. Before deploying, run
`npm run test:security` (or `npm run deploy`, which runs both first).

| Suite | Location | What it covers |
| --- | --- | --- |
| Unit | `tests/unit` | TOTP against the RFC 6238 vectors, clock-drift window, malformed codes; license key format, normalisation, hashing, expiry extension, duration bounds; approval/expiry rules |
| Integration | `tests/integration` | Real migrated SQLite database: license keys stored hashed, single redemption, revoked/unknown keys, first user becomes administrator, pending self-registrations, Google sign-up refusal, 2FA enrollment (and no silent re-enrollment), Google secret encryption, platform defaults, backup restore round-trip and tamper protection |
| Security | `tests/security` | Stored-secret encryption and tamper detection; session-update signing (forged, tampered and stale payloads rejected); rate limiting; every server action checks its caller; no host ports / external network / local build / no auto-updater; no emojis; icons on every field; backward-compatible migration |
| Live security probes | `scripts/security-check.mjs` | Security headers, no `X-Powered-By`, no-store HTML, protected pages and backup export require sign-in, forged session update cannot change role, workspace, identity or 2FA state, `npm audit` gate |

### Test summary (latest run)

| Check | Result |
| --- | --- |
| Type check (`tsc --noEmit`) | Pass |
| Lint (`eslint src`) | Pass (0 errors, 1 pre-existing warning) |
| Vitest | **55 passed, 0 failed** (7 files: unit 19, integration 15, security 21) |
| Security check | **18 / 18 checks passed**, `npm audit`: 0 vulnerabilities |
| Production build (`next build`) | Pass |

Security testing before this release found and fixed:

- **Privilege escalation through Auth.js session updates (critical):** any signed-in user could
  `POST /api/auth/session` with `{ data: { user: { role, workspaceId } } }` and the old `jwt`
  callback copied it into their session (e.g. Viewer to Administrator, or into another
  workspace). Session updates must now be HMAC-signed by the server and are re-checked against
  the database; the live probe confirms a forged update is ignored.
- **Next.js 16.3.1 critical advisories** (unauthenticated RCE in image optimisation and
  `use cache`, SSRF, DoS): upgraded to 16.4.6. Also upgraded `sharp` (libheif/librsvg) and `zod`.
- **Brute force:** sign-in (form and the raw Auth.js endpoint), 2FA codes and license redemption
  are now rate limited.
- **Stale sessions of removed/deactivated accounts** previously stayed valid for up to a year;
  they are now ended on the next request.
- **Backup restore escalation (high):** a workspace admin could edit an exported backup to add a
  `SUPER_ADMIN` user or rows pointing into another workspace. Restores now pin every row to the
  restored workspace, accept only workspace roles, require every reference to stay inside the
  backup, and (for workspace-admin restores) keep the live approval/expiry/2FA state.
- **Licence bypass (medium):** accounts created by an admin (new users, an extra workspace) now
  inherit the creator's expiry/approval/2FA instead of never expiring.
- **2FA reset without a code (medium):** starting enrollment no longer disables working 2FA;
  it must be turned off with a valid code first.
- **Default-workspace preference (low)** is saved only after the password is verified for that
  workspace.

- **Prisma CLI dependencies (high):** `effect` (ReDoS) and `deepmerge-ts` (stack exhaustion)
  inside `@prisma/config` are pinned to fixed versions with npm `overrides` in `package.json`,
  instead of a breaking Prisma 7/8 upgrade.

`npm audit` now reports **0 vulnerabilities**, and the security check fails on any new high or
critical advisory. Full details are in `test-reports/TEST_REPORT.md` and
`test-reports/SECURITY_REPORT.md`.
