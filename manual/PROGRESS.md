# Manual documentation progress

Each selector that [SelectorCompiler.ts](../ts/css/SelectorCompiler.ts) accepts, and each property, at-rule, and descriptor in [CssDefinitions.ts](../ts/css/generated/CssDefinitions.ts) and each CSSPager property in [PropertyTable.ts](../ts/css/PropertyTable.ts) has its own line. Descriptors are written as `@rule / name`. Headings group lines for reading only; a status belongs to one line and is never inherited.

An item is documented when a table row in a DITA topic of the manual ([CSSPager.ditamap](CSSPager.ditamap)) names it and defines it in another column or links to its specification. A name that only appears in an example or in passing is not documented.

- `[x]` This item is documented. Its grammar acceptance, computed-value path, downstream consumers, and PDF applicability have each been checked for this item alone, and the code does what the topic says.
- `[~]` This item is documented, but at least one of those checks has not been done for this item alone, or it found that the code does not do what the topic says.
- `[ ]` This item is not documented.

Features that do not apply to PDF output (those that need time, interaction, scrolling or speech) are not listed.

The inventory has 113 selectors, 648 properties, 37 at-rules, and 94 descriptors.

The inventory follows the code. When a selector, property, at-rule, or descriptor is added to or removed from the code, its line is added to or removed from this file.

> This file tracks documentation status only. Features may already be implemented in the code but not yet documented in the [User Guide](CSSPager.pdf).

## At-rules

- [x] @bottom-center
- [x] @bottom-left
- [x] @bottom-left-corner
- [x] @bottom-right
- [x] @bottom-right-corner
- [x] @charset
- [x] @color-profile
- [x] @container
- [x] @counter-style
- [x] @custom-media
- [x] @else
- [x] @font-face
- [x] @font-feature-values
- [x] @font-palette-values
- [x] @footnote
- [x] @function
- [x] @import
- [x] @layer
- [x] @left-bottom
- [x] @left-middle
- [x] @left-top
- [x] @media
- [x] @page
- [x] @position-try
- [x] @property
- [x] @right-bottom
- [x] @right-middle
- [x] @right-top
- [x] @scope
- [x] @supports
- [x] @supports-condition
- [x] @top-center
- [x] @top-left
- [x] @top-left-corner
- [x] @top-right
- [x] @top-right-corner
- [x] @when

## Descriptors

### @color-profile

- [x] @color-profile / components
- [x] @color-profile / rendering-intent
- [x] @color-profile / src

### @container

- [x] @container / aspect-ratio
- [x] @container / block-size
- [ ] @container / fallback
- [x] @container / height
- [x] @container / inline-size
- [x] @container / orientation
- [x] @container / width

### @counter-style

- [x] @counter-style / additive-symbols
- [x] @counter-style / fallback
- [x] @counter-style / negative
- [x] @counter-style / pad
- [x] @counter-style / prefix
- [x] @counter-style / range
- [x] @counter-style / suffix
- [x] @counter-style / symbols
- [x] @counter-style / system

### @font-face

- [x] @font-face / ascent-override
- [x] @font-face / descent-override
- [x] @font-face / font-family
- [x] @font-face / font-feature-settings
- [x] @font-face / font-language-override
- [x] @font-face / font-named-instance
- [x] @font-face / font-size
- [x] @font-face / font-style
- [x] @font-face / font-variation-settings
- [x] @font-face / font-weight
- [x] @font-face / font-width
- [x] @font-face / line-gap-override
- [x] @font-face / size-adjust
- [x] @font-face / src
- [x] @font-face / subscript-position-override
- [x] @font-face / subscript-size-override
- [x] @font-face / superscript-position-override
- [x] @font-face / superscript-size-override
- [x] @font-face / unicode-range

### @font-feature-values

- [x] @font-feature-values / @annotation
- [x] @font-feature-values / @character-variant
- [x] @font-feature-values / @historical-forms
- [x] @font-feature-values / @ornaments
- [x] @font-feature-values / @styleset
- [x] @font-feature-values / @stylistic
- [x] @font-feature-values / @swash

### @font-palette-values

- [x] @font-palette-values / base-palette
- [x] @font-palette-values / font-family
- [x] @font-palette-values / override-colors

### @function

- [x] @function / result

### @media

- [x] @media / any-hover
- [x] @media / any-pointer
- [x] @media / aspect-ratio
- [x] @media / color
- [x] @media / color-gamut
- [x] @media / color-index
- [x] @media / device-aspect-ratio
- [x] @media / device-height
- [x] @media / device-width
- [x] @media / display-mode
- [x] @media / dynamic-range
- [x] @media / environment-blending
- [x] @media / forced-colors
- [x] @media / grid
- [x] @media / height
- [x] @media / horizontal-viewport-segments
- [x] @media / hover
- [x] @media / inverted-colors
- [x] @media / monochrome
- [x] @media / nav-controls
- [x] @media / orientation
- [x] @media / overflow-block
- [x] @media / overflow-inline
- [x] @media / pointer
- [x] @media / prefers-color-scheme
- [x] @media / prefers-contrast
- [x] @media / prefers-reduced-data
- [x] @media / prefers-reduced-motion
- [x] @media / prefers-reduced-transparency
- [x] @media / resolution
- [x] @media / scan
- [x] @media / scripting
- [x] @media / shape
- [x] @media / update
- [x] @media / vertical-viewport-segments
- [x] @media / video-color-gamut
- [x] @media / video-dynamic-range
- [x] @media / width

### @page

- [x] @page / bleed
- [x] @page / marks
- [x] @page / page-orientation
- [x] @page / size

### @property

- [x] @property / inherits
- [x] @property / initial-value
- [x] @property / syntax

## Selectors

Each selector, combinator, pseudo-class, and pseudo-element that [SelectorCompiler.ts](../ts/css/SelectorCompiler.ts) accepts has its own line. They are documented in the [selector reference](references/selector-reference.dita). For a selector, the checks are its grammar acceptance in the compiler and its matching in [SelectorMatcher.ts](../ts/pdf/SelectorMatcher.ts).

### Basic selectors

- [x] E
- [x] *
- [x] #id
- [x] .name
- [x] [attr]
- [x] [attr=value]
- [x] [attr~=value]
- [x] [attr|=value]
- [x] [attr^=value]
- [x] [attr$=value]
- [x] [attr*=value]
- [x] ns|E
- [x] &

### Combinators

- [x] A B
- [x] A > B
- [x] A + B
- [x] A ~ B
- [x] A || B
- [x] A /attr/ B

### Pseudo-classes

- [x] :root
- [x] :empty
- [x] :scope
- [x] :first-child
- [x] :last-child
- [x] :only-child
- [x] :first-of-type
- [x] :last-of-type
- [x] :only-of-type
- [x] :nth-child()
- [x] :nth-last-child()
- [x] :nth-of-type()
- [x] :nth-last-of-type()
- [x] :nth-col()
- [x] :nth-last-col()
- [x] :is()
- [x] :matches()
- [x] :where()
- [x] :not()
- [x] :has()
- [x] :lang()
- [x] :dir()
- [x] :link
- [x] :any-link
- [x] :local-link
- [x] :read-only
- [x] :defined
- [x] :hover
- [x] :active
- [x] :focus
- [x] :focus-visible
- [x] :focus-within
- [x] :interest-source
- [x] :interest-target
- [x] :visited
- [x] :target
- [x] :playing
- [x] :paused
- [x] :seeking
- [x] :buffering
- [x] :stalled
- [x] :muted
- [x] :volume-locked
- [x] :current
- [x] :current()
- [x] :past
- [x] :future
- [x] :open
- [x] :popover-open
- [x] :modal
- [x] :fullscreen
- [x] :picture-in-picture
- [x] :enabled
- [x] :disabled
- [x] :read-write
- [x] :placeholder-shown
- [x] :autofill
- [x] :default
- [x] :checked
- [x] :unchecked
- [x] :indeterminate
- [x] :blank
- [x] :valid
- [x] :invalid
- [x] :in-range
- [x] :out-of-range
- [x] :required
- [x] :optional
- [x] :user-valid
- [x] :user-invalid
- [x] :state()
- [x] :heading
- [x] :heading()

### Pseudo-elements

- [x] ::before
- [x] ::after
- [x] ::marker
- [x] ::before::marker
- [x] ::after::marker
- [x] ::first-line
- [x] ::first-letter
- [x] ::first-letter::prefix
- [x] ::first-letter::suffix
- [x] ::footnote-call
- [x] ::footnote-marker
- [x] ::selection
- [x] ::search-text
- [x] ::target-text
- [x] ::spelling-error
- [x] ::grammar-error
- [x] ::highlight()
- [x] ::nth-fragment()
- [x] ::placeholder
- [x] ::file-selector-button
- [x] ::details-content
- [x] ::backdrop

## Properties

### CSS Align 3 (css-align-3)

- [x] align-content
- [x] align-items
- [x] align-self
- [x] justify-content
- [x] justify-items
- [x] justify-self
- [x] place-content
- [x] place-items
- [x] place-self

### CSS Anchor Positioning 1 (css-anchor-position-1)

- [x] anchor-name
- [x] anchor-scope
- [x] position-anchor
- [x] position-area
- [x] position-try
- [x] position-try-fallbacks
- [x] position-try-order
- [x] position-visibility

### CSS Backgrounds 4 (css-backgrounds-4)

- [x] background
- [x] background-attachment
- [x] background-clip
- [x] background-color
- [x] background-image
- [x] background-origin
- [x] background-position
- [x] background-position-block
- [x] background-position-inline
- [x] background-position-x
- [x] background-position-y
- [x] background-repeat
- [x] background-repeat-block
- [x] background-repeat-inline
- [x] background-repeat-x
- [x] background-repeat-y
- [x] background-size
- [x] background-tbd

### Compositing 1 (compositing-1)

- [x] background-blend-mode
- [x] isolation
- [x] mix-blend-mode

### CSS Borders and Box Decorations 4 (css-borders-4)

- [x] border
- [x] border-block
- [ ] border-block-clip
- [x] border-block-color
- [x] border-block-end
- [ ] border-block-end-clip
- [x] border-block-end-color
- [x] border-block-end-radius
- [x] border-block-end-style
- [x] border-block-end-width
- [x] border-block-start
- [ ] border-block-start-clip
- [x] border-block-start-color
- [x] border-block-start-radius
- [x] border-block-start-style
- [x] border-block-start-width
- [x] border-block-style
- [x] border-block-width
- [x] border-bottom
- [ ] border-bottom-clip
- [x] border-bottom-color
- [x] border-bottom-left-radius
- [x] border-bottom-radius
- [x] border-bottom-right-radius
- [x] border-bottom-style
- [x] border-bottom-width
- [ ] border-clip
- [x] border-color
- [x] border-end-end-radius
- [x] border-end-start-radius
- [x] border-image
- [x] border-image-outset
- [x] border-image-repeat
- [x] border-image-slice
- [x] border-image-source
- [x] border-image-width
- [x] border-inline
- [ ] border-inline-clip
- [x] border-inline-color
- [x] border-inline-end
- [ ] border-inline-end-clip
- [x] border-inline-end-color
- [x] border-inline-end-radius
- [x] border-inline-end-style
- [x] border-inline-end-width
- [x] border-inline-start
- [ ] border-inline-start-clip
- [x] border-inline-start-color
- [x] border-inline-start-radius
- [x] border-inline-start-style
- [x] border-inline-start-width
- [x] border-inline-style
- [x] border-inline-width
- [x] border-left
- [ ] border-left-clip
- [x] border-left-color
- [x] border-left-radius
- [x] border-left-style
- [x] border-left-width
- [ ] border-limit
- [x] border-radius
- [x] border-right
- [ ] border-right-clip
- [x] border-right-color
- [x] border-right-radius
- [x] border-right-style
- [x] border-right-width
- [x] border-shape
- [x] border-start-end-radius
- [x] border-start-start-radius
- [x] border-style
- [x] border-top
- [ ] border-top-clip
- [x] border-top-color
- [x] border-top-left-radius
- [x] border-top-radius
- [x] border-top-right-radius
- [x] border-top-style
- [x] border-top-width
- [x] border-width
- [x] box-shadow
- [x] box-shadow-blur
- [x] box-shadow-color
- [x] box-shadow-offset
- [x] box-shadow-position
- [x] box-shadow-spread
- [x] corner
- [x] corner-block-end
- [x] corner-block-end-shape
- [x] corner-block-start
- [x] corner-block-start-shape
- [x] corner-bottom
- [x] corner-bottom-left
- [x] corner-bottom-left-shape
- [x] corner-bottom-right
- [x] corner-bottom-right-shape
- [x] corner-bottom-shape
- [x] corner-end-end
- [x] corner-end-end-shape
- [x] corner-end-start
- [x] corner-end-start-shape
- [x] corner-inline-end
- [x] corner-inline-end-shape
- [x] corner-inline-start
- [x] corner-inline-start-shape
- [x] corner-left
- [x] corner-left-shape
- [x] corner-right
- [x] corner-right-shape
- [x] corner-shape
- [x] corner-start-end
- [x] corner-start-end-shape
- [x] corner-start-start
- [x] corner-start-start-shape
- [x] corner-top
- [x] corner-top-left
- [x] corner-top-left-shape
- [x] corner-top-right
- [x] corner-top-right-shape
- [x] corner-top-shape

### CSS Round Display 1 (css-round-display-1)

- [ ] border-boundary
- [x] shape-inside

### CSS Box Sizing 3 (css-sizing-3)

- [x] block-size
- [x] box-sizing
- [x] height
- [x] inline-size
- [x] max-block-size
- [x] max-height
- [x] max-inline-size
- [x] max-width
- [x] min-block-size
- [x] min-height
- [x] min-inline-size
- [x] min-width
- [x] width

### CSS Box Sizing 4 (css-sizing-4)

- [x] aspect-ratio
- [x] contain-intrinsic-block-size
- [x] contain-intrinsic-height
- [x] contain-intrinsic-inline-size
- [x] contain-intrinsic-size
- [x] contain-intrinsic-width
- [x] frame-sizing
- [x] max-size
- [x] min-intrinsic-sizing
- [x] min-size
- [x] size

### CSS Box Model 4 (css-box-4)

- [x] margin
- [x] margin-bottom
- [x] margin-left
- [x] margin-right
- [x] margin-top
- [x] margin-trim
- [x] padding
- [x] padding-bottom
- [x] padding-left
- [x] padding-right
- [x] padding-top

### CSS Logical Properties 1 (css-logical-1)

- [x] margin-block
- [x] margin-block-end
- [x] margin-block-start
- [x] margin-inline
- [x] margin-inline-end
- [x] margin-inline-start
- [x] padding-block
- [x] padding-block-end
- [x] padding-block-start
- [x] padding-inline
- [x] padding-inline-end
- [x] padding-inline-start

### CSS Fragmentation 4 (css-break-4)

- [x] box-decoration-break
- [x] break-after
- [x] break-before
- [x] break-inside
- [x] margin-break
- [x] orphans
- [x] widows

### CSS Positioned Layout 3 (css-position-3)

- [x] bottom
- [x] inset
- [x] inset-block
- [x] inset-block-end
- [x] inset-block-start
- [x] inset-inline
- [x] inset-inline-end
- [x] inset-inline-start
- [x] left
- [x] position
- [x] right
- [x] top

### CSS Positioned Layout 4 (css-position-4)

- [ ] overlay

### CSS 2 (CSS2)

- [x] page-break-after
- [x] page-break-before
- [x] page-break-inside
- [x] z-index

### CSS Display 4 (css-display-4)

- [x] display
- [x] order
- [x] reading-flow
- [x] reading-order
- [x] visibility

### CSS Fonts 4 (css-fonts-4)

- [x] font
- [x] font-family
- [x] font-feature-settings
- [x] font-kerning
- [x] font-language-override
- [x] font-optical-sizing
- [x] font-palette
- [x] font-size
- [x] font-style
- [x] font-synthesis
- [x] font-synthesis-position
- [x] font-synthesis-small-caps
- [x] font-synthesis-style
- [x] font-synthesis-weight
- [x] font-variant
- [x] font-variant-alternates
- [x] font-variant-caps
- [x] font-variant-east-asian
- [x] font-variant-emoji
- [x] font-variant-ligatures
- [x] font-variant-numeric
- [x] font-variant-position
- [x] font-variation-settings
- [x] font-weight
- [x] font-width

### CSS Fonts 5 (css-fonts-5)

- [x] font-size-adjust

### CSS Inline Layout 3 (css-inline-3)

- [x] alignment-baseline
- [x] baseline-shift
- [x] baseline-source
- [x] dominant-baseline
- [x] initial-letter
- [x] initial-letter-align
- [x] initial-letter-wrap
- [x] inline-sizing
- [x] line-fit-edge
- [x] line-height
- [x] text-box
- [x] text-box-edge
- [x] text-box-trim
- [x] vertical-align

### CSS Text 4 (css-text-4)

- [x] hanging-punctuation
- [x] hyphenate-character
- [x] hyphenate-limit-chars
- [x] hyphenate-limit-last
- [x] hyphenate-limit-lines
- [x] hyphenate-limit-zone
- [x] hyphens
- [x] letter-spacing
- [x] line-break
- [x] line-padding
- [x] overflow-wrap
- [x] tab-size
- [x] text-align
- [x] text-align-all
- [x] text-align-last
- [x] text-autospace
- [x] text-group-align
- [x] text-indent
- [x] text-justify
- [x] text-spacing
- [x] text-spacing-trim
- [x] text-transform
- [x] text-wrap
- [x] text-wrap-mode
- [x] text-wrap-style
- [x] white-space
- [x] white-space-collapse
- [x] white-space-trim
- [x] word-break
- [x] word-space-transform
- [x] word-spacing
- [x] wrap-after
- [x] wrap-before
- [x] wrap-inside

### CSS Text Decoration 4 (css-text-decor-4)

- [x] text-decoration
- [x] text-decoration-color
- [x] text-decoration-line
- [x] text-decoration-skip
- [x] text-decoration-skip-box
- [x] text-decoration-skip-ink
- [x] text-decoration-skip-inset
- [x] text-decoration-skip-self
- [x] text-decoration-skip-spaces
- [x] text-decoration-style
- [x] text-decoration-thickness
- [x] text-emphasis
- [x] text-emphasis-color
- [x] text-emphasis-position
- [x] text-emphasis-skip
- [x] text-emphasis-style
- [x] text-shadow
- [x] text-underline-offset
- [x] text-underline-position

### CSS UI 3 (css-ui-3)

- [ ] text-overflow

### CSS Writing Modes 4 (css-writing-modes-4)

- [x] direction
- [x] glyph-orientation-vertical
- [x] text-combine-upright
- [x] text-orientation
- [x] unicode-bidi
- [x] writing-mode

### CSS Ruby 1 (css-ruby-1)

- [x] ruby-align
- [x] ruby-merge
- [x] ruby-overhang
- [x] ruby-position

### CSS Rhythmic Sizing 1 (css-rhythm-1)

- [x] block-step
- [x] block-step-align
- [x] block-step-insert
- [x] block-step-round
- [x] block-step-size
- [x] line-height-step

### CSS Line Grid 1 (css-line-grid-1)

- [x] box-snap
- [x] line-grid
- [x] line-snap

### CSS Generated Content 3 (css-content-3)

- [x] bookmark-label
- [x] bookmark-level
- [x] bookmark-state
- [x] content
- [x] quotes
- [x] string-set

### CSS Lists 3 (css-lists-3)

- [x] counter-increment
- [x] counter-reset
- [x] counter-set
- [x] list-style
- [x] list-style-image
- [x] list-style-position
- [x] list-style-type
- [x] marker-side

### CSS Generated Content for Paged Media 3 (css-gcpm-3)

- [x] footnote-display
- [x] footnote-policy

### CSS Paged Media 3 (css-page-3)

- [x] page

### CSS Linked Parameters 1 (css-link-params-1)

- [x] link-parameters

### CSS Cascade 5 (css-cascade-5)

- [x] all

### CSS Containment 2 (css-contain-2)

- [x] contain
- [x] content-visibility

### CSS Conditional Rules 5 (css-conditional-5)

- [x] container
- [x] container-name
- [x] container-type

### CSS Color 4 (css-color-4)

- [x] color
- [x] opacity

### CSS Color Adjustment 1 (css-color-adjust-1)

- [ ] color-adjust
- [ ] color-scheme
- [ ] forced-color-adjust
- [ ] print-color-adjust

### CSS Color HDR 1 (css-color-hdr-1)

- [ ] dynamic-range-limit

### CSS Images 3 (css-images-3)

- [x] image-orientation
- [x] image-rendering
- [x] object-position

### CSS Images 4 (css-images-4)

- [x] image-resolution
- [x] object-fit

### CSS Masking 1 (css-masking-1)

- [ ] clip
- [x] clip-path
- [x] clip-rule
- [x] mask
- [x] mask-border
- [x] mask-border-mode
- [x] mask-border-outset
- [x] mask-border-repeat
- [x] mask-border-slice
- [x] mask-border-source
- [x] mask-border-width
- [x] mask-clip
- [x] mask-composite
- [x] mask-image
- [x] mask-mode
- [x] mask-origin
- [x] mask-position
- [x] mask-repeat
- [x] mask-size
- [x] mask-type

### Filter Effects 1 (filter-effects-1)

- [x] color-interpolation-filters
- [x] filter
- [x] flood-color
- [x] flood-opacity
- [x] lighting-color

### Filter Effects 2 (filter-effects-2)

- [x] backdrop-filter

### Fill and Stroke 3 (fill-stroke-3)

- [x] fill
- [x] fill-break
- [x] fill-color
- [x] fill-image
- [x] fill-opacity
- [x] fill-origin
- [x] fill-position
- [x] fill-repeat
- [x] fill-rule
- [x] fill-size
- [x] stroke
- [x] stroke-align
- [x] stroke-break
- [x] stroke-color
- [x] stroke-dash-corner
- [x] stroke-dash-justify
- [x] stroke-dasharray
- [x] stroke-dashoffset
- [x] stroke-image
- [x] stroke-linecap
- [x] stroke-linejoin
- [x] stroke-miterlimit
- [x] stroke-opacity
- [x] stroke-origin
- [x] stroke-position
- [x] stroke-repeat
- [x] stroke-size
- [x] stroke-width
- [x] text-decoration-fill
- [ ] text-decoration-fill-break
- [x] text-decoration-fill-color
- [ ] text-decoration-fill-image
- [x] text-decoration-fill-opacity
- [ ] text-decoration-fill-origin
- [ ] text-decoration-fill-position
- [ ] text-decoration-fill-repeat
- [ ] text-decoration-fill-rule
- [ ] text-decoration-fill-size
- [x] text-decoration-stroke
- [x] text-decoration-stroke-align
- [ ] text-decoration-stroke-break
- [x] text-decoration-stroke-color
- [x] text-decoration-stroke-dash-corner
- [x] text-decoration-stroke-dash-justify
- [x] text-decoration-stroke-dasharray
- [x] text-decoration-stroke-dashoffset
- [ ] text-decoration-stroke-image
- [x] text-decoration-stroke-linecap
- [x] text-decoration-stroke-linejoin
- [x] text-decoration-stroke-miterlimit
- [x] text-decoration-stroke-opacity
- [ ] text-decoration-stroke-origin
- [ ] text-decoration-stroke-position
- [ ] text-decoration-stroke-repeat
- [ ] text-decoration-stroke-size
- [x] text-decoration-stroke-width
- [x] text-emphasis-fill
- [ ] text-emphasis-fill-break
- [x] text-emphasis-fill-color
- [ ] text-emphasis-fill-image
- [x] text-emphasis-fill-opacity
- [ ] text-emphasis-fill-origin
- [ ] text-emphasis-fill-position
- [ ] text-emphasis-fill-repeat
- [ ] text-emphasis-fill-rule
- [ ] text-emphasis-fill-size
- [x] text-emphasis-stroke
- [x] text-emphasis-stroke-align
- [ ] text-emphasis-stroke-break
- [x] text-emphasis-stroke-color
- [x] text-emphasis-stroke-dash-corner
- [x] text-emphasis-stroke-dash-justify
- [x] text-emphasis-stroke-dasharray
- [x] text-emphasis-stroke-dashoffset
- [ ] text-emphasis-stroke-image
- [x] text-emphasis-stroke-linecap
- [x] text-emphasis-stroke-linejoin
- [x] text-emphasis-stroke-miterlimit
- [x] text-emphasis-stroke-opacity
- [ ] text-emphasis-stroke-origin
- [ ] text-emphasis-stroke-position
- [ ] text-emphasis-stroke-repeat
- [ ] text-emphasis-stroke-size
- [x] text-emphasis-stroke-width

### MathML Core (mathml-core)

- [x] math-depth
- [x] math-shift
- [x] math-style

### Motion Path 1 (motion-1)

- [ ] offset
- [ ] offset-anchor
- [ ] offset-distance
- [ ] offset-path
- [ ] offset-position
- [ ] offset-rotate

### CSS Tables 3 (css-tables-3)

- [x] border-collapse
- [x] border-spacing
- [x] caption-side
- [ ] empty-cells
- [x] table-layout

### CSS Multi-column 2 (css-multicol-2)

- [x] column-count
- [x] column-fill
- [x] column-span
- [x] column-width
- [x] columns

### CSS Gaps 1 (css-gaps-1)

- [x] column-gap
- [x] column-rule
- [x] column-rule-break
- [x] column-rule-color
- [x] column-rule-inset
- [x] column-rule-inset-cap
- [x] column-rule-inset-cap-end
- [x] column-rule-inset-cap-start
- [x] column-rule-inset-end
- [x] column-rule-inset-junction
- [x] column-rule-inset-junction-end
- [x] column-rule-inset-junction-start
- [x] column-rule-inset-start
- [x] column-rule-style
- [x] column-rule-visibility-items
- [x] column-rule-width
- [x] gap
- [x] row-gap
- [x] row-rule
- [x] row-rule-break
- [x] row-rule-color
- [x] row-rule-inset
- [x] row-rule-inset-cap
- [x] row-rule-inset-cap-end
- [x] row-rule-inset-cap-start
- [x] row-rule-inset-end
- [x] row-rule-inset-junction
- [x] row-rule-inset-junction-end
- [x] row-rule-inset-junction-start
- [x] row-rule-inset-start
- [x] row-rule-style
- [x] row-rule-visibility-items
- [x] row-rule-width
- [x] rule
- [x] rule-break
- [x] rule-color
- [x] rule-inset
- [x] rule-inset-cap
- [x] rule-inset-end
- [x] rule-inset-junction
- [x] rule-inset-start
- [x] rule-overlap
- [x] rule-style
- [x] rule-visibility-items
- [x] rule-width

### CSS Flexbox 1 (css-flexbox-1)

- [x] flex
- [x] flex-basis
- [x] flex-direction
- [x] flex-flow
- [x] flex-grow
- [x] flex-shrink
- [x] flex-wrap

### CSS Grid 2 (css-grid-2)

- [x] grid
- [x] grid-area
- [x] grid-auto-columns
- [x] grid-auto-flow
- [x] grid-auto-rows
- [x] grid-column
- [x] grid-column-end
- [x] grid-column-start
- [x] grid-row
- [x] grid-row-end
- [x] grid-row-start
- [x] grid-template
- [x] grid-template-areas
- [x] grid-template-columns
- [x] grid-template-rows

### CSS Grid 3 (css-grid-3)

- [x] flow-tolerance
- [x] item-cross
- [x] item-direction
- [x] item-flow
- [x] item-pack
- [x] item-track
- [x] item-wrap

### CSS Template Layout 3 (css-template-3)

- [ ] chains
- [ ] flow

### CSS Page Floats 3 (css-page-floats-3)

- [x] clear
- [x] float
- [x] float-defer
- [x] float-offset
- [x] float-reference

### CSS Exclusions (css3-exclusions)

- [x] wrap-flow
- [x] wrap-through

### CSS Shapes 1 (css-shapes-1)

- [x] shape-image-threshold
- [x] shape-margin
- [x] shape-outside

### CSS Regions 1 (css-regions-1)

- [x] flow-from
- [x] flow-into
- [x] region-fragment

### CSS Overflow 3 (css-overflow-3)

- [x] overflow
- [x] overflow-block
- [x] overflow-inline
- [x] overflow-x
- [x] overflow-y

### CSS Overflow 4 (css-overflow-4)

- [ ] -webkit-line-clamp
- [x] block-ellipsis
- [x] continue
- [x] line-clamp
- [x] max-lines
- [x] overflow-clip-margin
- [x] overflow-clip-margin-block
- [x] overflow-clip-margin-block-end
- [x] overflow-clip-margin-block-start
- [x] overflow-clip-margin-bottom
- [x] overflow-clip-margin-inline
- [x] overflow-clip-margin-inline-end
- [x] overflow-clip-margin-inline-start
- [x] overflow-clip-margin-left
- [x] overflow-clip-margin-right
- [x] overflow-clip-margin-top

### CSS Transforms 1 (css-transforms-1)

- [x] transform
- [x] transform-box
- [x] transform-origin

### CSS Transforms 2 (css-transforms-2)

- [x] backface-visibility
- [x] perspective
- [x] perspective-origin
- [x] rotate
- [x] scale
- [x] transform-style
- [x] translate

### CSS Viewport 1 (css-viewport-1)

- [x] zoom

### CSS Will Change 1 (css-will-change-1)

- [x] will-change

### CSS Basic User Interface 4 (css-ui-4)

- [x] outline
- [x] outline-color
- [x] outline-offset
- [x] outline-style
- [x] outline-width

### CSSPager extensions

- [x] -csspager-default-tex-font
- [x] -csspager-lang
- [x] -csspager-link
- [x] -csspager-toc-depth
- [x] -csspager-toc-divider
- [x] -csspager-toc-label
- [x] -csspager-toc-leader
- [x] -csspager-toc-title
- [x] -csspager-toc()
- [x] -csspager-link-counter()
- [x] -csspager-url()
- [x] @-csspager-toc-title
- [x] @-csspager-toc-entry
- [x] @-csspager-toc-divider
