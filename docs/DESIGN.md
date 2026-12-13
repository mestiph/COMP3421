# Design & interactions

## Product direction and submission milestone

A visitor finds something worth making, saves it, and returns to cook. The submission demo follows one recipe through all three stages on a laptop and phone. A feature earns priority when it removes an interruption in that journey.

| Screen | Primary task | Design and acceptance criteria |
|---|---|---|
| Guest home | Browse and search immediately | Open the searchable gallery with recipe photos in the first viewport. Give guests access to sign-in and registration from the header. |
| Member home | Choose or resume a dish | Open at the gallery with the first result in view. Show one Continue cooking link with the latest unfinished recipe title above the filters. |
| Discovery | Narrow the choices | Keep query, tag, sort and layout together. Use the styled mobile tag list below 640px and the scrollable rail above it. Back restores the selected filters and the position of the opened card. |
| Recipe | Save now or cook | Place Save recipe by the title. Show checked ingredients, completed steps and their count. Finish clears this recipe. Reset asks for confirmation. |
| Personal library | Find a saved dish | Saving requires one action and no collection choice. Removing a dish from a collection preserves its favorite status. |

### Continuity and recovery

A guest save records the recipe and return location in the current tab for 30 minutes. Sign-in and registration both complete the save through the existing idempotent favorites endpoint. An incorrect password preserves the request. Leaving the authentication flow cancels it. A failed save after authentication returns the cook to the original screen with a retry button.

Cooking progress is local to the browser. Entries are keyed by recipe and account, with a separate guest namespace. Each checklist change records the checked indices and the interaction time. Reopening a recipe compares its ingredients and method against the stored text before applying any checks. Finishing, resetting or unchecking everything removes the entry and exposes the next unfinished recipe on the gallery.

### Presentation and priorities

Use the existing cream, navy and chili-red palette, outlined controls, and readable text labels. Hover highlights interactive controls, keyboard focus gets an outline, selected controls retain their filled treatment, and the tag scrollbar stays highlighted while held. The custom cursor reappears after release. Reduced-motion navigation swaps screens directly.

The release gate is the complete discover–save–cook journey on both viewports, supported by the [visual acceptance suite](TESTING.md). Cross-device progress and meal planning are candidates for a later release.

## 1. Visual system

The cream background and navy text keep the gallery readable. Chili red marks primary actions and active states. Inter Tight gives headings a clear hierarchy, Instrument Serif adds emphasis, and Space Mono distinguishes recipe metadata.

## 2. The interaction checklist

Every effect has one job. Mouse-only effects are switched off on touch screens, and with
**Reduce motion** turned on in the OS nothing moves, but everything still works.

| # | Effect | What it does in DishMark | Try it |
|---|---|---|---|
| 1 | Hover | Nav labels roll up, cards lift and zoom, list rows fill red, button arrows swap, back links nudge | Any page |
| 2 | Custom cursor | Red "multiplayer" arrow; shows a name tag on things you can act on (Open, Save, Drag, Upload); turns navy on red; text fields keep the normal I-beam | Desktop, any page |
| 3 | Pointer-reactive 404 | The 404 illustrates the pointer position with a checkerboard highlight | Not found page |
| 4 | Dropdown | Account menu (keyboard: ↓ to open, arrows to move, Esc to close) | Logged in, header |
| 5 | Magnetic button | The footer button moves a few pixels toward a nearby mouse pointer | Add a recipe (footer) |
| 6 | Mouse-follow rotation | The recipe photo tilts in 3D. The cursor and list preview respond to mouse movement | Recipe detail, List layout |
| 7 | Tilt card | Recipe cards and collection tiles tilt in 3D under the pointer | Home grid |
| 8 | Hover reveal | Cards reveal the first ingredients under “You’ll need” | Home |
| 9 | Tooltip | Icon-only buttons explain themselves (mouse after a short pause, keyboard immediately) | Ribbon and recipe actions |
| 10 | Cursor spotlight | A soft glare and a red edge light follow the pointer across cards | Home grid, collections |
| 11 | Shared element transition | The photo moves from the card into the recipe header and back into the same card. Its corners change shape during the move, and the outgoing image stays visible until the incoming image has nearly landed. | Open any recipe, then Back or "All recipes" |
| 12 | Tabs | Account (Profile / Security) and Admin (Tags / Users) with a sliding indicator; ←/→/Home/End. The strip scrolls sideways on narrow screens without showing a scrollbar (the indicator's springy overshoot used to flash one) | Account, Admin |
| 13 | Icon morphing | Menu ≡ → ✕, search 🔍 → ✕ (clear), eye → eye-slash, save ribbon → filled + tick, + → −, step number → tick | Header (phone), search, password fields, recipe page |
| 14 | Ripple | Press ripple from the pointer (from the centre for keyboard presses) | Buttons, chips, tabs |
| 15 | Success feedback | Buttons turn green with a drawn tick ("Added", "Saved"); saving a favorite splashes sauce dots | Forms, Save on a recipe |
| 16 | Toast | Built from the button parts: a navy pill (red for errors) with a round badge like a button's icon circle, Inter Tight text, and the countdown as a ring around the close button (pauses on hover/focus). The badge pops in and its tick is traced; swipe to dismiss; stack and collapse. Inside the collection dialog a status line is used instead, so nothing covers its buttons | Any action |
| 17 | Drawer | Phone menu: full-height red drawer with huge numbered links; swipe right or Esc to close | Phone width |
| 18 | Layout animation | Cards slide to new positions when you sort/filter, Grid ↔ List morph, removed cards close the gap, sliding pills/indicators | Home browse section |
| 19 | Accordion | Animated `<details>`: sample accounts, cook's note in the form, danger zone | Login, form, Account → Security |
| 20 | Skeleton | Shimmering placeholders for cards, recipe detail, account and admin | Slow connection |
| 21 | Modal | Scales in with a blurred backdrop; on phones it's a bottom sheet you can drag down; exit animation | Add to collection, confirms |
| 22 | Error feedback | The form shakes, fields get a red pulse and an inline message, the first invalid field gets focus | Submit an empty form |
| 23 | Page transition | A 180 ms CSS fade. When the browser supports View Transitions, a shared recipe photo moves in 280 ms. The header stays fixed. | Any navigation |

## 3. Rules that keep it usable

- **One motion language.** Two easing curves only (`--ease`, `--ease-back`), most moves 200–600 ms.
- **Reduced motion.** `prefers-reduced-motion: reduce` disables page transitions, tilting and magnets. Text that usually animates appears immediately.
- **Consistent small parts.** Toasts, buttons and badges share one kit: pills, round icon circles, Inter Tight
  labels, red/navy/cream only.
- **Page transitions stay intact.** No animation starts or ends at exactly `scale(0)` (a layer that can't be
  inverted when the old page is captured blanked it on high-density screens), and logging in or out updates
  the header together with the next page rather than one frame before it.
- **Touch screens.** The drawer, bottom sheet and press feedback support touch. Hover effects require a mouse or trackpad.
- **Keyboard.** Skip link; every control is reachable; visible focus ring (cream on red/navy bands);
  dropdowns, tabs, accordions and dialogs support keyboard navigation. "/" focuses search.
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
| `client/js/motion.js` | Shared helpers: reduced-motion/touch checks, FLIP, shake, success tick, burst, word split |
| `client/js/effects/cursor.js` | Custom cursor + labels |
| `client/js/effects/pointer.js` | Ripple, magnetic, tilt + spotlight, checker reveal, look-at rotation (one pointer loop) |
| `client/js/components/*.js` | Tooltip, tabs, segmented pill, accordion, header (dropdown + drawer), cards |
| `client/js/router.js` | Runs each page change inside a view transition, names the flying photo, scroll memory (Back returns to the item you opened), `data-back` links |
