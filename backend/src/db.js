const path = require('node:path');
const fs = require('node:fs');
const { DatabaseSync } = require('node:sqlite');

const DB_DIR = path.join(__dirname, '..', 'database');
fs.mkdirSync(DB_DIR, { recursive: true });

const db = new DatabaseSync(path.join(DB_DIR, 'hearth.db'));
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS recipes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  blurb TEXT NOT NULL DEFAULT '',
  minutes INTEGER NOT NULL DEFAULT 0,
  serves INTEGER NOT NULL DEFAULT 1,
  image TEXT NOT NULL DEFAULT '',
  is_featured INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ingredients (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  recipe_id INTEGER NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  name TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ingredients_name ON ingredients(name);

CREATE TABLE IF NOT EXISTS steps (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  recipe_id INTEGER NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  content TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS favorites (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipe_id INTEGER NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, recipe_id)
);
`);

const recipeCount = db.prepare('SELECT COUNT(*) AS n FROM recipes').get().n;

if (recipeCount === 0) {
  const authorId = Number(
    db.prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run('demo', 'x')
      .lastInsertRowid
  );

const seed = [
  {
    title: 'Tomato & Egg Stir-fry',
    blurb: 'The 10-minute dinner I make when the fridge is empty.',
    minutes: 15,
    serves: 2,
    featured: 1,
    image: '/images/tomato-egg-stir-fry.jpg',
    ingredients: ['tomato', 'egg', 'spring onion'],
    steps: ['Beat the eggs with a pinch of salt.', 'Fry the eggs, take them out.', 'Cook the tomato, add the eggs back.'],
  },
  {
    title: 'Braised Pork Rice',
    blurb: 'Slow-braised pork belly over rice, the Taiwanese way.',
    minutes: 90,
    serves: 4,
    featured: 1,
    image: '/images/braised-pork-rice.jpg',
    ingredients: ['pork belly', 'shallot', 'soy sauce', 'rock sugar', 'rice'],
    steps: ['Blanch the pork belly, then cut into small cubes.', 'Fry the shallots until golden.', 'Braise with soy sauce and rock sugar for 60 minutes.', 'Spoon over rice.'],
  },
  {
    title: 'Steamed Egg',
    blurb: 'Silky, wobbly, and only fifteen minutes.',
    minutes: 15,
    serves: 2,
    featured: 1,
    image: '/images/steamed-egg.jpg',
    ingredients: ['egg', 'stock', 'soy sauce', 'sesame oil', 'spring onion'],
    steps: ['Beat the eggs with warm stock (1:1.5).', 'Strain into a shallow bowl.', 'Steam on low heat for 10 minutes with the lid ajar.', 'Drizzle soy sauce and sesame oil.'],
  },
  {
    title: 'Spicy Rice Cakes',
    blurb: 'Chewy, glossy tteokbokki in half an hour.',
    minutes: 25,
    serves: 2,
    featured: 1,
    image: '/images/spicy-rice-cakes.jpg',
    ingredients: ['rice cake', 'gochujang', 'fish cake', 'spring onion', 'sugar'],
    steps: ['Soak the rice cakes in warm water for 10 minutes.', 'Stir-fry gochujang with sugar and a little water.', 'Add rice cakes and fish cake and simmer until glossy.', 'Finish with spring onion.'],
  },
  {
    title: 'Garlic Butter Chicken',
    blurb: 'One pan, five ingredients.',
    minutes: 30,
    serves: 3,
    featured: 0,
    image: '/images/garlic-butter-chicken.jpg',
    ingredients: ['chicken thigh', 'garlic', 'butter'],
    steps: ['Pat the chicken dry.', 'Sear skin-side down for 6 minutes.', 'Add butter and garlic, baste.'],
  },
  {
    title: 'Miso Soup',
    blurb: 'A warm bowl in ten minutes.',
    minutes: 10,
    serves: 2,
    featured: 0,
    image: '/images/miso-soup.jpg',
    ingredients: ['miso paste', 'tofu', 'spring onion'],
    steps: ['Heat the dashi.', 'Add tofu.', 'Turn off the heat, stir in the miso.'],
  },
  {
    title: 'Overnight Oats',
    blurb: 'Breakfast that makes itself.',
    minutes: 5,
    serves: 1,
    featured: 0,
    image: '/images/overnight-oats.jpg',
    ingredients: ['oats', 'milk', 'honey'],
    steps: ['Mix everything in a jar.', 'Refrigerate overnight.'],
  },
  {
    title: 'Gyudon Beef Bowl',
    blurb: 'Thin beef and onion over rice, ready in twenty minutes.',
    minutes: 20,
    serves: 2,
    featured: 0,
    image: '/images/gyudon-beef-bowl.jpg',
    ingredients: ['beef', 'onion', 'rice', 'soy sauce', 'mirin'],
    steps: ['Simmer the sliced onion with soy sauce and mirin.', 'Add the beef and cook for 2 minutes.', 'Serve over hot rice.'],
  },
];


  for (const r of seed) {
    const recipeId = Number(
      db.prepare('INSERT INTO recipes (user_id, title, blurb, minutes, serves, image, is_featured) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(authorId, r.title, r.blurb, r.minutes, r.serves, r.image || '', r.featured).lastInsertRowid
    );
    for (const name of r.ingredients) {
      db.prepare('INSERT INTO ingredients (recipe_id, name) VALUES (?, ?)').run(recipeId, name);
    }
    r.steps.forEach((content, i) => {
      db.prepare('INSERT INTO steps (recipe_id, position, content) VALUES (?, ?, ?)').run(recipeId, i + 1, content);
    });
  }
  console.log(`[db] seeded ${seed.length} recipes`);
}

const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all();
console.log('[db] tables:', tables.map((t) => t.name).join(', '));
console.log('[db] recipes:', db.prepare('SELECT COUNT(*) AS n FROM recipes').get().n);

module.exports = db;