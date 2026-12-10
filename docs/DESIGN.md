# Design & interactions

DishMark's visual style is adapted from a reference video of a motion-heavy agency site (the "SLICK"
studio reel). That site is a long scrolling page, and DishMark is an app, so each idea was translated
into something with a job in the app rather than copied as decoration.

## 1. From the reference to DishMark

| In the reference | In DishMark | Where |
|---|---|---|
| Saturated red, deep navy and warm off-white, alternating as full-width bands | Chili red `#E5231B`, navy `#0E1322`, cream `#EFEAE0`, used as bands: red hero, navy marquee, cream content, navy footer | `css/styles.css` tokens |
| Ultra-heavy grotesk headlines with tight tracking | **Inter Tight** 800–900, letter-spacing −0.05em | all page titles |
| Red italic serif accent words ("played *with.*") | **Instrument Serif** italic for one accent per headline ("Built to *keep.*") | `.display-title em` |
| Small monospace index labels ("01 / STUDIO") | **Space Mono** labels that index real sequences ("01 / DishMark", "Recipe / 05") | `.label` |
| Giant "SLICK" wordmark with a checker pattern | Giant "DISHMARK" wordmark; a navy/cream checkerboard appears inside the letters around your pointer | Home hero, 404 |
| Thick paint-stroke trail following the cursor (red on light, black on red) | **Sauce trail**: a tapering red brush stroke that retracts when you stop. It only appears in the "Why DishMark" statement, drawn behind the text, so it never covers content | Home (guests), `js/effects/trail.js` |
| Glossy 3D object that follows the cursor and rotates | *Dropped.* An earlier version had glossy ribbon bookmarks hanging from the top of the hero, login and 404 pages. They read as decoration with no job, and their top edge showed when they swung, so they were removed. The bookmark ribbon remains as the Save button on every card | — |
| Outline + solid text marquee | Tag marquee on navy, alternating outline/solid, two rows in opposite directions | Home |
| Service panels: huge "01 / 02 / 03" with an object overlapping the number | **Featured carousel** panels (red / navy / cream) with a huge number and the recipe photo over it; recipe pages show the cook time the same way | Home, recipe page |
| Design-tool moment: selection box, collaborator cursors, comments | Home statement "Most recipes get scrolled past. Yours get *cooked.*" with a hover selection box and "Alice"/"Bob" cursors; the cook's note is shown as a comment bubble | Home, recipe page |
| Pill buttons with an arrow in a circle | Pill buttons whose arrow slides out and back in on hover | `.btn` + `btnIcon()` |
| Checker/pixel wipes between states | **Page transitions** in three kinds, picked by what you did: a red **liquid** wave from the top right to the bottom left (reversed on Back), an **ink** circle that grows from the button you pressed, and the **photo** flight when a recipe opens or closes. (An earlier "frosted dither" was replaced: one blur-and-dissolve for every page felt monotonous) | `js/transitions.js`, `css/effects.css` |
| Work list with an image that follows the cursor | **List layout** of recipes: hovering a row fills it red and floats the recipe photo beside the pointer | Home, Grid/List switch |

## 2. The interaction checklist

Every effect has one job. Mouse-only effects are switched off on touch screens, and with
**Reduce motion** turned on in the OS nothing moves, but everything still works.

| # | Effect | What it does in DishMark | Try it |
|---|---|---|---|
| 1 | Hover | Nav labels roll up, cards lift and zoom, list rows fill red, button arrows swap, back links nudge | Any page |
| 2 | Custom cursor | Red "multiplayer" arrow; shows a name tag on things you can act on (Open, Save, Drag, Upload); turns navy on red; text fields keep the normal I-beam | Desktop, any page |
| 3 | Pointer-reactive background | The hero wordmark reveals a checkerboard around the pointer; in the "Why DishMark" statement the sauce trail paints behind the text | Home hero, Why DishMark (guests), 404 |
| 4 | Dropdown | Account menu (keyboard: ↓ to open, arrows to move, Esc to close) | Logged in, header |
| 5 | Magnetic button | A slight pull (at most 6 px) when the pointer is on or within 12 px of the button. Used on two buttons only, so it marks the main way forward instead of making everything move | "Browse recipes" (hero), "Add a recipe" (footer) |
| 6 | Mouse-follow rotation | Featured and recipe photos turn in 3D to "look at" the pointer; the cursor arrow and the list-view photo lean with your speed | Featured carousel, recipe page, List layout |
| 7 | Tilt card | Recipe cards and collection tiles tilt in 3D under the pointer | Home grid |
| 8 | Hover reveal | Cards slide up "You'll need" with the first ingredients; the home statement shows a selection box | Home |
| 9 | Tooltip | Icon-only buttons explain themselves (mouse after a short pause, keyboard immediately) | Ribbon, recipe actions, carousel arrows |
| 10 | Cursor spotlight | A soft glare and a red edge light follow the pointer across cards | Home grid, collections |
| 11 | Shared element transition | The photo flies from the card into the recipe page header and back into the same card, keeping its rounded corners and shadow both ways; on the way back the large sharp picture stays until it has nearly landed (Back returns you to where you were) | Open any recipe, then Back or "All recipes" |
| 12 | Carousel | Featured panels: arrows, dots, swipe on phones, ←/→/Home/End on the focused track. Dragging with the mouse follows the pointer; a drag of a tenth of a panel or a quick flick moves on, and every change glides into place (a throw carries on at its own speed). Pulling past either end gives a little. The counter rolls to the new number | Home |
| 13 | Tabs | Account (Profile / Security) and Admin (Tags / Users) with a sliding indicator; ←/→/Home/End. The strip scrolls sideways on narrow screens without showing a scrollbar (the indicator's springy overshoot used to flash one) | Account, Admin |
| 14 | Icon morphing | Menu ≡ → ✕, search 🔍 → ✕ (clear), eye → eye-slash, save ribbon → filled + tick, + → −, step number → tick | Header (phone), search, password fields, recipe page |
| 15 | Ripple | Press ripple from the pointer (from the centre for keyboard presses) | Buttons, chips, tabs |
| 16 | Success feedback | Buttons turn green with a drawn tick ("Added", "Saved"); saving a favorite splashes sauce dots | Forms, Save on a recipe |
| 17 | Toast | Built from the button parts: a navy pill (red for errors) with a round badge like a button's icon circle, Inter Tight text, and the countdown as a ring around the close button (pauses on hover/focus). The badge pops in and its tick is traced; swipe to dismiss; stack and collapse. Inside the collection dialog a status line is used instead, so nothing covers its buttons | Any action |
| 18 | Drawer | Phone menu: full-height red drawer with huge numbered links; swipe right or Esc to close | Phone width |
| 19 | Layout animation | Cards slide to new positions when you sort/filter, Grid ↔ List morph, removed cards close the gap, sliding pills/indicators | Home browse section |
| 20 | Accordion | Animated `<details>`: sample accounts, cook's note in the form, danger zone | Login, form, Account → Security |
| 21 | Skeleton | Shimmering placeholders for cards, featured panel, recipe page, account, admin | Slow connection |
| 22 | Modal | Scales in with a blurred backdrop; on phones it's a bottom sheet you can drag down; exit animation | Add to collection, confirms |
| 23 | Error feedback | The form shakes, fields get a red pulse and an inline message, the first invalid field gets focus | Submit an empty form |
| 24 | Page transition | Three kinds, chosen per navigation (View Transitions API, about 0.7 s): **liquid** (a red wave crosses from the top right to the bottom left with the new page behind it; Back runs it the other way), **ink** (after pressing a button such as New recipe, Log in or Save, the new page grows in a circle from that button behind a red rim) and **photo** (opening or closing a recipe: the old page drops away, the photo flies, the new page rises in). The header stays put. Simple fade in other browsers | Any navigation |

## 3. Rules that keep it usable

- **One motion language.** Two easing curves only (`--ease`, `--ease-back`), most moves 200–600 ms.
- **Reduced motion.** `prefers-reduced-motion: reduce` turns off transitions, page transitions, carousel glides,
  tilt, magnets, marquee and trail; text that normally slides in is simply shown.
- **Consistent small parts.** Toasts, buttons and badges share one kit: pills, round icon circles, Inter Tight
  labels, red/navy/cream only.
- **Page transitions stay intact.** No animation starts or ends at exactly `scale(0)` (a layer that can't be
  inverted when the old page is captured blanked it on high-density screens), and logging in or out updates
  the header together with the next page rather than one frame before it.
- **Touch screens.** No custom cursor, trail, tilt or magnets (they need a hovering mouse); the drawer,
  bottom sheet, carousel swipe and ripples remain.
- **Keyboard.** Skip link; every control is reachable; visible focus ring (cream on red/navy bands);
  dropdown, tabs, carousel, accordions and dialogs follow WAI-ARIA keyboard patterns; "/" focuses search.
- **Effects never cover content.** The sauce trail runs only inside the "Why DishMark" statement and is
  drawn behind its text; the red accent word has a cream edge so it stays legible over the stroke.
- **Restraint.** Magnetic pull on two buttons only, and only a few pixels. Nothing moves on its own except
  the tag marquee and the two collaborator cursors in the statement.
- **Back means back.** Browser Back, "All recipes" and "Find another recipe" return you to the recipe you
  opened, with the same "Show more" pages loaded. Arriving at the list any other way lands on the
  Browse section (04), not the top of the page.
- **No extra libraries.** Everything is vanilla JS + CSS (Web Animations API, View Transitions API,
  Popover API for the cursor/tooltip layer).

## 4. Where the code lives

| File | Responsibility |
|---|---|
| `client/css/styles.css` | Tokens, typography, layout, components (the look) |
| `client/css/effects.css` | Every transition, keyframe, morph and the reduced-motion overrides |
| `client/js/motion.js` | Shared helpers: reduced-motion/touch checks, FLIP, shake, success tick, burst, word split, scroll reveal |
| `client/js/effects/cursor.js` | Custom cursor + labels |
| `client/js/effects/trail.js` | Sauce trail canvas (attached to the "Why DishMark" statement only) |
| `client/js/effects/pointer.js` | Ripple, magnetic, tilt + spotlight, checker reveal, look-at rotation (one pointer loop) |
| `client/js/components/*.js` | Tooltip, tabs, segmented pill, accordion, carousel, header (dropdown + drawer), cards |
| `client/js/router.js` | Runs each page change inside a view transition, names the flying photo, scroll memory (Back returns to the item you opened), `data-back` links |
| `client/js/transitions.js` | Picks the transition (photo / ink / liquid), remembers the last button pressed, and builds the wave and ink shapes for the window size |
