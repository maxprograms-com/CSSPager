# CSSPager Test Suite

The test suite evaluates CSSPager compliance against official W3C, Unicode, font, and PDF specifications. Tests are black-box and independent of internal source code: they invoke the compiled CLI (`dist/csspager.js`) with sample XML and CSS, then inspect the resulting PDF file's graphics records, layout boxes, text glyphs, fonts, and colors.

---

## Directory Structure

```text
tests/
├── run.mjs              # Main test runner (runs all tests or filtered by pattern)
├── assets/              # Test assets (images, external fonts, etc.)
├── specs/               # Test files named after specs (<spec-id>.test.mjs)
│   ├── css-align-3.test.mjs
│   ├── css-break-4.test.mjs
│   └── ...
├── support/             # Test harness, PDF interpreter, and assertion helpers
│   ├── SpecSuite.mjs    # Test case runner and SpecSuite definitions
│   ├── Rendered.mjs     # PDF inspection and page extraction
│   ├── ContentInterpreter.mjs # Interprets PDF content streams into records
│   ├── Expect.mjs       # Numerical, bounding box, and color assertions
│   └── ...
└── output/              # Generated test artifacts (XML, CSS, PDF per test case; git-ignored)
```

---

## Executing Tests

### Prerequisites

Before running tests, ensure the TypeScript code is compiled into `dist/`:

```bash
npm run build
```

### Running Tests

Tests are executed using `tests/run.mjs` with Node.js (requires Node >= 24.14.0):

```bash
# Run all tests
node tests/run.mjs

# Run a specific test file or prefix
node tests/run.mjs css-align-3

# Run multiple test files or prefixes
node tests/run.mjs css-color-4 css-color-5
```

---

## Writing Tests

### 1. Specification Completeness

- Tests must be written directly against the official specifications and standards.
- Every test file must be comprehensive: the specification must be read to its last line, and all requirements, algorithms, and edge cases applicable to PDF output must be included. A partial or incomplete selection of test cases is not acceptable.

### 2. Test File Convention

- Place test files in `tests/specs/`.
- Name files after the specification identifier (e.g. `tests/specs/css-inline-3.test.mjs`). If a spec is large, subdivide it by topic using hyphens (e.g. `css-borders-4-corner.test.mjs`).
- Use `.test.mjs` extension (ECMAScript module).
- Include the standard copyright header at the top of the file.

### 3. Basic Test Structure

Use `SpecSuite` from `tests/support/SpecSuite.mjs`:

```javascript
/*******************************************************************************
 * Copyright (c) 2026-2027 Maxprograms.
 *
 * This program and the accompanying materials
 * are made available under the terms of the Eclipse Public License 1.0
 * which accompanies this distribution, and is available at
 * https://www.eclipse.org/org/documents/epl-v10.html
 *
 * Contributors:
 *     Maxprograms - initial API and implementation
 *******************************************************************************/

import assert from "node:assert/strict";
import { Expect } from "../support/Expect.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const suite = new SpecSuite("spec-name");

// suite.test(sectionReference, description, (runner) => { ... })
suite.test("4.1", "Initial value of property is respected", (runner) => {
    const rendered = runner.render({
        xml: "<r><p>Hello World</p></r>",
        css: "p { color: #00ff00 }"
    });

    const page = rendered.page();
    // Inspect and assert on page content
});
```

### 4. Running and Rendering Cases

Each test receives a `runner` (`CaseRunner` instance):

- **`runner.render(options)`**: Executes CSSPager with the provided inputs. Throws an error if CSSPager returns a non-zero exit code. Returns a `Rendered` object.
- **`runner.run(options)`**: Executes CSSPager and returns `{ status, stderr, pdf, folder }` without throwing on failure (useful when testing expected errors or warnings).

#### Common `render` / `run` Options

- `xml`: The XML string to process. By default, `<r>` acts as the root block element in base styles.
- `css`: CSS styles as a string or a function `(folder) => string`.
- `base`: Boolean (default `true`). When `true`, prepends base styles with standard fonts (`Mono`, `Sans`) and default `@page { size: 400px 600px; margin: 0 }`.
- `files`: Optional dictionary of `{ "relative/path": "content" }` for extra files in the test case folder (e.g., imported CSS, images).
- `args`: Additional CLI arguments passed to CSSPager.

### 5. Inspecting Rendered Output

The `rendered.page(pageNumber = 1)` method returns a `Page` object containing parsed PDF graphics and text records:

- **`page.colorAt(x, y)`**: Returns the RGB color array `[r, g, b]` (values `0.0` - `1.0`) painted at pixel coordinates `(x, y)`.
- **`page.of(kind)`**: Returns painted records of a given type:
  - `"text"` or `"glyph"`: Text strings and individual glyphs with `x`, `y`, `size`, `font`, and `box`.
  - `"paint"`: Path fills, strokes, rectangles, and borders.
  - `"image"`: Painted raster or vector images.
- **`rendered.warnings`**: Array of warning lines printed by CSSPager to `stderr`.

### 6. Assertions (`Expect`)

Use `Expect` from `tests/support/Expect.mjs` for floating-point tolerant comparisons:

- `Expect.near(actual, expected, message, tolerance = 0.2)`: Verifies numeric dimensions.
- `Expect.box(actualBox, { x, y, width, height }, message, tolerance = 0.2)`: Checks bounding box attributes.
- `Expect.color(actualRgb, expectedHexOrRgb, message, tolerance = 0.012)`: Checks RGB color values against a hex string (e.g. `"#00ff00"`) or RGB array.

Standard `node:assert/strict` can also be used for exact matches and invariants.
