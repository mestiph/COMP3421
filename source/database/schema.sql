-- DishMark relational schema (SQLite 3)
-- Run via `npm run db:init` (or automatically on first server start).
-- Foreign keys are enforced per-connection with PRAGMA foreign_keys = ON (see server/db.js).

DROP TABLE IF EXISTS collection_recipes;
DROP TABLE IF EXISTS collections;
DROP TABLE IF EXISTS recipe_tags;
DROP TABLE IF EXISTS tags;
DROP TABLE IF EXISTS favorites;
DROP TABLE IF EXISTS recipe_details;
DROP TABLE IF EXISTS recipes;
DROP TABLE IF EXISTS users;

-- 1. Users: account + role ("user" or "admin")
CREATE TABLE users (
  user_id        INTEGER PRIMARY KEY AUTOINCREMENT,
  username       TEXT    NOT NULL UNIQUE COLLATE NOCASE
                   CHECK (length(username) BETWEEN 3 AND 30),
  display_name   TEXT    NOT NULL CHECK (length(display_name) BETWEEN 1 AND 50),
  password_hash  TEXT    NOT NULL,
  role           TEXT    NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  -- Bumped whenever the password changes. Tokens carry the value they were
  -- issued with, so an older token stops working as soon as this number moves.
  session_version INTEGER NOT NULL DEFAULT 0,
  created_at     TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- 2. Recipes: lightweight card metadata shown in the gallery
CREATE TABLE recipes (
  recipe_id       INTEGER PRIMARY KEY AUTOINCREMENT,
  author_id       INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  title           TEXT    NOT NULL CHECK (length(title) BETWEEN 2 AND 100),
  cook_time_mins  INTEGER NOT NULL CHECK (cook_time_mins BETWEEN 1 AND 1440),
  servings        INTEGER NOT NULL CHECK (servings BETWEEN 1 AND 100),
  sidenote        TEXT    NOT NULL DEFAULT '' CHECK (length(sidenote) <= 1000),
  image_url       TEXT,            -- e.g. /uploads/3f9c...webp (optimised, max 1600px)
  thumb_url       TEXT,            -- e.g. /uploads/3f9c...-thumb.webp (card size, 640px)
  is_featured     INTEGER NOT NULL DEFAULT 0 CHECK (is_featured IN (0, 1)),
  created_at      TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at      TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX idx_recipes_author   ON recipes(author_id);
CREATE INDEX idx_recipes_title    ON recipes(title COLLATE NOCASE);
CREATE INDEX idx_recipes_cooktime ON recipes(cook_time_mins);

-- 3. Recipe_Details: full content, 1:1 with recipes (kept apart from card metadata)
CREATE TABLE recipe_details (
  detail_id          INTEGER PRIMARY KEY AUTOINCREMENT,
  recipe_id          INTEGER NOT NULL UNIQUE REFERENCES recipes(recipe_id) ON DELETE CASCADE,
  ingredients_text   TEXT    NOT NULL CHECK (length(ingredients_text) BETWEEN 1 AND 5000),
  instructions_text  TEXT    NOT NULL CHECK (length(instructions_text) BETWEEN 1 AND 10000)
);

-- 4. Favorites: many-to-many junction between users and recipes
CREATE TABLE favorites (
  favorite_id  INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id      INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  recipe_id    INTEGER NOT NULL REFERENCES recipes(recipe_id) ON DELETE CASCADE,
  created_at   TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (user_id, recipe_id)
);
CREATE INDEX idx_favorites_recipe ON favorites(recipe_id);

-- 5. Tags: meal category / dietary labels managed by admins (e.g. Vegetarian, Dessert)
CREATE TABLE tags (
  tag_id      INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT    NOT NULL UNIQUE COLLATE NOCASE CHECK (length(name) BETWEEN 2 AND 24),
  created_at  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE recipe_tags (
  recipe_id  INTEGER NOT NULL REFERENCES recipes(recipe_id) ON DELETE CASCADE,
  tag_id     INTEGER NOT NULL REFERENCES tags(tag_id) ON DELETE CASCADE,
  PRIMARY KEY (recipe_id, tag_id)
);
CREATE INDEX idx_recipe_tags_tag ON recipe_tags(tag_id);

-- 6. Collections: user-owned, private folders of recipes ("Weeknight dinners")
CREATE TABLE collections (
  collection_id  INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id        INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  name           TEXT    NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
  description    TEXT    NOT NULL DEFAULT '' CHECK (length(description) <= 300),
  created_at     TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at     TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (user_id, name)
);

CREATE TABLE collection_recipes (
  collection_id  INTEGER NOT NULL REFERENCES collections(collection_id) ON DELETE CASCADE,
  recipe_id      INTEGER NOT NULL REFERENCES recipes(recipe_id) ON DELETE CASCADE,
  added_at       TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (collection_id, recipe_id)
);
CREATE INDEX idx_collection_recipes_recipe ON collection_recipes(recipe_id);
