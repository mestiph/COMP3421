# Changes from the Week 8 outline

The brief (*COMP3421 Final Project — Project Details & Assessment Guide*, v1.2) takes priority over the
outline. Everything in the outline's MVP and stretch list was built; the changes below were made to meet
the brief's two-person baseline or to tighten the design.

| Outline | Built | Why |
|---|---|---|
| 4 entities (Users, Recipes, Recipe_Details, Favorites) | 6 entities in 8 tables: + **Tags** (with `recipe_tags`) and **Collections** (with `collection_recipes`) | Brief: pairs need **4+ data entities** and **4+ complete CRUD flows**. Recipes and Favorites alone give two. |
| CRUD on recipes; favorites toggle | CRUD flows: **Recipes**, **Favorites**, **Collections** (+ add/remove recipes), **Tags** (admin), **Account** (profile, password, delete), **Users** (admin role/delete) | Same baseline requirement; collections fit the "bookmark manager" idea. |
| No roles | **user / admin** roles. Admins manage tags and users and choose Featured recipes. | Brief: accounts & roles *recommended* for pairs. It also gives the outline's `is_featured` column a real owner. |
| Search by title | Search by **title or ingredient** | Elaboration: "what can I make with eggs?" is the common kitchen question. |
| Sorts: Featured, Quickest, A–Z | + **Newest** | Elaboration. |
| Favorites filter toggle | **All / Favorites / My recipes** toggle in the gallery | Elaboration; "My recipes" makes update/delete of own entries easy to find. |
| Dietary & tag filtering (stretch) | Built: tag chips with counts, tags on the form | Stretch goal done. |
| Sharp optimisation (stretch) | Built: EXIF auto-rotate, strip metadata (incl. GPS), 1600px WebP + 640×480 thumbnail | Stretch goal done; stripping GPS also protects users' location. |
| 5 MB upload limit (risk plan) | **8 MB** default, configurable with `MAX_UPLOAD_MB` | Raw phone photos are often 5–8 MB; Sharp shrinks them to ~100–300 KB anyway. |
| `recipes.image_url` | `image_url` **+ `thumb_url`** | Cards load a small thumbnail; the recipe page loads the large image. |
| Error codes 400/401/403/404/500 | + 409 Conflict, 413, 429 | Duplicates and rate limiting need their own codes. |
| Testing (not in outline) | 47 automated API tests + manual test table | Brief: pairs need **manual + some automated tests**. |
| Cloud deployment (stretch) | Config included (`render.yaml`, docs). Not deployed yet. | Optional +5 bonus; needs your own hosting account. |
| "Minimalist, high-contrast cards" look | Bold red / navy / cream system with heavy display type, plus an interaction layer (24 patterns; see `docs/DESIGN.md`) | Team request after the first build: match the energy of a reference site while keeping the app usable (reduced motion, touch, keyboard all handled). |

Removed from the outline: nothing. Every outline feature complies with the brief.
