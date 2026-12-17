# Security

Reviewed on 30 Nov 2026 by attacking a running copy (39 attempts, see `docs/TESTING.md` → *Security*)
and by automated tests that run with `npm test` (`tests/security.test.js`, `tests/rate-limits.test.js`).
Four of the attacks worked before this review; all four are fixed and covered by tests.

## 1. The checklist

| # | Attack | Result now | What stops it | Test |
|---|---|---|---|---|
| 1 | Open **/admin** as a guest or normal user | Blocked | Every admin API checks the role stored in the database on each request: guests get 401, users 403. The /admin page itself holds no data. Session cookies are signed, so forged, unsigned or edited cookies are ignored. **Fixed:** the example secret in `.env.example` could forge an admin session (see §2). **Fixed:** a production server won't start while the published sample admin password still works. | `security.test.js` #1 |
| 2 | **Change the id** in the URL | Blocked | Recipes are public to read by design, but only their author or an admin can edit or delete them (403). Collections, favorites and the account always use the logged-in user's id; someone else's collection id answers 404, as if it didn't exist. | #2 |
| 3 | Find an **API key** in the browser | Nothing to find | The app uses no third-party keys. The only secret (the session-signing key) stays on the server. The session cookie is HttpOnly (page scripts can't read it), SameSite=Lax, and Secure in production. No API answer contains password hashes. | #3 |
| 4 | **Edit the price** (DishMark has no prices: the equivalents are the featured flag, author, favorite count and dates) | Ignored | The server reads only the fields each form needs and works out the rest itself. Extra fields in a request are dropped. | #4 |
| 5 | **Order −1 items** (negative or silly numbers) | Refused (400) | Every number must be a whole number in range: cook time 1–1440 min, servings 1–100, page ≥ 1, page size 1–48, ids positive. Text fields must be text (not lists or objects). | #5 |
| 6 | **Do something a hundred times** | Stopped (429) | Limits per account and per address, below. **Fixed:** before, only log-in and sign-up had a limit. | `rate-limits.test.js` |
| 7 | **Make yourself admin** at sign-up | Ignored | Sign-up reads only username, display name and password; every new account is a normal user. Profile edits can only change the display name. Only an admin can change roles, and never their own. | #7 |
| 8 | Put a **script in your username** | Shown as text | Usernames allow only letters, numbers and `_`. Display names, recipes and collection names are stored as typed, and every page inserts them as text (escaped), so `<script>` appears literally. The Content Security Policy forbids inline scripts and `onerror=`-style handlers as a second wall. Checked in Chrome on 8 pages, including the admin user list. | #8 + browser check |
| 9 | **Upload something that isn't a photo** | Refused | The browser's claimed type is checked, then the actual bytes must decode as JPEG, PNG or WebP (SVG, GIF, HTML, PDF, programs are refused). Limits: 8 MB per file and **(fixed)** 50 megapixels, so a tiny file that unpacks into a gigantic image can't exhaust memory. Photos are saved as new WebP files under random names; the uploaded bytes are never stored or served. | #9 |
| 10 | Find **.env in git** | Not there | Both `.gitignore` files exclude `.env`, `data/` and uploads, and the project zip leaves `.env` out. The server only serves the `client/` and `uploads/` folders (15 path tricks such as `/..%2f.env` tried). **Fixed:** `.env.example` no longer contains a usable secret. | #10 |
| 11 | **Type a query into the database** | No effect | All SQL uses prepared statements with bound values; sort orders come from a fixed list; search wildcards are escaped. The database file can't be downloaded and there is no SQL console. | #11 |

## 2. What was fixed in this review

1. **Forged admin sessions (critical).** `.env.example` shipped a 59-character placeholder for
   `JWT_SECRET`, and the setup steps said to copy it to `.env`. Anyone who read the file could sign a
   cookie for user 1 (admin). The attack run did exactly that and got the admin user list. Now
   placeholder-like or low-variety secrets are refused. In development a private secret is generated
   once in `data/.session-secret` (git-ignored); in production the server won't start without a real one.
2. **Image bombs.** A 758 KB PNG that unpacks into 256 megapixels was accepted and decoded. Photos
   over 50 megapixels are now refused after reading only the header.
3. **No limits on repeated actions.** 100 new collections and 100 favorite clicks in a row all went
   through. Limits now cover every kind of request (§3).
4. **Sample admin password on a public server.** The README and login page list `admin / Admin@2026`.
   `ADMIN_PASSWORD` now replaces it at startup, and production refuses to start without it.
5. **Reachable from other devices.** The development server listened on every network address, so
   anyone on the same Wi-Fi could open it and use the sample accounts. It now listens on this computer
   only; set `HOST=0.0.0.0` to open it to your phone on purpose.
6. **Smaller fixes.** Blocked file paths (such as `/uploads/..%2f.env`) now answer 403/404 instead of a
   500 with a stack trace in the log. After logging in, the `?next=` page must be on this site
   (`/\other.site` is refused).

## 3. Limits

| Action | Limit | Counted per |
|---|---|---|
| Wrong passwords for one username | 10 per 15 minutes, then even the right password waits | username |
| Log-in attempts | 30 per 15 minutes | address |
| New accounts | 10 per hour | address |
| Change password / delete account (password checks) | 10 per 15 minutes | account |
| New recipes, collections or tags | 30 per 15 minutes | account |
| Any change (save, favorite, add to a collection, delete…) | 60 per 5 minutes | account (address for guests) |
| Any API request | 300 per minute | address |

Over a limit the API answers `429 Too Many Requests`, and the page shows the message,
for example "Too many wrong passwords for this account. Wait a few minutes and try again."
Pages, scripts and photos are not API requests, so the site itself keeps loading.

## 4. What you need to do

- **Running locally:** nothing. If your `.env` still has the old placeholder, it is ignored, and a
  private secret is generated instead (you'll be logged out once).
- **Deploying:** set `JWT_SECRET` (Render generates it) and `ADMIN_PASSWORD` (Render asks for it).
  Set `TRUST_PROXY=true` behind a proxy so limits count real visitors, not the proxy.

## 5. Password changes

Changing a password increments the account's session version and reissues the current
session. Other devices must log in again. See `source/tests/sessions.test.js`.

## 6. Known limits

- The sample accounts' passwords are public (README and login page). On your own computer that's
  the point; on a public server anyone can log in as `alice` or `bob` and change their data.
  `admin` is protected by `ADMIN_PASSWORD`.
- Limit counters live in the server's memory, so they reset when it restarts, and a server with
  several processes would count each one separately.
- Sessions rely on a SameSite=Lax cookie plus an Origin check instead of CSRF tokens.
