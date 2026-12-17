# Data model

SQLite, defined in `source/database/schema.sql`. Six entities (eight tables including two junction
tables). Every foreign key uses `ON DELETE CASCADE`, so deleting a user or recipe never leaves orphaned rows.

## ERD

```mermaid
erDiagram
  USERS ||--o{ RECIPES : "authors"
  USERS ||--o{ FAVORITES : "saves"
  USERS ||--o{ COLLECTIONS : "owns"
  RECIPES ||--|| RECIPE_DETAILS : "has full content"
  RECIPES ||--o{ FAVORITES : "is saved in"
  RECIPES ||--o{ RECIPE_TAGS : "is labelled"
  TAGS ||--o{ RECIPE_TAGS : "labels"
  COLLECTIONS ||--o{ COLLECTION_RECIPES : "contains"
  RECIPES ||--o{ COLLECTION_RECIPES : "appears in"

  USERS {
    int user_id PK
    text username UK "3-30 chars, case-insensitive unique"
    text display_name
    text password_hash "bcrypt, cost 10"
    int session_version "Increments on password change"
    text role "user | admin"
    text created_at
  }
  RECIPES {
    int recipe_id PK
    int author_id FK
    text title
    int cook_time_mins "1-1440"
    int servings "1-100"
    text sidenote
    text image_url "/uploads/<id>.webp (1600px)"
    text thumb_url "/uploads/<id>-thumb.webp (640x480)"
    int is_featured "0 | 1"
    text created_at
    text updated_at
  }
  RECIPE_DETAILS {
    int detail_id PK
    int recipe_id FK "UNIQUE: 1-to-1"
    text ingredients_text "one per line"
    text instructions_text "one step per line"
  }
  FAVORITES {
    int favorite_id PK
    int user_id FK
    int recipe_id FK
    text created_at
  }
  TAGS {
    int tag_id PK
    text name UK
    text created_at
  }
  RECIPE_TAGS {
    int recipe_id PK, FK
    int tag_id PK, FK
  }
  COLLECTIONS {
    int collection_id PK
    int user_id FK
    text name "unique per user"
    text description
    text created_at
    text updated_at
  }
  COLLECTION_RECIPES {
    int collection_id PK, FK
    int recipe_id PK, FK
    text added_at
  }
```

## Tables

| Table | Purpose | Key constraints |
|---|---|---|
| `users` | Accounts and roles | `username` UNIQUE COLLATE NOCASE; `role` CHECK IN ('user','admin') |
| `recipes` | Lightweight card metadata shown in the gallery | FK author → users; CHECKs on lengths and number ranges |
| `recipe_details` | Full ingredients and method text, kept apart from card data so gallery queries stay light | `recipe_id` UNIQUE (1:1) |
| `favorites` | Many-to-many: users ↔ bookmarked recipes | UNIQUE (user_id, recipe_id) |
| `tags` | Meal-type / dietary labels, managed by admins | `name` UNIQUE COLLATE NOCASE |
| `recipe_tags` | Many-to-many: recipes ↔ tags | composite PK |
| `collections` | User-owned, private folders | UNIQUE (user_id, name) |
| `collection_recipes` | Many-to-many: collections ↔ recipes | composite PK |

## Design decisions

- **Card vs detail split.** Gallery cards come from `recipes`; the long text lives in `recipe_details`
  and is fetched in full only on the recipe page. Cards read just the first 240 characters of the
  ingredients (a correlated subquery) for the hover preview, and search by ingredient uses an
  `EXISTS` subquery against details.
- **Text-block ingredients and steps.** Stored as multi-line text, as decided in the outline's risk
  plan. The client splits lines into a checklist and numbered steps, so the data stays simple
  while the UI stays structured.
- **Photos on disk, paths in the database.** Sharp writes two WebP files per upload with random,
  never-reused names, so they can be cached for a long time. The database stores only the URL paths.
- **Derived counts are not stored.** Favorite counts and recipe counts are computed with subqueries,
  so they can never drift out of sync.
- **Indexes** on `recipes(author_id)`, `recipes(title)`, `recipes(cook_time_mins)`,
  `favorites(recipe_id)`, `recipe_tags(tag_id)` and `collection_recipes(recipe_id)` support the
  gallery filters and sorts.
