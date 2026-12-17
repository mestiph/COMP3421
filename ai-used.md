# DishMark AI Use Declaration

**COMP3421 Web Application Design and Development**

The Hong Kong Polytechnic University, Semester 1, 2026/27

## 1. Project scope and responsibilities

DishMark follows the course’s **vibe coding** route. We used AI-generated code
and do not claim the hand-coding bonus. Our Week 8 outline established the
project idea, requirements, initial data model and user experience goals.

- **LIAO Hsiang-Che** (24110087D) — Front-end development
- **JIANG Hao** (24099915D) — Back-end development

## 2. Tools and purposes

### Anthropic Claude — Claude Opus 5.5

We used Claude through claude.ai to generate the initial application from our
outline and the assessment guide. This included the server, browser client,
database schema, sample data, tests and draft documentation. Claude also
assisted with the visual redesign and interaction patterns.

### OpenAI Codex — GPT-6

Codex helped implement recipe card interactions, responsive layouts, saved
cooking progress and English date formatting. It also helped write and run
tests, review the project against the assessment guide, draft the joint report
and prepare the Word documents and this Markdown declaration.

### OpenAI ChatGPT — Image generation

ChatGPT generated the [bundled recipe illustrations](source/client/img/recipes/).
We did not record the image model version. This disclosure covers the bundled
images only. Members can upload their own photographs separately.

## 3. Design review and revisions

We reviewed the generated interface and requested changes based on problems
we encountered while using it.

- **Gallery.** Guests and members now see recipes immediately. Going Back
  restores the previous filters and reading position.
- **Mobile filters.** The tag and sort controls display the selected values
  so users can see their choices without reopening the menus.
- **Recipe editor.** Each ingredient and instruction has its own row.
- **Recipe details.** The cooking time stays clear of the tilting photograph.
  We simplified page transitions and removed the keep-screen-on feature.
- **Collections.** During a walkthrough, a notification covered the **Done**
  button. The confirmation now appears inside the dialog.

## 4. Scope of generated work

### Server and database

AI assisted with Express routes, authentication, input validation, recipe
image processing, the initial schema, sample data and database setup scripts.
The back end was later reorganised into routes, middleware and shared
data-access functions.

**Files** — [Server](source/server/) and [database](source/database/)

### Interface

AI assisted with browser views, routing, form controls, checklist persistence
and saving a recipe through sign-in. Changes to `gallery.js`, `recipe.js`,
`card.js`, `motion.js` and `collections.js` addressed sorting, ingredient
overlays, removing favorites and card tilt. The collection dialog uses
`collectionPicker.js`.

**Files** — [HTML](source/client/index.html), [CSS](source/client/css/) and
[JavaScript](source/client/js/)

### Security

AI assisted with session-secret validation, role checks, request limits,
image file size and pixel limits, administrator credentials and the development
server’s network settings. Related tests include `security.test.js` and
`rate-limits.test.js`.

**Files** — [Configuration](source/server/config.js),
[middleware](source/server/middleware/) and [server libraries](source/server/lib/)

### Testing

AI helped write Node and Playwright tests covering the full create, read,
update and delete cycles for recipes, collections, tags and accounts. Browser
tests also check mobile filters, layout, cooking-time visibility, Back
navigation, English dates and blocked browser storage. The visual report
includes screenshots of the tested states.

**Files** — [Node tests](source/tests/), [browser tests](source/e2e/) and
[Playwright configuration](source/playwright.config.js)

### Documentation

AI helped draft the [README](README.md), [project documentation](docs/),
security and testing records, assessment review, joint report and AI-use
declaration.

## 5. Verification and accountability

The [testing record](docs/TESTING.md) distinguishes automated results from
earlier manual observations. The recorded verification run passed all
**76 Node checks** and **38 Playwright scenarios**.

Codex inspected rendered pages at phone and desktop widths and checked the
browser console for errors. Earlier checks covered a clean installation and
confirmed that saved data persisted across separate Node processes.

The project review also covered route permissions, input validation and SQL
parameter binding. Each member remains responsible for understanding and
explaining the submitted work, including generated code.

### Member confirmation

Each member still needs to confirm their individual tool use, personal edits
and manual checks.

- [ ] LIAO Hsiang-Che
- [ ] JIANG Hao
