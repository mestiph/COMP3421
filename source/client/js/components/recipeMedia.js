import { html } from '../dom.js';

// Match the seed ID and title so an unrelated recipe cannot inherit a dish photo.
const SAMPLE_TITLES = [
  'Tomato & Egg Stir-Fry',
  'Overnight Oats with Berries',
  'Weeknight Chicken Curry',
  'Garlic Butter Noodles',
  'Mango Sago Dessert',
  'Lentil & Vegetable Soup',
  'Banana Pancakes',
  'Cold Sesame Cucumber Salad',
  'One-Pan Roast Vegetables',
  'Chocolate Mug Cake',
  'Hot & Sour Soup',
  'Fried Rice with Peas',
];

export function recipeMedia(recipe, { full = false, eager = false } = {}) {
  const uploaded = full ? recipe.imageUrl || recipe.thumbUrl : recipe.thumbUrl || recipe.imageUrl;
  const sample = SAMPLE_TITLES[recipe.id - 1] === recipe.title;
  const src = uploaded || `/img/recipes/${sample ? recipe.id : 'default'}.webp`;
  const alt = uploaded ? `Photo of ${recipe.title}` : sample ? `Illustration of ${recipe.title}` : '';
  const width = uploaded ? (full ? 1600 : 640) : 480;
  return html`<img src="${src}" alt="${alt}" width="${width}" height="${width * 0.75}"
    loading="${eager ? 'eager' : 'lazy'}" decoding="async" draggable="false">`;
}
