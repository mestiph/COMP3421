# Changes from the Week 8 outline

The brief (*COMP3421 Final Project — Project Details & Assessment Guide*, v1.2) takes priority over the
outline. Everything in the outline's MVP and stretch list was built; the changes below were made to meet
the brief's two-person baseline or to tighten the design.

| Outline | Built | Why |
|---|---|---|
| 4 entities (Users, Recipes, Recipe_Details, Favorites) | Added tags and collections with their relationship tables, bringing the total to eight tables | The pair baseline is four or more entities. Users, recipes, tags and collections each have an independent lifecycle. |
| CRUD on recipes and a favorites toggle | Four complete CRUD flows cover recipes, collections, admin-managed tags and user accounts. | Favorites and collection membership support those flows. See [V22–V25](TESTING.md) for evidence. |
| No roles | **user / admin** roles. Admins manage tags and users and choose Featured recipes. | Brief: accounts & roles *recommended* for pairs. It also gives the outline's `is_featured` column a real owner. |
| Search by title | Search by **title or ingredient** | Elaboration: "what can I make with eggs?" is the common kitchen question. |
| Sorts: Featured, Quickest, A–Z | + **Newest** | Elaboration. |
| Favorites filter toggle | **All / Favorites / My recipes** toggle in the gallery | Elaboration; "My recipes" makes update/delete of own entries easy to find. |
| Dietary & tag filtering (stretch) | Built: tag chips with counts, tags on the form | Stretch goal done. |
| Sharp optimisation (stretch) | Built: EXIF auto-rotate, strip metadata (incl. GPS), 1600px WebP + 640×480 thumbnail | Stretch goal done; stripping GPS also protects users' location. |
| 5 MB upload limit (risk plan) | **8 MB** default, configurable with `MAX_UPLOAD_MB` | Raw phone photos are often 5–8 MB; Sharp shrinks them to ~100–300 KB anyway. |
| `recipes.image_url` | `image_url` **+ `thumb_url`** | Cards load a small thumbnail; the recipe page loads the large image. |
| Error codes 400/401/403/404/500 | + 409 Conflict, 413, 429 | Duplicates and rate limiting need their own codes. |
| Testing | Manual test table, Node checks and Playwright scenarios in the [testing guide](TESTING.md) | Pairs need manual and automated evidence. |
| Cloud deployment (stretch) | [DishMark on Railway](https://dishmark.up.railway.app/) | A persistent volume stores the SQLite database and uploaded photos across deployments. |
| "Minimalist, high-contrast cards" look | Red, navy and cream palette, with the recipe gallery on the home page | Give visitors immediate access to recipes and keep controls usable with touch, keyboard and reduced motion. |

Removed from the outline: nothing. Every outline feature complies with the brief.
