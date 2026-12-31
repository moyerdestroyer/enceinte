# Enceinte changelog

## 0.1.0 · Preview candidate

The first npm candidate includes the semantic HTML reader, Sass and CSS, local fonts, optional lettering measurements and Vite notice helpers. Run `npx enceinte-start my-comic` after installation to generate an editable static example.

### Migrating from the local 0.0.1 prototype

- In continuous spreads, Next and Previous move by visible row. Both IDs appear in `position.visibleIds`. Use `goTo(id)` for a particular member.
- Save the new `position.offsetY` value for bookmarks. It measures the viewport top within the selected stop, including paged scrolling. Older offsets taken at the reading line may resume lower on the page.
- Encode IDs with `encodeURIComponent` before adding a literal `@percentage` to hand-written deep links. Back restores hashless initial positions. History entries retain host state.
- Window scrolling resets on page turns when the previous page has scrolled above the viewport. A short final section becomes active at the bottom.
- Object jumps require exactly one ID or stage index. Invalid nested reading stops are rejected before mounting. Tall-page offsets follow the actual scroll position after clamping, zoom and mode changes.
- Theme changes preserve book geometry. Reader turns retain keyboard focus when a focused page disappears. Stage effects follow stage intersection and resume after reduced motion.
- The package now supports Node 20.19+ consumers. Development still uses Node 24+ and npm 11+.

The Reader Lab includes experimental page inspection and bookmark controls, and the specimen book homepage includes example search across all six labs. See the [compatibility policy](packages/enceinte/README.md#compatibility-and-api-policy) for scope.
