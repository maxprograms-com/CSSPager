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

export class TexRender {
    render(runner, source, files = {}) {
        const rendered = runner.render({
            xml: "<r><f src=\"f.tex\"/></r>",
            files: { ...files, "f.tex": source + "\n" },
            css: (folder) => "@font-face { font-family: Math; src: url(\""
                + runner.constructor.fontUrl(folder, "NotoSansMath-Regular.ttf") + "\") }\n"
                + ":root { -csspager-default-tex-font: \"Math\" } f { content: attr(src url) }"
        });
        const page = rendered.page();
        const glyphs = page.glyphs().filter((glyph) => glyph.text.trim() !== "");
        const text = glyphs.map((glyph) => glyph.text).join("").normalize("NFKC").replace(/\s/g, "");
        return { page, glyphs, text, warnings: rendered.warnings };
    }

    formula(runner, body, packages = [], preamble = "", files = {}) {
        const uses = packages.map((name) => "\\usepackage" + name + "\n").join("");
        return this.render(runner, "\\documentclass{article}\n" + uses + preamble + "\\begin{document}\n" + body
            + "\n\\end{document}", files);
    }

    clean(result, message) {
        assert.deepEqual(result.warnings, [], message);
    }

    undefinedCommand(result, message) {
        assert.ok(result.warnings.some((warning) => warning.includes("Undefined control sequence")),
            message + " is undefined: " + JSON.stringify(result.warnings));
    }

    // A symbol is accepted when the glyph is one of the code points that have its meaning.
    symbol(result, accepted, message) {
        assert.ok([...accepted].includes(result.text), message + " gives " + JSON.stringify(result.text));
    }
}
