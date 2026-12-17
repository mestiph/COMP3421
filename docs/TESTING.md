# Testing

Use the Node suite for API and local state checks, the Playwright suite for the visible journeys, and the manual checks below for exploratory review.

## Two-person project evidence

The COMP3421 assessment guide (v1.2, pp. 3–4 and 8) asks pairs to provide manual cases and automated evidence. Use the following four independent records for the CRUD demonstration. Each browser case creates a fresh record through the UI, checks the saved edit after reload and verifies deletion against the server.

| Record | Create | Read | Update | Delete | Browser case |
|---|---|---|---|---|---|
| Recipe | New recipe | Recipe detail | Edit title | More → Delete recipe | V22 |
| Collection | New collection | Private collection detail | Rename | Delete collection | V23 |
| Tag | Admin → Add tag | Tag list | Rename | Delete tag | V24 |
| Account | Register | Account → Profile | Save name | Security → Delete account | V25 |

Favorites and collection membership have separate tests. Neither is counted as a fifth CRUD flow.

| Other baseline | Evidence |
|---|---|
| 6+ functional views, responsive layout | V26 opens nine views at 360×780 and 1366×900. It checks horizontal overflow, uncaught exceptions and console errors on load, with a screenshot for each view. V11 covers keyboard navigation. |
| 4+ data entities | Users, recipes, collections and tags each have their own table. The [data model](DATA-MODEL.md) includes four more tables for details, favorites and relationships. |
| Server API, database, recommended roles | [Express endpoints](API.md), SQLite schema and seed in `source/database`, API tests for authorization, invalid input and ownership. V24 uses an administrator and V22–V23 use a regular member. |
| Manual evidence | The manual table below records earlier runs. Repeat changed cases on the submission build and record actual outcomes, dates and testers. |

### Reproducibility checks

- The verification run passed 79 of 79 Node checks and 38 of 38 Playwright scenarios in Chrome. V26 found no horizontal page overflow, uncaught exceptions or console errors during the 18 view loads. V27–V31 check the cooking time, restored focus, narrow menus, long titles, English dates and blocked storage.
- A separate layout review covered 19 page and menu states at 320, 360, 390, 576, 640, 768, 896, 1024, 1216, 1280 and 1440 CSS pixels. It caught an off-screen More menu and an overflowing checklist and resume link. After correction, the repeat sweep found no off-screen controls, overlapping grid or flex siblings, uncaught exceptions or console errors. Wide heading text extended a few pixels into visible whitespace without clipping. A Chrome A4 print preview of recipe 1 showed the ingredients and method in two columns without navigation controls.
- A temporary clean copy installed with `npm ci` and initialized with `npm run db:init`. The app served the homepage, returned 12 recipes and accepted the sample member login.
- A separate disk-backed check created a recipe, bookmarked it and added it to a new collection through Express. A second Node process opened the same temporary SQLite file, signed in again and verified the ingredients, favorite and collection membership. This was a one-off check outside the in-memory suites.

## Visual acceptance suite

Run these commands from `source` after `npm ci`. On Windows the suite uses a standard installation of Chrome when available. Otherwise install the Playwright browser with `npx playwright install chromium`.

| Command | What you can inspect |
|---|---|
| `npm run test:ui` | Choose a case by ID, run it and inspect each action and DOM snapshot. |
| `npm run test:e2e` | Run all 38 browser scenarios. Each starts with fresh seeded in-memory SQLite and a clean browser context. |
| `npm run test:e2e -- crud.spec.js` | Replay the four complete CRUD flows. |
| `npm run test:report` | Open the latest HTML report. Select a case and expand Attachments to see the named screenshots, including passing states. Failed cases also include a trace. |
| `npm run test:e2e -- --headed -g "V03\|V05"` | Watch navigation and both scrollbar drags in Chrome. A filtered run replaces the report, so rerun the full suite afterward to restore all results. |

| ID | Implemented browser check | Visible evidence |
|---|---|---|
| V01 | Guests land on the gallery at laptop and phone widths | First viewport |
| V02 | Sign in, reload and stay at the top on laptop and phone | First viewport |
| V03 | Search, tag, sort, open and go Back | Restored results and Chrome Performance trace JSON |
| V04 | Tap Breakfast, Quickest and Gluten-Free at 320px, 360px and 390px. Reload, clear the tag and resize to desktop. | Selected labels and both open menus |
| V05 | Drag the overflowing tag rail twice, clicking elsewhere in between | Both held states with the scrollbar highlighted |
| V06 | Save from a card or detail after a failed password attempt | Saved origin and Favorites |
| V07 | Cancel sign-in, then simulate a failed save and retry | Failure and successful recovery |
| V08 | Discover, save, open Favorites, cook, refresh and resume on laptop and phone | Resume link and restored checklist |
| V09 | Switch accounts, finish the newest recipe, reset the previous one | Reset confirmation |
| V10 | Save, collect and remove from collection | Recipe More menu, collection before and after removal, and Favorites |
| V11 | Traverse filters and checklist by keyboard with reduced motion | Checked step and keyboard focus |
| V12 | Clear an empty search and retry a failed gallery request | Empty, failed and recovered states |
| V13 | Submit a pending search once, switch filters during a request and navigate away with a search queued | Latest search and tag results |
| V14 | Fail and retry page two, then open an appended recipe and go Back | Existing cards beside Retry and restored gallery |
| V15 | Sample the sort indicator as it moves between Featured and Newest in both directions | Mid-animation screenshots |
| V16 | Hover Log in, New recipe, Add recipe and New collection, then check reduced motion and the Create account arrow swap | Login, recipe and collection hover states |
| V17 | Open Log in from the gallery and verify that the form appears without a screen-wide animation | Login arrival |
| V18 | Create a recipe on a phone, adding and removing individual ingredients and adding steps in order | Editor rows and saved recipe |
| V19 | Edit a seeded recipe with ingredient groups | Existing groups and updated ingredient list |
| V20 | Hover a recipe and a collection, move to the Save ribbon, and switch on reduced motion | Tilted cards, ingredient reveal and reduced-motion view |
| V21 | Sort Favorites, remove a recipe and verify the remaining cards move into place | Favorites after removal |
| V22 | Create, read, edit and delete a recipe as its author | Recipe after reload and the author's remaining recipes |
| V23 | Create, open, rename and delete a private collection | Renamed collection and the remaining collection |
| V24 | Add, find, rename and delete a tag as admin | Tag list after rename and deletion |
| V25 | Register, read and edit the profile, then delete the account and reject another login | Saved profile and deletion prompt |
| V26 | Check nine views and the recipe owner's More menu at both widths | Nine views and the open recipe menu per viewport |
| V27 | Check the cooking time against the tilted photo bounds and hit-test the text at 320, 390, 768, 896 and 1366px | The full 15-minute label at each width |
| V28 | Return using browser Back and All recipes, then hover a different card | Restored focus with no lingering ingredients, then one active overlay |
| V29 | Open the owner's menu and start a recipe with a 100-character unbroken title at 320px | Complete menu and wrapped Continue cooking link |
| V30 | Use the zh-TW browser locale on recipe, account and admin views | English recipe and membership dates |
| V31 | Block both browser storage APIs, check a step and save through login | Checklist with a visible persistence warning and a working same-page session |

**Demo rehearsal.** Open V08 at each width in the interactive runner. Follow the same recipe from the guest gallery to the saved member view and through a reload while cooking. Use V05 in headed mode to inspect continuous pointer movement. Import V03's JSON attachment into Chrome DevTools Performance to inspect the actual navigation recording.

## 1. Automated tests

`cd source && npm test`. This uses Node's built-in test runner (`node:test`) with `supertest`. Each test
file gets a fresh, seeded **in-memory** SQLite database and a temporary upload folder, so tests never
touch `data/dishmark.db`.

The suite includes 76 server checks and three client-state tests. The client tests cover cancelled and expired save requests, account isolation, changed recipes and malformed storage. The API coverage is summarized below.

| File | What it covers |
|---|---|
| `tests/auth.test.js` (8) | `/me` for guests; register validation (all fields at once, password policy); duplicate username 409 (case-insensitive); bcrypt hash stored; httpOnly + SameSite cookie; generic 401 on bad login; logout; tampered cookie ignored |
| `tests/recipes.test.js` (25) | Card shape; Featured / Quickest / A–Z sorts; invalid sort 400; search by title and ingredient; `%` and SQL-injection strings are harmless; tag filter; pagination; favorites/mine need login; detail + `canEdit`; 400/404 ids; create needs login; server-side validation; unknown tag ids; create with tags; **Sharp pipeline** (3000px JPEG → 1600px WebP + 640×480 thumb, served with `image/webp`); fake image bytes rejected; GIF and over-size rejected; author/admin-only update (403 for others); old photos deleted on replacement and overlapping edits; delete cascades; admin-only featuring; `featured=1` filter; card ingredient preview skips group headings |
| `tests/favorites-collections.test.js` (7) | Favorites need login; idempotent add/remove with correct counts; newest-first list; 404 for missing recipe; full collection CRUD incl. add/remove recipes; unique names per user (409); other users' collections return 404; validation |
| `tests/security.test.js` (16) | The attack checklist in `docs/SECURITY.md`, one section per item: admin actions refused for guests and users; forged / unsigned / edited session cookies refused; the `.env.example` placeholder can never become the secret (production exits); `ADMIN_PASSWORD` replaces the sample admin password and production refuses it; other users' recipes 403 and collections 404; no secrets in any client file, HttpOnly cookie, no password data in answers; featured flag / author / counts / dates from the browser ignored; negative, zero, fractional, huge and non-numeric numbers 400; role at sign-up ignored (also via `__proto__`); usernames with `<` refused, other text stored as typed, CSP blocks inline scripts; 8 kinds of non-photos refused with nothing written; a 56-megapixel PNG bomb refused; a photo with hidden HTML re-encoded to a clean WebP; 15 path tricks for `.env` and server files; both `.gitignore` files; SQL injection in search, sort, tag, ids, log-in and names |
| `tests/rate-limits.test.js` (7) | Limits switched on: account locks after 10 wrong passwords (even the right one waits); 30 log-ins per address; 10 sign-ups per address; 30 new items per account; 60 changes per account (other accounts unaffected); 10 password checks; 300 API requests per minute per address while pages still load |
| `tests/admin-account-security.test.js` (10) | 401 vs 403 on admin routes; tag CRUD + duplicate + invalid characters; deleting a used tag; role change (immediate effect); self-role/self-delete blocked; user delete cascades; change display name/password (old password stops working); account delete needs password and cascades; last admin protected; cross-site POST blocked (403); malformed JSON 400; unknown API route 404 JSON; CSP + nosniff headers; SPA fallback; HTML input stored as text |
| `tests/sessions.test.js` (3) | Changing the password signs out other devices, rejects the old password and invalidates stale session versions. |
| `tests/journey.test.js` (3) | Save cancellation and expiry, per-account progress, checklist invalidation and malformed storage. |

### Local SQLite timing

The fixture used 10,012 in-memory recipes, one detail and tag per generated recipe, and favorites on every twelfth generated recipe. Each case ran the existing count and first-page queries with a 12-card page, 10 warmup runs, and 35 timed runs. These measurements cover the server query and serialization only.

| Filter | Median | P95 |
|---|---:|---:|
| Featured | 6.51 ms | 8.81 ms |
| Title substring | 14.03 ms | 15.83 ms |
| Ingredient substring | 15.61 ms | 17.71 ms |
| Tag | 8.03 ms | 8.69 ms |
| Favorites | 6.41 ms | 7.85 ms |

`EXPLAIN QUERY PLAN` showed indexed tag and favorite lookups. Substring search examined candidate recipes and ingredient text, and Featured used a temporary sort for its computed favorite counts. These readings support keeping the existing schema for the current workload.

## 2. Manual test cases

Use a disposable seeded installation with `npm start`. Chrome targets are 1366×900 and 360×780.
The original results are from 27 Nov 2026. An empty result or a recheck means manual verification is pending.
Record actual outcomes separately from the automated results above.

| # | Area | Steps | Expected | Result |
|---|---|---|---|---|
| M1 | Gallery | Open `/` as a guest | 12 cards with title, time, servings, tags; featured first; no console errors | Pass |
| M2 | Search | Type `soup` | Live results after a short pause: 2 recipes; URL updates to `?q=soup` | Pass |
| M3 | Search, empty | Type `zzzz` | "No recipes match “zzzz”" with a **Clear search and filters** button | Pass |
| M4 | Sort | Choose **Quickest** | Cards ordered 5 min → 45 min | Pass |
| M5 | Tag filter | Tap **Vegetarian**, then **Quickest** | 10 recipes, all vegetarian, quickest first | Pass |
| M6 | Guest favorite | Tap a ribbon while logged out and sign in | Original results return with the recipe saved once | Recheck |
| M7 | Register validation | Submit the register form empty | Each field shows its own message; focus moves to the first error | Pass |
| M8 | Login | Log in as `alice` / `Password123` | Redirect to gallery; the gallery offers New recipe and the header shows Collections and the account menu | Pass |
| M9 | Wrong password | Log in with a wrong password | "Username or password is incorrect."; password selected | Pass |
| M10 | Create, validation | **New recipe** → submit empty | Inline errors on Title, Cook time, Servings, Ingredients, Method | Pass |
| M11 | Create, photo preview | Pick a 4032×3024 phone JPEG | Preview appears immediately (blob: URL) with file name and size | Pass |
| M12 | Create, save | Fill the form and press **Add recipe** | Redirect to the new recipe; photo upright (EXIF rotation applied); "Recipe added." | Pass |
| M13 | Wrong file type | Choose a .gif or a >8 MB file | Inline error under Photo; nothing uploaded | Pass |
| M14 | Recipe page | Tick ingredients, tap steps | Ingredients strike through; steps show ✓; keyboard Enter/Space also toggles steps | Pass |
| M15 | Favorite | Press **Save recipe** on a recipe page, reload | Red button stays "Saved" after reload | Recheck |
| M16 | Favorites view | Gallery → **Favorites**, un-ribbon a card | Card disappears; count updates; empty state when none are left | Pass |
| M17 | Collections | **More → Add to collection** → type "Brunch" → **Create** | New collection ticked; toast confirms; appears under Collections | Pass |
| M18 | Collection manage | Open a collection → Edit name → Remove a recipe → Delete | Each action updates immediately; recipes themselves remain | Pass |
| M19 | Edit | **Edit** → change title → **Save changes** | Title updated on the recipe page and in the gallery | Pass |
| M20 | Permissions | As `bob`, open `/recipes/1/edit` (alice's) | "You can't edit this recipe" (no Edit/Delete buttons on the recipe page) | Pass |
| M21 | Delete | **Delete** → confirm | Redirect to "Your recipes"; photo files removed from `uploads/` | Pass |
| M22 | Account | Change display name; change password; log out and in with new password | All succeed with toasts; wrong current password shows an inline error | Pass |
| M23 | Admin | As `admin`, add tag "Spicy", rename it, delete it; change bob's role | Lists update; duplicate tag name shows inline error | Pass |
| M24 | Feature | As `admin`, open a recipe → **Feature** | "Featured" badge on its card; appears first under Featured sort | Pass |
| M25 | Persistence | Stop the server (`Ctrl+C`), `npm start` again, reload | All created recipes, favorites and collections still there | |
| M26 | 404 | Visit `/recipes/9999` and `/nope` | Friendly 404 page with a link home | Pass |
| M27 | Responsive | 360 px width: gallery, recipe, form, menu | Single column, no horizontal scroll, menu button opens nav, Esc closes it | Pass (all views 360 px wide, no horizontal scroll) |
| M28 | Keyboard | Tab through gallery and form | Visible focus ring on every control; skip link works; dialogs trap focus and close with Esc | Partly checked (skip link, "/" focuses search); finish manually |
| M29 | Print | Recipe page → **Print** | Header and buttons hidden; ingredients and method side by side | |

### Interaction layer (redesign, 27 Nov 2026; E17–E22 added in the second round)

Checked in Chrome at 1440×900, 390×844 with touch emulation, and with "Reduce motion" emulated.

| # | Area | Steps | Expected | Result |
|---|---|---|---|---|
| E4 | Card | Move the mouse across a card, then onto Save | Subtle tilt, ingredients and title underline. The card levels out at Save. No floating image or glare. | Recheck |
| E5 | Tooltip | Hover a ribbon, then Tab to an icon button | Tooltip after a pause on hover, immediately on keyboard focus; Esc hides it | Pass |
| E8 | Page transitions | Open a recipe and go Back. Visit Collections, New recipe and Log in. | Shared photo moves when visible at both ends. Other pages swap directly without a full-screen flash. | Recheck |
| E9 | Dropdown | Open the account menu with the mouse and with ↓ / arrows / Esc | Animated open; focus moves through items; Esc returns focus to the button | Pass |
| E10 | Drawer | Phone width: open the menu, swipe right / Esc / ✕ | Red drawer slides in, links stagger in, ≡ morphs to ✕; closes all three ways | Pass |
| E11 | Modal | Add to collection (desktop and phone) | Scales in with blur; bottom sheet on phones; Esc and backdrop close with exit animation | Pass |
| E12 | Success / error | Submit an empty form; then a valid one; save a favorite | Shake + red pulse + inline messages; button turns green with a tick; sauce-dot burst on save | Pass |
| E13 | Toast | Log in; trigger several actions; hover a toast; swipe one | Pill toasts match the buttons (round badge, Inter Tight); errors are red; countdown ring around ✕ pauses on hover; max 3 stacked; swipe dismisses; others slide into the gap | Pass (30 Nov) |
| E14 | Tabs / accordion | Account: switch tabs with mouse and ←/→; open/close the danger zone | Indicator slides; no scrollbar flashes under the tabs; panel slides in; accordion animates height, + morphs to − | Pass (30 Nov: strip is briefly 8 px wider than its box during the overshoot, no scrollbar shown) |
| E15 | Reduced motion | Emulate "Reduce motion", reload, browse | No movement; all text visible, and controls still work | Pass |
| E16 | Touch | Phone with touch emulation | Drawer, sheets and press feedback work, with no sideways page scroll | Pass |
| E18 | Back to the list | Scroll down the gallery and open the sixth card; come back with (a) the browser's Back, (b) "All recipes", (c) "Find another recipe" | Each time the list is back where it was, with the card you opened in the same spot and keyboard focus on its link | Pass (card top 155 px before and after, guest and logged in) |
| E19 | Back after "Show more" | With more than 12 recipes, press **Show more**, open a card from the second page, then "All recipes" | Both pages are loaded again and the card is in the same spot | Pass (16 recipes; card top 457 px before and after) |
| E20 | Back without history | Open a recipe link directly (new tab), then "All recipes" | Lands at the top of the recipe gallery | Recheck on the current build |
| E21 | Back after reload | Open a recipe from the list, reload the page, then "All recipes" | The list comes back where it was (restored after a full page load) | Pass |
| E22 | Skip link | Press Tab on a fresh page, then Enter on "Skip to content" | Focus moves to the content; the page does not reload or re-render | Pass |
| E23 | Collection dialog feedback | On a recipe, **More → Add to collection**, tick a collection, then press **Done** straight away | "Added to …" appears as a green status line inside the dialog; nothing covers **Done**, which closes the dialog at once (before this fix, a toast sat on top of **Done** for about 4 s) | Pass (28 Nov) |

## 3. Security

### Attack run against a live copy (30 Nov 2026)

`source/tests/attack-live.mjs` attacked a server started the way the old setup steps said, with
`.env` copied from `.env.example`. The same attacks were run before and after the fixes. To run it
yourself, see the instructions at the top of the file (use a throwaway database; it takes about 7 minutes).

| Area | Attacks | Before | After |
|---|---|---|---|
| /admin | Guest and user on every admin route; tags; featuring; cookie signed with the `.env.example` placeholder; unsigned cookie; cookie with the user id edited | **Placeholder-signed cookie got the admin user list (200)** | All refused (401/403) |
| Changing ids | Alice edits/deletes Bob's recipe; reads, renames, fills, deletes Bob's collection; guest asks for favorites | Blocked | Blocked |
| Secrets in the browser | Page + all 25 JS files searched; cookie flags; password data in answers; error messages | Nothing found | Nothing found |
| Server-owned values | Featured flag, author, favorite count, dates sent on create and edit | Ignored | Ignored |
| Numbers | −1, 0, 1.5, 1e9, text, 11-digit servings, page/limit/tag/id variants, lists instead of text | 400 | 400 |
| Sign-up as admin | `role`, `isAdmin`, `user_id` at sign-up; `role` in profile edit | Ignored | Ignored |
| Script in names | `<script>` username; CSP; JSON + nosniff | Blocked | Blocked |
| Uploads | Text, HTML, SVG (two ways), GIF, program, 9 MB file, 256-megapixel PNG bomb, photo with hidden HTML | **Bomb accepted (201)** | Bomb refused; photo with hidden HTML stored as a clean WebP |
| .env and server files | 14 path tricks (`/.env`, `/..%2f.env`, `/uploads/%2e%2e/…`, `/data/dishmark.db`…) | Nothing leaked (but a 500 + stack trace in the log) | Nothing leaked; 403/404 |
| SQL injection | Search, sort, tag, ids, log-in with `' OR '1'='1` | No effect | No effect |
| A hundred times | 100 favorite clicks; 100 new collections; 40 new recipes; 100 password guesses; 400 API calls; 20 sign-ups | **Collections and favorites all went through** | Stopped at #61, #31, #12, #11, #301, #7 |

Result: 31/35 before, 39/39 after (four flood checks were split into separate ones).

### Script in names, in a real browser

An account named `<img src=x onerror=…>Eve` with a recipe titled `<script>…</script>Pie`, ingredients
containing `onmouseover`/`onload` markup, a note with a `javascript:` link and a collection named
`"><img src=x onerror=…>` was opened on the home grid, list view, search, recipe page, collections,
a collection, the account page and the admin user list. The text appeared literally on every page;
nothing ran, no element was injected and the browser reported no blocked scripts. Pass.

### Other checks

| ID | Check | Expected | Result |
|---|---|---|---|
| S1 | `NODE_ENV=production` with the sample admin password | Server refuses to start and says to set `ADMIN_PASSWORD` | Pass |
| S2 | `NODE_ENV=production` with the `.env.example` placeholder secret | Server refuses to start | Pass |
| S3 | Production with `ADMIN_PASSWORD` set | `admin / Admin@2026` → 401; new password → 200; cookie is `Secure` | Pass |
| S4 | Development server, opened from another address on the network | Connection refused; `localhost` works | Pass |
| S5 | 11 wrong passwords on the log-in page | "Too many wrong passwords for this account. Wait a few minutes and try again." | Pass |
| S6 | Full browser click-through (`reg.py`) with limits on | No 429s in normal use | Pass |

## 4. Known bugs / notes

- The browser console shows a network 404 when you open a deleted recipe's link. That is the expected
  API response behind the 404 page, not a script error.
