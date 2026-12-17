# DishMark — Minimalist Recipe Bookmark & Manager

COMP3421 Web Application Design and Development, Final Project (two-person group)
LIAO Hsiang-Che (24110087D) and JIANG Hao (24099915D)

DishMark keeps the recipes you cook in one place. Browse recipe cards, open a full recipe with
ingredients, steps and a cook's note, save favorites with the bookmark ribbon, group recipes into
private collections, and add your own recipes with a photo straight from your phone. The server
resizes and compresses photos automatically.

The homepage opens directly on the recipe gallery for guests and signed-in members. Search,
filters and sorting help people find a dish. Going back from a recipe restores the previous
gallery position. The interface uses a cream, navy and chili-red palette with recipe photography.

See the [design notes](docs/DESIGN.md) and the [two-person testing evidence](docs/TESTING.md).
The four complete CRUD flows cover recipes, collections, tags and user accounts.

- **Client:** HTML5, CSS3 (Grid/Flexbox), vanilla JavaScript (ES modules, History-API router)
- **Server:** Node.js, Express 5, Multer, Sharp
- **Database:** SQLite (better-sqlite3), photos stored in `source/uploads/`
- **Security:** bcrypt password hashing, signed session in an HttpOnly SameSite cookie, parameterised SQL,
  server-side validation and ownership checks on every route, limits on repeated actions, photo checks
  (real JPEG/PNG/WebP, size and pixel limits), Helmet security headers and CSP. See **`docs/SECURITY.md`**
  for the attack checklist and how each item is stopped.

---

## 1. Prerequisites

| Tool | Version | Check with |
|---|---|---|
| Node.js | 22 or newer (22 LTS or 24 LTS recommended) | `node -v` |
| npm | comes with Node | `npm -v` |

No separate database server is needed: SQLite is a file. `better-sqlite3` and `sharp` ship prebuilt
binaries for Windows, macOS and Linux (x64 and ARM), so no compiler is needed. `source/.npmrc` sets
`ignore-scripts=true` so npm never tries to compile them from source.

## 2. Install and run

```bash
cd source
npm ci
cp .env.example .env          # Windows PowerShell: Copy-Item .env.example .env
npm run db:init               # creates data/dishmark.db from database/schema.sql + seed.sql
npm start
```

Open **http://localhost:3000**.

`npm start` also creates and seeds the database automatically if it doesn't exist yet, so
`db:init` is optional on a clean install.

| Command | What it does |
|---|---|
| `npm start` | Start the server |
| `npm run dev` | Start with auto-restart on file changes |
| `npm run db:init` | Create the database if it doesn't exist |
| `npm run db:reset` | Drop all tables, re-run schema + seed, and clear uploaded photos |
| `npm run db:backup` | Back up SQLite to `data/backups/` with the default database path. Back up uploads separately. |
| `npm test` | Run 79 server and client-state checks against isolated test data |
| `npm run test:e2e` | Run 38 Playwright scenarios, including the four CRUD flows and responsive checks |
| `npm run test:ui` | Replay browser tests interactively |
| `npm run test:report` | Open the latest browser report and screenshots |

Run tests from `source`. Playwright uses Chrome on Windows if installed in the standard location.
Otherwise run `npx playwright install chromium` once. Browser tests start their own server with fresh sample data.

## 3. Environment variables

Defined in `source/.env` (copy from `.env.example`). `.env` is git-ignored and must never be submitted.

| Variable | Default | Purpose |
|---|---|---|
| `NODE_ENV` | `development` | `production` turns on secure cookies and requires `JWT_SECRET` and `ADMIN_PASSWORD` |
| `PORT` | `3000` | HTTP port |
| `HOST` | `127.0.0.1` in development, `0.0.0.0` in production | Network address to listen on. Development only answers this computer; `0.0.0.0` opens it to other devices |
| `JWT_SECRET` | generated in `data/.session-secret` in development | Signs session cookies. **Required (32+ random chars) in production.** Example or placeholder values are refused |
| `ADMIN_PASSWORD` | empty | Replaces the sample admin password at every start. **Required in production** |
| `SESSION_DAYS` | `7` | How long a login lasts |
| `DB_PATH` | `data/dishmark.db` | SQLite file (relative to `source/` or absolute) |
| `UPLOAD_DIR` | `uploads` | Where optimised photos are written |
| `MAX_UPLOAD_MB` | `8` | Largest photo accepted |
| `SEED_ON_INIT` | `true` | Load `seed.sql` when the database is first created |
| `TRUST_PROXY` | `false` | Set `true` behind Render/Railway/Nginx |

For production, generate a secret with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`.

## 4. Database setup

- Schema: `source/database/schema.sql` (8 tables, foreign keys with `ON DELETE CASCADE`, CHECK constraints)
- Seed data: `source/database/seed.sql` (3 accounts, 8 tags, 12 recipes, favorites, 3 collections). All of it is dummy data.
- Data persists in `source/data/dishmark.db` across restarts. Reset with `npm run db:reset`.

See `docs/DATA-MODEL.md` for the ERD.

## 5. Test accounts

| Username | Password | Role | Has |
|---|---|---|---|
| `alice` | `Password123` | user | 5 recipes, 3 favorites, 2 collections |
| `bob` | `Password123` | user | 5 recipes, 3 favorites, 1 collection |
| `admin` | `Admin@2026` | admin | Admin page: tags, users, featuring recipes |

The 12 seed recipes display bundled images from `source/client/img/recipes/`. Upload a replacement through **Edit** to try the photo pipeline.

These passwords are public, which is fine on your own computer. A production server refuses to start
until `ADMIN_PASSWORD` replaces the admin one (see `docs/SECURITY.md`).

## 6. Main flows to try

1. **Browse:** search ("egg", "coconut"), switch sort (Featured / Quickest / A–Z / Newest), filter by tag.
2. **Favorites:** log in as `alice` and tap the ribbon on a card, then choose **Favorites** in the toolbar. Reload: it persists.
3. **Create:** choose **New recipe**, pick a phone photo (instant preview), and save. Open **More** on the recipe to edit or delete it.
4. **Collections:** on a recipe page choose **More → Add to collection**, create one inline, then manage it under **Collections**.
5. **Account** — Change your display name or password, or delete the account. A password change signs out other devices and keeps the current session active.
6. **Admin** — Log in as `admin`, manage tags and user roles, then open a recipe and select **More → Feature recipe**.

## 7. Submission structure

The final submission combines the source and [AI use declaration](ai-use.md) with the joint report,
signed contribution declaration and recorded demonstration. The PDFs and video are added separately.

```
COMP3421_Project_LIAO_Hsiang-Che_24110087D_JIANG_Hao_24099915D/
├── report.pdf                Joint report
├── contribution-declaration.pdf  Signed by both members
├── demo_video.mp4            10-minute recorded demonstration
├── README.md
├── ai-use.md                 AI use declaration
├── render.yaml               Optional Render deployment blueprint
├── docs/
│   ├── api.md                Endpoint table (method, input, output, status codes)
│   ├── DATA-MODEL.md         ERD + table descriptions
│   ├── TESTING.md            Test plan, manual test cases, automated test list
│   ├── DESIGN.md             Visual system + the interaction checklist (where each effect lives)
│   ├── SECURITY.md           Attack checklist: what each attack does here, what stops it, which test
│   ├── DEPLOYMENT.md         Cloud deployment notes
│   └── OUTLINE-CHANGES.md    How the build differs from the Week 8 outline, and why
└── source/
    ├── client/               index.html, css/ (styles + effects), js/ (router, api, motion,
    │                         components/, views/), fonts/, img/
    ├── server/               app.js, server.js, config.js, db.js, routes/, middleware/, lib/
    ├── database/             schema.sql, seed.sql, init-db.js, backup.js
    ├── tests/                node:test + supertest tests (incl. the security checklist), attack-live.mjs
    ├── e2e/                  Playwright discovery, cooking and CRUD tests
    ├── playwright.config.js  Browser and HTML report settings
    ├── package.json          Dependencies and npm commands
    ├── package-lock.json     Locked versions for npm ci
    ├── .npmrc                ignore-scripts=true (no native compilation on install)
    └── .env.example
```

## 8. Deployment URL

[Open DishMark](https://dishmark.up.railway.app/) · [Check database health](https://dishmark.up.railway.app/api/health)

The Railway service may take a few seconds to wake after inactivity. Use `alice` or `bob` with
`Password123` for the shared demo accounts. The sample admin password works only on a local installation.

The original Node.js app serves the client and API. SQLite and uploaded photos share a persistent
volume. See [deployment instructions](docs/DEPLOYMENT.md) for the configuration.

## 9. Known limitations

- SQLite suits a single server instance. Several instances would need PostgreSQL and shared photo storage.
- Photos are stored on the server's disk. A cloud host needs a persistent disk or volume, or uploads are lost on redeploy.
- Ingredients and steps are stored as plain multi-line text (a deliberate scope decision from the outline), so there is no unit conversion or serving scaler.
- Cooking progress is saved in the current browser and does not synchronise between devices.
- The sample accounts' passwords are public. On a public server, set `ADMIN_PASSWORD`; `alice` and `bob` stay open to anyone (see `docs/SECURITY.md`).
- Limits on repeated actions are counted in memory, so they reset when the server restarts.
- Opening a link to a recipe that was deleted shows the app's 404 page; the browser console also logs the API's 404 response, which is expected.
- Sessions use a cookie with `SameSite=Lax` plus an Origin check instead of CSRF tokens.
- Shared recipe photos use the View Transitions API when available. Other navigation swaps pages directly.
- Reduce Motion simplifies page transitions and interaction effects.

## 10. Third-party assets and licences

The bundled recipe illustrations were generated with ChatGPT. See the [AI use declaration](ai-use.md).

| Asset | Licence |
|---|---|
| Atkinson Hyperlegible font (Braille Institute), via Fontsource | SIL Open Font License 1.1 (`client/fonts/LICENSE-atkinson-hyperlegible.txt`) |
| Inter Tight font (The Inter Project Authors), via Fontsource | SIL Open Font License 1.1 (`client/fonts/LICENSE-inter-tight.txt`) |
| Instrument Serif font (The Instrument Serif Project Authors), via Fontsource | SIL Open Font License 1.1 (`client/fonts/LICENSE-instrument-serif.txt`) |
| Space Mono font (The Space Mono Project Authors), via Fontsource | SIL Open Font License 1.1 (`client/fonts/LICENSE-space-mono.txt`) |
| Playwright Test (Microsoft) | Apache-2.0 (see `source/node_modules/@playwright/test/LICENSE`) |
| npm packages: express, better-sqlite3, bcryptjs, jsonwebtoken, cookie-parser, multer, sharp, helmet, express-rate-limit, dotenv, supertest | MIT / Apache-2.0 (see each package's licence in `node_modules`) |

Icons (including the bookmark ribbon) are inline SVGs drawn for this project. No templates or UI libraries were used.
