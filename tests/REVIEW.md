# Review of the test suite

One row per specification that the manual mentions as the source of something CSSPager implements, in alphabetical order within each group. A row is marked "Reviewed" only when the specification was read to its last line and every missing case was written. "Cases in" in the second column means that the specification has no test file of its own and names the files that hold cases for it. "None" means that it has no cases yet.

- Missing: cases the specification requires that had no test when the review of the specification started.
- Added: cases written during the review.
- Corrected: existing cases that were wrong and were changed.

## CSS, MathML, SVG and related specifications

| Specification | Test files | Status | Missing | Added | Corrected |
| --- | --- | --- | --- | --- | --- |
| compat | compat | Reviewed | 94 | 94 | 0 |
| compositing-1 | compositing-1 | Reviewed | 9 | 9 | 10 |
| css-align-3 | css-align-3 | Reviewed | 44 | 44 | 4 |
| css-anchor-position-1 | css-anchor-position-1, css-anchor-position-1-try | Reviewed | 46 | 46 | 12 |
| css-anchor-position-2 | css-anchor-position-2 | Reviewed | 39 | 39 | 1 |
| css-backgrounds-4 | css-backgrounds-4, css-backgrounds-4-clip, css-backgrounds-4-images, css-backgrounds-4-longhands | Reviewed | 162 | 162 | 11 |
| css-borders-4 | css-borders-4, css-borders-4-contour, css-borders-4-corner, css-borders-4-decorations, css-borders-4-image, css-borders-4-longhands, css-borders-4-shadow, css-borders-4-stripes | Reviewed | 258 | 258 | 5 |
| css-box-4 | css-box-4, css-box-4-edges, css-box-4-trim | Reviewed | 148 | 148 | 0 |
| css-break-4 | css-break-4, css-break-4-rules | Reviewed | 60 | 60 | 2 |
| css-cascade-5 | css-cascade-5, css-cascade-5-layers, css-cascade-5-values, css-cascade-rules | Reviewed | 73 | 73 | 0 |
| css-cascade-6 | css-cascade-6, cases in css-cascade-rules | Reviewed | 40 | 40 | 1 |
| css-color-4 | css-color-4, css-color-4-interpolation, css-color-4-opacity, css-color-4-values | Reviewed | 92 | 92 | 2 |
| css-color-5 | css-color-5, css-color-5-device, css-color-5-mix, css-color-5-relative | Reviewed | 103 | 103 | 20 |
| css-color-adjust-1 | css-color-adjust-1, css-color-adjust-1-values | Reviewed | 23 | 23 | 0 |
| css-color-hdr-1 | css-color-hdr-1, css-color-hdr-1-colors, css-color-hdr-1-limit | Reviewed | 54 | 54 | 4 |
| css-conditional-3 | css-conditional-3 | Reviewed | 45 | 45 | 4 |
| css-conditional-5 | css-conditional-5, css-conditional-rules | Reviewed | 64 | 64 | 6 |
| css-contain-2 | css-contain-2, css-contain-2-types, css-contain-2-values, css-contain-2-visibility | Reviewed | 79 | 79 | 1 |
| css-content-3 | css-content-3, css-content-3-bookmarks, css-content-3-generated, css-content-3-quotes, css-content-3-references | Reviewed | 77 | 77 | 1 |
| css-counter-styles-3 | css-counter-styles-3, css-counter-styles-3-predefined, css-counter-styles-3-rule | Reviewed | 47 | 47 | 0 |
| css-display-4 | css-display-4, css-display-4-boxes, css-display-4-run-in, css-display-4-values | Reviewed | 72 | 72 | 4 |
| css-flexbox-1 | css-flexbox-1, css-flexbox-1-breaks, css-flexbox-1-items, css-flexbox-1-layout, css-flexbox-1-values | Reviewed | 85 | 85 | 2 |
| css-fonts-4 | css-fonts-4, css-fonts-4-basics, css-fonts-4-faces, css-fonts-4-features, css-fonts-4-palettes, css-fonts-4-rules | Reviewed | 132 | 132 | 1 |
| css-fonts-5 | css-fonts-5, css-fonts-5-descriptors, css-fonts-5-sources | Reviewed | 61 | 61 | 1 |
| css-gaps-1 | css-gaps-1, css-gaps-1-gutters, css-gaps-1-segments, css-gaps-1-values | Reviewed | 72 | 72 | 0 |
| css-gcpm-3 | css-gcpm-3, css-gcpm-3-footnote | Pending | | | |
| css-grid-2 | css-grid-2 | Pending | | | |
| css-grid-3 | css-grid-3 | Pending | | | |
| css-images-3 | css-images-3 | Pending | | | |
| css-images-4 | css-images-4 | Pending | | | |
| css-inline-3 | css-inline-3 | Pending | | | |
| css-line-grid-1 | css-line-grid-1 | Pending | | | |
| css-link-params-1 | css-link-params-1 | Pending | | | |
| css-lists-3 | css-lists-3 | Pending | | | |
| css-logical-1 | css-logical-1 | Pending | | | |
| css-masking-1 | css-masking-1 | Pending | | | |
| css-mixins-1 | css-mixins-1 | Pending | | | |
| css-multicol-2 | css-multicol-2 | Pending | | | |
| css-namespaces-3 | cases in selectors-4 | Pending | | | |
| css-nesting-1 | cases in selectors-4 | Pending | | | |
| css-overflow-3 | css-overflow-3 | Pending | | | |
| css-overflow-4 | css-overflow-4, css-overflow-4-text | Pending | | | |
| css-page-3 | css-page-3 | Pending | | | |
| css-page-floats-3 | css-page-floats-3 | Pending | | | |
| css-position-3 | css-position-3 | Pending | | | |
| css-position-4 | css-position-4 | Pending | | | |
| css-properties-values-api-1 | css-properties-values-api-1 | Pending | | | |
| css-pseudo-4 | css-pseudo-4 | Pending | | | |
| css-regions-1 | css-regions-1 | Pending | | | |
| css-rhythm-1 | css-rhythm-1 | Pending | | | |
| css-round-display-1 | css-round-display-1 | Pending | | | |
| css-ruby-1 | css-ruby-1 | Pending | | | |
| css-shapes-1 | css-shapes-1 | Pending | | | |
| css-shapes-2 | cases in css-round-display-1 | Pending | | | |
| css-sizing-3 | css-sizing-3, css-sizing-3-box-sizing | Pending | | | |
| css-sizing-4 | css-sizing-4 | Pending | | | |
| css-syntax-3 | cases in css-cascade-rules | Pending | | | |
| css-tables-3 | css-tables-3 | Pending | | | |
| css-text-4 | css-text-4 | Pending | | | |
| css-text-decor-4 | css-text-decor-4 | Pending | | | |
| css-transforms-1 | css-transforms-1 | Pending | | | |
| css-transforms-2 | css-transforms-2 | Pending | | | |
| css-ui-4 | css-ui-4 | Pending | | | |
| css-values-3 | cases in csspager-extensions, svg2-struct | Pending | | | |
| css-values-4 | cases in css-counter-styles-3, csspager-extensions | Pending | | | |
| css-viewport-1 | css-viewport-1 | Pending | | | |
| css-will-change-1 | css-will-change-1 | Pending | | | |
| css-writing-modes-4 | css-writing-modes-4 | Pending | | | |
| css2 | css2 | Pending | | | |
| css3-exclusions | css3-exclusions | Pending | | | |
| CSSPager extensions (manual) | csspager-extensions | Pending | | | |
| fill-stroke-3 | fill-stroke-3, fill-stroke-3-decorations | Pending | | | |
| filter-effects-1 | filter-effects-1 | Pending | | | |
| filter-effects-2 | filter-effects-2 | Pending | | | |
| mathml-core | mathml-core, mathml-core-elements, mathml-core-layout, mathml-core-operators, mathml-core-scripts | Reviewed | 118 | 118 | 16 |
| mathml4 (with MathML 3 for `linebreak` on `mspace`) | mathml4, mathml4-characters, mathml4-content, mathml4-content-operators, mathml4-elementary, mathml4-enclosures, mathml4-layout, mathml4-linebreaking, mathml4-mixing, mathml4-scripts, mathml4-tables | Reviewed | 294 | 294 | 0 |
| mediaqueries-5 | mediaqueries-5 | Pending | | | |
| motion-1 | motion-1 | Pending | | | |
| selectors-4 | selectors-4 | Pending | | | |
| selectors-5 | selectors-5 | Pending | | | |
| svg-markers | None | Pending | | | |
| svg-strokes | None | Pending | | | |
| svg2-coords | svg2-coords | Pending | | | |
| svg2-embedded | svg2-embedded | Pending | | | |
| svg2-geometry | svg2-geometry | Pending | | | |
| svg2-linking | svg2-linking | Pending | | | |
| svg2-painting | svg2-painting | Pending | | | |
| svg2-paths | svg2-paths | Pending | | | |
| svg2-pservers | svg2-pservers | Pending | | | |
| svg2-render | svg2-render | Pending | | | |
| svg2-shapes | svg2-shapes | Pending | | | |
| svg2-struct | svg2-struct | Pending | | | |
| svg2-styling | svg2-styling | Pending | | | |
| svg2-text | svg2-text | Pending | | | |
| svg2-types | svg2-types | Pending | | | |

## TeX and LaTeX sources

| Source | Test files | Status | Missing | Added | Corrected |
| --- | --- | --- | --- | --- | --- |
| amsbsy (with amsgen) | tex-amsbsy | Pending | | | |
| amscd | tex-amscd | Pending | | | |
| amsfonts | tex-amsfonts | Pending | | | |
| amsmath | tex-amsmath | Pending | | | |
| amsopn | tex-amsopn | Pending | | | |
| amssymb (with amssym) | tex-amssymb | Pending | | | |
| amstext | tex-amstext | Pending | | | |
| amsxtra | tex-amsxtra | Pending | | | |
| array | None | Pending | | | |
| bm | tex-bm | Pending | | | |
| cancel | tex-cancel | Pending | | | |
| color (with mathcolor, drivers, pdftex.def) | tex-color | Pending | | | |
| esint | tex-esint | Pending | | | |
| fontdef | tex-fontdef | Pending | | | |
| fontenc | None | Pending | | | |
| fontspec | None | Pending | | | |
| graphics (with graphicx) | tex-graphics | Pending | | | |
| inputenc | tex-inputenc | Pending | | | |
| ltcmd | tex-ltcmd | Pending | | | |
| ltcounts | tex-ltcounts | Pending | | | |
| ltdefns | tex-ltdefns | Pending | | | |
| ltfssbas | tex-ltfssbas | Pending | | | |
| ltfssdcl | tex-ltfssdcl | Pending | | | |
| ltfssini | tex-ltfssini | Pending | | | |
| ltlength | tex-ltlength | Pending | | | |
| ltmath | tex-ltmath | Pending | | | |
| ltmiscen | tex-ltmiscen | Pending | | | |
| lttab | tex-lttab | Pending | | | |
| ltxref | tex-ltxref | Pending | | | |
| mathrsfs | tex-mathrsfs | Pending | | | |
| mathtools | tex-mathtools | Pending | | | |
| plain | tex-plain | Pending | | | |
| pxfonts | tex-pxfonts | Pending | | | |
| stmaryrd | tex-stmaryrd | Pending | | | |
| tex.web | tex-web | Pending | | | |
| txfonts | tex-txfonts | Pending | | | |
| unicode-math (with um-code) | tex-unicode-math | Pending | | | |
| wasysym | tex-wasysym | Pending | | | |
| xcolor | tex-xcolor | Pending | | | |

## Unicode, font and PDF standards

| Specification | Test files | Status | Missing | Added | Corrected |
| --- | --- | --- | --- | --- | --- |
| ISO 32000-2 §9.6.2 (standard fonts) | iso-32000-2-standard-fonts | Reviewed | 31 | 31 | 0 |
| OpenType | opentype-base, opentype-bitmap, opentype-cff, opentype-color, opentype-file, opentype-gpos, opentype-gsub, opentype-layout, opentype-math, opentype-metrics, opentype-shaping, opentype-svg, opentype-tags, opentype-variations | Reviewed | 350 | 350 | 4 |
| UAX #9 (bidirectional algorithm) | uax9, uax9-data | Reviewed | 33 | 33 | 2 |
| UAX #50 (Vertical_Orientation) | uax50 | Reviewed | 15 | 15 | 2 |
