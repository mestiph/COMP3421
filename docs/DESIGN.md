# Design & interactions

## Product direction and submission milestone

A visitor finds something worth making, saves it, and returns to cook. The submission demo follows one recipe through all three stages on a laptop and phone. A feature earns priority when it removes an interruption in that journey.

| Screen | Primary task | Design and acceptance criteria |
|---|---|---|
| Guest home | Browse and search immediately | Open the searchable gallery with recipe photos in the first viewport. Give guests access to sign-in and registration from the header. |
| Member home | Choose or resume a dish | Open at the gallery with the first result in view. Show one Continue cooking link with the latest unfinished recipe title above the filters. |
| Discovery | Narrow the choices | Use a single card grid. Below 640px, two pills show the selected tag and sort order. Wider screens keep the tag rail. Back restores filters, scroll position and link focus without leaving an ingredient overlay after mouse navigation. |
| Recipe | Save now or cook | Place Save recipe by the title and put collection, print and owner actions under More. Show checked ingredients, completed steps and their count. Finish clears this recipe. Reset asks for confirmation. |
| Personal library | Find a saved dish | Saving requires one action and no collection choice. Removing a dish from a collection preserves its favorite status. |

### Continuity and recovery

A guest save records the recipe and return location in the current tab for 30 minutes. Sign-in and registration both complete the save through the existing idempotent favorites endpoint. An incorrect password preserves the request. Leaving the authentication flow cancels it. A failed save after authentication returns the cook to the original screen with a retry button.

Cooking progress is local to the browser. Entries are keyed by recipe and account, with a separate guest namespace. Each checklist change records the checked indices and the interaction time. Reopening a recipe compares its ingredients and method against the stored text before applying any checks. Finishing, resetting or unchecking everything removes the entry and exposes the next unfinished recipe on the gallery.

### Presentation and priorities

Use the existing cream, navy and chili-red palette, outlined controls, and readable text labels. Hover highlights interactive controls, keyboard focus gets an outline, selected controls retain their filled treatment, and the tag scrollbar stays highlighted while held. Reduced-motion navigation swaps screens directly.

The release gate is the complete discover–save–cook journey on both viewports, supported by the [visual acceptance suite](TESTING.md). Cross-device progress and meal planning are candidates for a later release.

## Visual system and interactions

DishMark uses cream backgrounds, navy text and chili red for actions and active states. Space Mono sets the tone in headings, navigation, controls, and metadata. Atkinson Hyperlegible supports reading longer text, including ingredients and cooking steps. The gallery has one New recipe entry point for signed-in members. Filter and recipe disclosures support Escape and return focus to their triggers.

Cards and buttons use hover and keyboard focus feedback. The tag scrollbar highlights on hover and drag. Recipe photos tilt slightly with a mouse, with the cooking time in a separate column. Regular pages render directly. Eligible recipe links animate the shared photo. Reduced motion skips the photo transition and tilt.

For day-to-day editing, start in `source/client/js/views/gallery.js` for discovery or `source/client/js/views/recipe.js` for cooking. Workspace settings hide dependencies, local data, generated reports, fonts and images in the VS Code Explorer. Use [Testing](TESTING.md) to open the current visual report.
