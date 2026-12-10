# DishMark REST API

Base path: `/api`. JSON request and response bodies, except recipe create/update, which use
`multipart/form-data` so a photo can be attached.

**Authentication:** a signed JWT in the `dishmark_session` cookie (httpOnly, SameSite=Lax, Secure in
production), set by register/login.
**Errors:** every error response has the same shape:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Some fields need attention.", "fields": { "title": "Title is required." } } }
```

| Status | Code | When |
|---|---|---|
| 400 | `VALIDATION_ERROR`, `BAD_JSON` | Missing/invalid field, bad id, malformed JSON, bad photo |
| 401 | `UNAUTHORIZED` | Not logged in, or wrong username/password |
| 403 | `FORBIDDEN` | Logged in but not allowed (not the author, not an admin, cross-site request) |
| 404 | `NOT_FOUND` | Record or route doesn't exist (also used for other users' collections) |
| 409 | `CONFLICT` | Duplicate username/tag/collection name, or a forbidden self-action |
| 413 | `TOO_LARGE` | JSON body over 50 KB |
| 429 | `TOO_MANY_REQUESTS` | A limit on repeated actions was reached (wrong passwords, sign-ups, new items, changes, requests per minute). The limits are listed in `docs/SECURITY.md` |
| 500 | `SERVER_ERROR` | Unexpected error (details logged on the server, never sent to the client) |

Access: **Public** = anyone; **User** = logged in; **Owner** = the recipe's author or an admin; **Admin** = role `admin`.

## Auth

| Method | Path | Access | Input | Success output |
|---|---|---|---|---|
| POST | `/auth/register` | Public | `{ username (3–30, A–Z 0–9 _), displayName (1–50), password (8–72, letter+digit) }` | 201 `{ user }` + session cookie |
| POST | `/auth/login` | Public | `{ username, password }` | 200 `{ user }` + session cookie |
| POST | `/auth/logout` | Public | — | 204, cookie cleared |
| GET | `/auth/me` | Public | — | 200 `{ user }` or `{ user: null }` |

`user` = `{ id, username, displayName, role, createdAt }`

## Recipes

| Method | Path | Access | Input | Success output |
|---|---|---|---|---|
| GET | `/recipes` | Public (filters `favorites`/`mine` need User) | Query: `q` (≤100, matches title or ingredients), `sort` = `featured`\|`quickest`\|`az`\|`newest`, `tag` (id), `favorites=1`, `mine=1`, `featured=1` (only featured, used by the home carousel), `page` (≥1), `limit` (1–48, default 12) | 200 `{ recipes: [card], total, page, limit, pages }` |
| GET | `/recipes/:id` | Public | — | 200 `{ recipe: { ...card, sidenote, ingredients, instructions, canEdit, inCollections: [id] } }` |
| POST | `/recipes` | User | multipart: `title` (2–100), `cookTime` (1–1440), `servings` (1–100), `ingredients` (≤5000), `instructions` (≤10000), `sidenote` (optional, ≤1000), `tagIds` ("1,3", ≤8), `image` (optional JPEG/PNG/WebP ≤ `MAX_UPLOAD_MB`) | 201 `{ recipe }` |
| PUT | `/recipes/:id` | Owner | Same as POST, plus `removeImage=true` to clear the photo | 200 `{ recipe }` |
| DELETE | `/recipes/:id` | Owner | — | 204 (cascades to details, tags, favorites, collection entries; photo files deleted) |
| PATCH | `/recipes/:id/featured` | Admin | `{ isFeatured: boolean }` | 200 `{ recipe: card }` |

`card` = `{ id, title, cookTimeMins, servings, imageUrl, thumbUrl, isFeatured, favoriteCount, isFavorite, tags: [{ id, name }], ingredientsPreview: [up to 3 lines], author: { id, displayName, username }, createdAt, updatedAt }`

`ingredientsPreview` holds the first three ingredient lines (group headings like "For the sauce:" skipped). It powers the card hover reveal; the full list is only returned by `GET /recipes/:id`.

## Favorites

| Method | Path | Access | Input | Success output |
|---|---|---|---|---|
| GET | `/favorites` | User | — | 200 `{ recipes: [card] }` (most recently saved first) |
| PUT | `/favorites/:recipeId` | User | — | 200 `{ recipeId, isFavorite: true, favoriteCount }` (idempotent) |
| DELETE | `/favorites/:recipeId` | User | — | 200 `{ recipeId, isFavorite: false, favoriteCount }` (idempotent) |

## Collections (private to their owner)

| Method | Path | Access | Input | Success output |
|---|---|---|---|---|
| GET | `/collections` | User | — | 200 `{ collections: [{ id, name, description, recipeCount, covers: [thumbUrl], createdAt, updatedAt }] }` |
| POST | `/collections` | User | `{ name (1–60, unique per user), description (≤300) }` | 201 `{ collection }` |
| GET | `/collections/:id` | User (own) | — | 200 `{ collection: { ..., recipes: [card] } }` |
| PATCH | `/collections/:id` | User (own) | `{ name, description }` | 200 `{ collection }` |
| DELETE | `/collections/:id` | User (own) | — | 204 (recipes are kept) |
| PUT | `/collections/:id/recipes/:recipeId` | User (own) | — | 200 `{ collection }` (idempotent) |
| DELETE | `/collections/:id/recipes/:recipeId` | User (own) | — | 200 `{ collection }` |

## Tags

| Method | Path | Access | Input | Success output |
|---|---|---|---|---|
| GET | `/tags` | Public | — | 200 `{ tags: [{ id, name, recipeCount }] }` |
| POST | `/tags` | Admin | `{ name (2–24, letters/numbers/space/-/'/&) }` | 201 `{ tag }` |
| PATCH | `/tags/:id` | Admin | `{ name }` | 200 `{ tag }` |
| DELETE | `/tags/:id` | Admin | — | 204 (removed from recipes) |

## Account

| Method | Path | Access | Input | Success output |
|---|---|---|---|---|
| GET | `/account` | User | — | 200 `{ user, stats: { recipes, favorites, collections, favoritesReceived } }` |
| PATCH | `/account` | User | `{ displayName }` | 200 `{ user }` |
| PUT | `/account/password` | User | `{ currentPassword, newPassword }` | 200 `{ ok: true }` |
| DELETE | `/account` | User | `{ password }` | 204, cookie cleared (409 if you are the only admin) |

## Admin

| Method | Path | Access | Input | Success output |
|---|---|---|---|---|
| GET | `/admin/stats` | Admin | — | 200 `{ stats: { users, recipes, withPhotos, featured, favorites, collections, tags } }` |
| GET | `/admin/users` | Admin | — | 200 `{ users: [{ id, username, displayName, role, createdAt, recipeCount, favoriteCount }] }` |
| PATCH | `/admin/users/:id` | Admin | `{ role: "user" \| "admin" }` | 200 `{ user: { id, role } }` (409 for yourself) |
| DELETE | `/admin/users/:id` | Admin | — | 204 (cascades; 409 for yourself) |

## Other

| Method | Path | Access | Output |
|---|---|---|---|
| GET | `/health` | Public | 200 `{ ok: true }` (for hosting health checks) |
| GET | `/uploads/<file>.webp` | Public | Optimised photo, cached for 30 days |
| GET | any other non-file path | Public | `index.html` (client-side router renders the view) |
