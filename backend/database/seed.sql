-- DishMark seed data (dummy data only — no real personal information)
-- Test accounts (password in brackets):
--   admin  (Admin@2026)   role: admin
--   alice  (Password123)  role: user
--   bob    (Password123)  role: user
-- Seed recipes ship without photos; add one through "Edit recipe" to see the upload pipeline.

INSERT INTO users (user_id, username, display_name, password_hash, role) VALUES
  (1, 'admin', 'DishMark Admin', '$2b$10$/spqDqQzd13J2MOLWDREOuyo447TA3KhaYLMUKojouA1P0eckQAQS', 'admin'),
  (2, 'alice', 'Alice Chan', '$2b$10$dc5YAK5JzYNLO2czNSgfLup4BNOcaV/QDH/ZO/OI2ExEtap6wCwPe', 'user'),
  (3, 'bob', 'Bob Lee', '$2b$10$dc5YAK5JzYNLO2czNSgfLup4BNOcaV/QDH/ZO/OI2ExEtap6wCwPe', 'user');

INSERT INTO tags (tag_id, name) VALUES
  (1, 'Quick Meal'),
  (2, 'Vegetarian'),
  (3, 'Vegan'),
  (4, 'Dessert'),
  (5, 'Breakfast'),
  (6, 'Dinner'),
  (7, 'Soup'),
  (8, 'Gluten-Free');

-- 1. Tomato & Egg Stir-Fry
INSERT INTO recipes (recipe_id, author_id, title, cook_time_mins, servings, sidenote, is_featured, created_at, updated_at)
  VALUES (1, 2, 'Tomato & Egg Stir-Fry', 15, 2, 'Add the tomatoes before they release all their juice if you prefer a thicker sauce. Great over steamed rice.', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-24 days'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-24 days'));
INSERT INTO recipe_details (recipe_id, ingredients_text, instructions_text)
  VALUES (1, '4 eggs
3 ripe tomatoes, cut into wedges
2 spring onions, sliced
1 tsp sugar
1/2 tsp salt
1 tbsp ketchup (optional)
2 tbsp neutral oil', 'Beat the eggs with a pinch of salt until smooth.
Heat 1 tbsp oil in a wok over high heat, pour in the eggs and scramble until just set. Remove to a plate.
Add the remaining oil, then the tomatoes. Stir-fry for 2–3 minutes until they soften.
Stir in the sugar, salt and ketchup, then splash in 2 tbsp water to make a light sauce.
Return the eggs, fold gently, scatter over spring onions and serve.');
INSERT INTO recipe_tags (recipe_id, tag_id) VALUES (1, 1), (1, 2), (1, 6), (1, 8);

-- 2. Overnight Oats with Berries
INSERT INTO recipes (recipe_id, author_id, title, cook_time_mins, servings, sidenote, is_featured, created_at, updated_at)
  VALUES (2, 2, 'Overnight Oats with Berries', 5, 1, 'Make three jars on Sunday night and breakfast is done until Wednesday.', 0, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-22 days'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-22 days'));
INSERT INTO recipe_details (recipe_id, ingredients_text, instructions_text)
  VALUES (2, '1/2 cup rolled oats
1/2 cup milk (any kind)
1/4 cup plain yogurt
1 tsp chia seeds
1 tsp honey
Handful of mixed berries', 'Stir the oats, milk, yogurt, chia seeds and honey together in a jar.
Cover and refrigerate overnight, or at least 4 hours.
Top with berries just before eating.');
INSERT INTO recipe_tags (recipe_id, tag_id) VALUES (2, 5), (2, 2), (2, 1);

-- 3. Weeknight Chicken Curry
INSERT INTO recipes (recipe_id, author_id, title, cook_time_mins, servings, sidenote, is_featured, created_at, updated_at)
  VALUES (3, 3, 'Weeknight Chicken Curry', 40, 4, 'Tastes even better the next day. Swap chicken for chickpeas to make it vegetarian.', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-20 days'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-20 days'));
INSERT INTO recipe_details (recipe_id, ingredients_text, instructions_text)
  VALUES (3, 'For the base:
1 onion, finely chopped
3 cloves garlic, grated
1 thumb ginger, grated
2 tbsp curry powder
2 tbsp oil
For the curry:
600 g boneless chicken thighs, cubed
1 can (400 ml) coconut milk
2 potatoes, diced
1 tsp salt
Fresh coriander to serve', 'Heat the oil in a heavy pot and cook the onion over medium heat for 6–8 minutes until golden.
Add garlic, ginger and curry powder; stir for 1 minute until fragrant.
Add the chicken and stir to coat in the spices.
Pour in the coconut milk and 1/2 cup water, add potatoes and salt.
Simmer uncovered for 25 minutes, stirring now and then, until the potatoes are tender.
Taste, adjust salt, and finish with coriander.');
INSERT INTO recipe_tags (recipe_id, tag_id) VALUES (3, 6), (3, 8);

-- 4. Garlic Butter Noodles
INSERT INTO recipes (recipe_id, author_id, title, cook_time_mins, servings, sidenote, is_featured, created_at, updated_at)
  VALUES (4, 3, 'Garlic Butter Noodles', 12, 2, 'Student classic. A fried egg on top makes it a full meal.', 0, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-18 days'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-18 days'));
INSERT INTO recipe_details (recipe_id, ingredients_text, instructions_text)
  VALUES (4, '200 g dried noodles or spaghetti
3 tbsp butter
4 cloves garlic, minced
1 tbsp soy sauce
1 tsp chilli flakes
Grated parmesan, to serve', 'Cook the noodles in salted water according to the packet. Reserve 1/4 cup of the cooking water, then drain.
Melt the butter in the same pot over low heat and gently cook the garlic for 1 minute without browning.
Add the noodles, soy sauce, chilli flakes and a splash of the reserved water. Toss until glossy.
Serve topped with parmesan.');
INSERT INTO recipe_tags (recipe_id, tag_id) VALUES (4, 1), (4, 2), (4, 6);

-- 5. Mango Sago Dessert
INSERT INTO recipes (recipe_id, author_id, title, cook_time_mins, servings, sidenote, is_featured, created_at, updated_at)
  VALUES (5, 2, 'Mango Sago Dessert', 30, 4, 'Chill the bowls for 10 minutes first so it stays cold on hot days.', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-16 days'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-16 days'));
INSERT INTO recipe_details (recipe_id, ingredients_text, instructions_text)
  VALUES (5, '1/2 cup small sago pearls
2 ripe mangoes
1 cup coconut milk
1/2 cup evaporated milk
3 tbsp sugar
1 pomelo segment, flaked (optional)', 'Boil the sago in plenty of water for 12 minutes, then turn off the heat, cover and rest 10 minutes until clear.
Rinse the sago under cold water and drain.
Blend one mango with the coconut milk, evaporated milk and sugar until smooth.
Dice the second mango.
Combine the sago, mango cream and diced mango. Chill and top with pomelo before serving.');
INSERT INTO recipe_tags (recipe_id, tag_id) VALUES (5, 4), (5, 2), (5, 8);

-- 6. Lentil & Vegetable Soup
INSERT INTO recipes (recipe_id, author_id, title, cook_time_mins, servings, sidenote, is_featured, created_at, updated_at)
  VALUES (6, 3, 'Lentil & Vegetable Soup', 45, 6, 'Freezes well for up to three months. Add a squeeze of lemon right before serving.', 0, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-14 days'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-14 days'));
INSERT INTO recipe_details (recipe_id, ingredients_text, instructions_text)
  VALUES (6, '1 cup red lentils, rinsed
1 onion, diced
2 carrots, diced
2 celery stalks, diced
2 cloves garlic, minced
1 can chopped tomatoes
1.5 litres vegetable stock
1 tsp cumin
Salt and pepper
Juice of 1/2 lemon', 'Soften the onion, carrot and celery in a little olive oil for 8 minutes.
Add the garlic and cumin and cook 1 minute.
Add lentils, tomatoes and stock. Bring to a boil, then simmer for 25–30 minutes.
Blend half the soup for a creamier texture, or leave chunky.
Season with salt, pepper and lemon juice.');
INSERT INTO recipe_tags (recipe_id, tag_id) VALUES (6, 7), (6, 3), (6, 2), (6, 8);

-- 7. Banana Pancakes
INSERT INTO recipes (recipe_id, author_id, title, cook_time_mins, servings, sidenote, is_featured, created_at, updated_at)
  VALUES (7, 1, 'Banana Pancakes', 20, 3, 'Use very ripe, spotty bananas — they make the pancakes sweeter without extra sugar.', 0, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-12 days'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-12 days'));
INSERT INTO recipe_details (recipe_id, ingredients_text, instructions_text)
  VALUES (7, '2 ripe bananas
2 eggs
1 cup flour
1 tsp baking powder
3/4 cup milk
Pinch of salt
Butter for the pan', 'Mash the bananas in a bowl, then whisk in the eggs and milk.
Stir in the flour, baking powder and salt until just combined; small lumps are fine.
Heat a lightly buttered pan over medium heat.
Pour 1/4 cup batter per pancake and cook until bubbles form, about 2 minutes. Flip and cook 1 minute more.');
INSERT INTO recipe_tags (recipe_id, tag_id) VALUES (7, 5), (7, 2);

-- 8. Cold Sesame Cucumber Salad
INSERT INTO recipes (recipe_id, author_id, title, cook_time_mins, servings, sidenote, is_featured, created_at, updated_at)
  VALUES (8, 2, 'Cold Sesame Cucumber Salad', 10, 2, 'Smashing the cucumber (instead of slicing) helps it soak up the dressing.', 0, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-10 days'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-10 days'));
INSERT INTO recipe_details (recipe_id, ingredients_text, instructions_text)
  VALUES (8, '2 cucumbers
1 tsp salt
2 cloves garlic, minced
1 tbsp soy sauce
1 tbsp black vinegar
1 tsp sesame oil
1 tsp sugar
Toasted sesame seeds', 'Smash the cucumbers lightly with the flat of a knife, then cut into bite-size pieces.
Toss with salt and leave for 10 minutes; drain off the liquid.
Mix the garlic, soy sauce, vinegar, sesame oil and sugar.
Pour over the cucumber, toss, and finish with sesame seeds.');
INSERT INTO recipe_tags (recipe_id, tag_id) VALUES (8, 1), (8, 3), (8, 2);

-- 9. One-Pan Roast Vegetables
INSERT INTO recipes (recipe_id, author_id, title, cook_time_mins, servings, sidenote, is_featured, created_at, updated_at)
  VALUES (9, 3, 'One-Pan Roast Vegetables', 35, 4, 'Cut everything roughly the same size so it all finishes at once.', 0, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-8 days'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-8 days'));
INSERT INTO recipe_details (recipe_id, ingredients_text, instructions_text)
  VALUES (9, '1 sweet potato, cubed
1 red pepper, chunked
1 zucchini, sliced
1 red onion, wedged
1 can chickpeas, drained
3 tbsp olive oil
1 tsp smoked paprika
Salt and pepper', 'Heat the oven to 220°C.
Toss all the vegetables and chickpeas with oil, paprika, salt and pepper on a large tray.
Spread out in one layer so they roast rather than steam.
Roast for 25–30 minutes, turning once halfway, until browned at the edges.');
INSERT INTO recipe_tags (recipe_id, tag_id) VALUES (9, 3), (9, 2), (9, 6), (9, 8);

-- 10. Chocolate Mug Cake
INSERT INTO recipes (recipe_id, author_id, title, cook_time_mins, servings, sidenote, is_featured, created_at, updated_at)
  VALUES (10, 2, 'Chocolate Mug Cake', 5, 1, 'Microwaves vary — start checking at 60 seconds. It should still look slightly damp on top.', 0, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-6 days'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-6 days'));
INSERT INTO recipe_details (recipe_id, ingredients_text, instructions_text)
  VALUES (10, '4 tbsp flour
3 tbsp sugar
2 tbsp cocoa powder
1/4 tsp baking powder
3 tbsp milk
2 tbsp oil
1 tbsp chocolate chips', 'Mix the flour, sugar, cocoa and baking powder in a large mug.
Stir in the milk and oil until smooth, then add the chocolate chips.
Microwave on high for 70–90 seconds.
Let it cool for a minute before eating.');
INSERT INTO recipe_tags (recipe_id, tag_id) VALUES (10, 4), (10, 1), (10, 2);

-- 11. Hot & Sour Soup
INSERT INTO recipes (recipe_id, author_id, title, cook_time_mins, servings, sidenote, is_featured, created_at, updated_at)
  VALUES (11, 3, 'Hot & Sour Soup', 25, 4, 'Adjust the vinegar and white pepper at the end — that balance is the whole dish.', 0, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-4 days'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-4 days'));
INSERT INTO recipe_details (recipe_id, ingredients_text, instructions_text)
  VALUES (11, '1 litre chicken or vegetable stock
150 g firm tofu, cut into strips
4 shiitake mushrooms, sliced
1/2 cup bamboo shoots, sliced
2 tbsp soy sauce
3 tbsp rice vinegar
1 tsp white pepper
2 tbsp cornstarch mixed with 3 tbsp water
1 egg, beaten
1 spring onion, sliced', 'Bring the stock to a simmer and add mushrooms and bamboo shoots. Cook 5 minutes.
Add the tofu, soy sauce, vinegar and white pepper.
Stir in the cornstarch slurry and simmer until slightly thickened.
Slowly drizzle in the beaten egg while stirring gently to form ribbons.
Taste for sourness and heat, then serve with spring onion.');
INSERT INTO recipe_tags (recipe_id, tag_id) VALUES (11, 7), (11, 6);

-- 12. Fried Rice with Peas
INSERT INTO recipes (recipe_id, author_id, title, cook_time_mins, servings, sidenote, is_featured, created_at, updated_at)
  VALUES (12, 1, 'Fried Rice with Peas', 15, 2, 'Day-old rice works best. Fresh rice gets mushy.', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-2 days'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-2 days'));
INSERT INTO recipe_details (recipe_id, ingredients_text, instructions_text)
  VALUES (12, '2 cups cooked rice, cold
2 eggs
1/2 cup frozen peas
2 spring onions, sliced
1 tbsp soy sauce
1 tsp sesame oil
2 tbsp oil', 'Heat the oil in a wok until very hot.
Scramble the eggs quickly and push them to the side.
Add the rice and press it against the wok to break up clumps. Stir-fry 3 minutes.
Add the peas and soy sauce, toss for 2 minutes.
Finish with sesame oil and spring onions.');
INSERT INTO recipe_tags (recipe_id, tag_id) VALUES (12, 1), (12, 6), (12, 2);

INSERT INTO favorites (user_id, recipe_id) VALUES
  (2, 3),
  (2, 6),
  (2, 11),
  (3, 1),
  (3, 5),
  (3, 12),
  (1, 1);

INSERT INTO collections (collection_id, user_id, name, description) VALUES
  (1, 2, 'Weeknight dinners', 'Things I can make after a long day of classes.'),
  (2, 2, 'Sweet things', 'Desserts and treats.'),
  (3, 3, 'Meal prep', 'Big batches for the week.');

INSERT INTO collection_recipes (collection_id, recipe_id) VALUES
  (1, 1),
  (1, 3),
  (1, 12),
  (2, 5),
  (2, 10),
  (3, 3),
  (3, 6),
  (3, 9);
