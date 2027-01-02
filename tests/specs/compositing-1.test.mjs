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
import { PdfStream } from "../support/PdfFile.mjs";
import { PngWriter } from "../support/PngWriter.mjs";
import { Color } from "../support/Rendered.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const PDF_NAMES = {
    normal: "Normal", multiply: "Multiply", screen: "Screen", overlay: "Overlay", darken: "Darken", lighten: "Lighten",
    "color-dodge": "ColorDodge", "color-burn": "ColorBurn", "hard-light": "HardLight", "soft-light": "SoftLight",
    difference: "Difference", exclusion: "Exclusion", hue: "Hue", saturation: "Saturation", color: "Color", luminosity: "Luminosity"
};

class Blending {
    render(runner, css, xml = "<r><g><a/><b/></g></r>") {
        return runner.render({
            xml, css: "g { display: block; position: relative; height: 200px } a, b { display: block; position: absolute; width: 100px; height: 100px }"
                + " a { left: 0; top: 0; background: #ff0000 } b { left: 50px; top: 50px; background: #00ff00 } " + css
        }).page();
    }

    mode(page) {
        return this.modeOf(page.fills("#00ff00")[0]);
    }

    modeOf(record) {
        // A producer may set the blend mode on the box itself or on a group that holds it.
        return record.blend !== "Normal" ? record.blend : record.groupBlend;
    }

    top(page, x, y) {
        return page.records.filter((record) => record.kind !== "glyph" && page.covers(record, x, y)).pop();
    }

    isolating(record, backdrop) {
        // A group made for the blending itself is isolated too, and does not keep the element from its backdrop.
        return record.groups.filter((group) => group.isolated && group.blend === "Normal" && !backdrop.groups.includes(group));
    }

    compose(runner, width, height, cells) {
        // PDF has no blur, so the content has to be composed before output. The blur leaves the center of each cell as it is.
        const rect = (cell, color, alpha, mode) => "<rect x=\"" + cell.x + "\" y=\"" + cell.y + "\" width=\"20\" height=\"20\" fill=\"" + color
            + "\" fill-opacity=\"" + alpha + "\" style=\"mix-blend-mode: " + mode + "\"/>";
        const content = cells.map((cell) => "<g style=\"isolation: isolate\">" + rect(cell, cell.under, cell.alphaUnder, "normal")
            + rect(cell, cell.over, cell.alphaOver, cell.mode) + "</g>").join("");
        const size = " width=\"" + width + "\" height=\"" + height + "\"";
        return runner.render({
            xml: "<r><a/></r>", css: "a { display: block; content: url(\"composed.svg\") }",
            files: {
                "composed.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\"" + size + "><filter id=\"f\" color-interpolation-filters=\"sRGB\""
                    + " filterUnits=\"userSpaceOnUse\" x=\"0\" y=\"0\"" + size + "><feGaussianBlur stdDeviation=\"1\"/></filter>"
                    + "<g filter=\"url(#f)\">" + content + "</g></svg>"
            }
        }).page();
    }

    alphaAt(page, x, y) {
        const record = this.top(page, x, y);
        const own = record.alpha * record.groupAlpha;
        const mask = record.kind === "image" ? record.stream.get("SMask") : undefined;
        if (!(mask instanceof PdfStream)) {
            return own;
        }
        return own * page.colorOf({ ...record, stream: mask, pixelWidth: mask.get("Width"), pixelHeight: mask.get("Height") }, x, y)[0];
    }
}

class Formulas {
    multiply(cb, cs) {
        return cb * cs;
    }

    screen(cb, cs) {
        return cb + cs - cb * cs;
    }

    hardLight(cb, cs) {
        return cs <= 0.5 ? this.multiply(cb, 2 * cs) : this.screen(cb, 2 * cs - 1);
    }

    softLight(cb, cs) {
        if (cs <= 0.5) {
            return cb - (1 - 2 * cs) * cb * (1 - cb);
        }
        const d = cb <= 0.25 ? ((16 * cb - 12) * cb + 4) * cb : Math.sqrt(cb);
        return cb + (2 * cs - 1) * (d - cb);
    }

    separable(mode, cb, cs) {
        switch (mode) {
            case "normal": return cs;
            case "multiply": return this.multiply(cb, cs);
            case "screen": return this.screen(cb, cs);
            case "overlay": return this.hardLight(cs, cb);
            case "darken": return Math.min(cb, cs);
            case "lighten": return Math.max(cb, cs);
            case "color-dodge": return cb === 0 ? 0 : cs === 1 ? 1 : Math.min(1, cb / (1 - cs));
            case "color-burn": return cb === 1 ? 1 : cs === 0 ? 0 : 1 - Math.min(1, (1 - cb) / cs);
            case "hard-light": return this.hardLight(cb, cs);
            case "soft-light": return this.softLight(cb, cs);
            case "difference": return Math.abs(cb - cs);
            default: return cb + cs - 2 * cb * cs;
        }
    }

    lum(color) {
        return 0.3 * color[0] + 0.59 * color[1] + 0.11 * color[2];
    }

    clipColor(color) {
        const l = this.lum(color);
        const n = Math.min(...color);
        const x = Math.max(...color);
        let result = color;
        if (n < 0) {
            result = result.map((value) => l + ((value - l) * l) / (l - n));
        }
        if (x > 1) {
            result = result.map((value) => l + ((value - l) * (1 - l)) / (x - l));
        }
        return result;
    }

    setLum(color, l) {
        const d = l - this.lum(color);
        return this.clipColor(color.map((value) => value + d));
    }

    sat(color) {
        return Math.max(...color) - Math.min(...color);
    }

    setSat(color, s) {
        const order = [0, 1, 2].sort((first, second) => color[first] - color[second]);
        const [min, mid, max] = order;
        const result = [0, 0, 0];
        if (color[max] > color[min]) {
            result[mid] = ((color[mid] - color[min]) * s) / (color[max] - color[min]);
            result[max] = s;
        }
        return result;
    }

    blend(mode, cb, cs) {
        switch (mode) {
            case "hue": return this.setLum(this.setSat(cs, this.sat(cb)), this.lum(cb));
            case "saturation": return this.setLum(this.setSat(cb, this.sat(cs)), this.lum(cb));
            case "color": return this.setLum(cs, this.lum(cb));
            case "luminosity": return this.setLum(cb, this.lum(cs));
            default: return cb.map((value, i) => this.separable(mode, value, cs[i]));
        }
    }

    composite(cell) {
        const [cb, cs] = [Color.rgb(cell.under), Color.rgb(cell.over)];
        const [under, over] = [cell.alphaUnder, cell.alphaOver];
        const mixed = this.blend(cell.mode, cb, cs);
        const alpha = over + under * (1 - over);
        const color = cs.map((value, i) => (over * ((1 - under) * value + under * mixed[i]) + (1 - over) * under * cb[i]) / alpha);
        return [color, alpha];
    }
}

const suite = new SpecSuite("compositing-1");
const fixture = new Blending();
const formulas = new Formulas();

suite.test("mix-blend-mode", "each value is the PDF blend mode of the same name", (runner) => {
    for (const [value, name] of Object.entries(PDF_NAMES)) {
        assert.equal(fixture.mode(fixture.render(runner, "b { mix-blend-mode: " + value + " }")), name, value);
    }
});

suite.test("mix-blend-mode", "normal by default, not inherited, invalid values ignored", (runner) => {
    assert.equal(fixture.mode(fixture.render(runner, "")), "Normal");
    assert.equal(fixture.mode(fixture.render(runner, "b { mix-blend-mode: multiply; mix-blend-mode: add }")), "Multiply");
    assert.equal(fixture.mode(fixture.render(runner, "b { mix-blend-mode: multiply; mix-blend-mode: multiply screen }")), "Multiply");
    const nested = fixture.render(runner, "g { mix-blend-mode: inherit } r { mix-blend-mode: normal }");
    assert.equal(fixture.mode(nested), "Normal");
});

suite.test("mix-blend-mode", "inherit takes the value of the parent", (runner) => {
    const page = fixture.render(runner, "g { mix-blend-mode: multiply } b { mix-blend-mode: inherit }");
    const count = (record) => record.groups.filter((group) => group.blend !== "Normal").length + (record.blend !== "Normal" ? 1 : 0);
    assert.equal(count(page.fills("#ff0000")[0]), 1, "a child without the value");
    assert.equal(count(page.fills("#00ff00")[0]), 2, "a child that inherits it");
});

suite.test("mix-blend-mode", "blends with all the content of its stacking context, not only with that of its parent", (runner) => {
    const page = runner.render({
        xml: "<r><a/><g><w><b/></w></g></r>",
        css: "g, w { display: block; position: relative } a, b { display: block; width: 100px; height: 100px }"
            + " a { background: #ff0000 } b { background: #00ff00; margin-top: -50px; mix-blend-mode: multiply }"
    }).page();
    const record = page.fills("#00ff00")[0];
    assert.equal(fixture.modeOf(record), "Multiply");
    assert.deepEqual(fixture.isolating(record, page.fills("#ff0000")[0]), []);
});

suite.test("mix-blend-mode", "a filter is applied before masking and blending", (runner) => {
    const filtered = fixture.render(runner, "b { mix-blend-mode: multiply; filter: invert(1) }");
    Expect.color(filtered.colorAt(125, 125), "#ff00ff", "the filtered color is what blends");
    assert.equal(fixture.modeOf(fixture.top(filtered, 125, 125)), "Multiply", "filtered");
    const masked = fixture.render(runner, "b { mix-blend-mode: multiply; mask-image: linear-gradient(black, black) }");
    assert.equal(fixture.mode(masked), "Multiply", "masked");
});

suite.test("mix-blend-mode", "applies to SVG container elements, graphics elements and referencing elements", (runner) => {
    const mode = (content, kind) => {
        const page = runner.render({
            xml: "<r><a/></r>", css: "a { display: block; content: url(\"elements.svg\") }",
            files: {
                "elements.svg": SVG("<defs><rect id=\"q\" width=\"50\" height=\"50\"/><symbol id=\"s\"><rect width=\"50\" height=\"50\""
                    + " fill=\"#00ff00\"/></symbol></defs><rect width=\"100\" height=\"100\" fill=\"#ff0000\"/>" + content)
            }
        }).page();
        const record = page[kind]("#00ff00")[0];
        assert.ok(record !== undefined, "painted: " + content);
        return fixture.modeOf(record);
    };
    const style = " style=\"mix-blend-mode: multiply\"";
    const box = "<rect width=\"50\" height=\"50\" fill=\"#00ff00\"/>";
    // SVG 2, 16.1.7.2: an SVG used as an image cannot refer to other files, only to data URLs.
    const tile = "data:image/svg+xml;base64," + Buffer.from(SVG("<rect width=\"100\" height=\"100\" fill=\"#00ff00\"/>")).toString("base64");
    const filled = [
        "<rect width=\"50\" height=\"50\" fill=\"#00ff00\"" + style + "/>",
        "<circle cx=\"30\" cy=\"30\" r=\"20\" fill=\"#00ff00\"" + style + "/>",
        "<ellipse cx=\"30\" cy=\"30\" rx=\"20\" ry=\"10\" fill=\"#00ff00\"" + style + "/>",
        "<path d=\"M0 0H50V50Z\" fill=\"#00ff00\"" + style + "/>",
        "<polygon points=\"0,0 50,0 50,50\" fill=\"#00ff00\"" + style + "/>",
        "<g" + style + ">" + box + "</g>",
        "<a href=\"#q\"" + style + ">" + box + "</a>",
        "<svg width=\"60\" height=\"60\"" + style + ">" + box + "</svg>",
        "<use href=\"#q\" fill=\"#00ff00\"" + style + "/>",
        "<use href=\"#s\"" + style + "/>",
        "<image href=\"" + tile + "\" width=\"50\" height=\"50\"" + style + "/>"
    ];
    for (const content of filled) {
        assert.equal(mode(content, "fills"), "Multiply", content);
    }
    for (const content of ["<line x1=\"0\" y1=\"20\" x2=\"50\" y2=\"20\"", "<polyline points=\"0,0 50,0 50,50\" fill=\"none\""]) {
        assert.equal(mode(content + " stroke=\"#00ff00\" stroke-width=\"8\"" + style + "/>", "strokes"), "Multiply", content);
    }
    assert.equal(mode("<text x=\"10\" y=\"50\" font-size=\"30\" fill=\"#00ff00\"" + style + ">X</text>", "glyphs"), "Multiply", "text");
});

suite.test("mix-blend-mode", "blends by the formula of each mode when the blended content is composed before output", (runner) => {
    const modes = Object.keys(PDF_NAMES);
    // The pairs reach every branch of the formulas: a component of 0 or 1 on either side, values below 0.25 and 0.5, a gray, black and white.
    const pairs = [["#cc6633", "#3399cc"], ["#336699", "#80b340"], ["#cc9966", "#408099"], ["#00ff80", "#ff0080"], ["#0099ff", "#00ffff"],
        ["#999999", "#00ffcc"], ["#cc6633", "#000000"], ["#cc6633", "#ffffff"]];
    for (const [source, backdrop] of [[1, 1], [1, 0.5], [0.5, 1], [0.5, 0.5]]) {
        const cells = pairs.flatMap(([cb, cs], row) => modes.map((mode, column) => ({
            x: column * 20, y: row * 20, under: cb, alphaUnder: backdrop, over: cs, alphaOver: source, mode
        })));
        const page = fixture.compose(runner, 320, 160, cells);
        for (const cell of cells) {
            const [color, alpha] = formulas.composite(cell);
            const message = cell.mode + " of " + cell.over + " " + source + " over " + cell.under + " " + backdrop;
            Expect.color(page.colorAt(cell.x + 10, cell.y + 10), color, message, 0.016);
            Expect.near(fixture.alphaAt(page, cell.x + 10, cell.y + 10), alpha, "alpha of " + message, 0.016);
        }
    }
});

suite.test("mix-blend-mode", "a red shape shifts more toward red as the opacity of its backdrop gets smaller", (runner) => {
    const levels = [1, 0.75, 0.5, 0.25, 0];
    const page = fixture.compose(runner, 100, 20, levels.map((alpha, i) => ({
        x: i * 20, y: 0, under: "#00ff00", alphaUnder: alpha, over: "#ff0000", alphaOver: 1, mode: "multiply"
    })));
    levels.forEach((alpha, i) => Expect.color(page.colorAt(i * 20 + 10, 10), [1 - alpha, 0, 0], "backdrop of " + alpha, 0.016));
});

suite.test("compositing", "the examples of simple alpha compositing give the color and the alpha of the specification", (runner) => {
    const examples = [
        [["#000000", 0, "#ff0000", 1], [1, 0, 0], 1],
        [["#ff0000", 1, "#0000ff", 1], [0, 0, 1], 1],
        [["#ff0000", 1, "#0000ff", 0.5], [0.5, 0, 0.5], 1],
        [["#ff0000", 0.5, "#0000ff", 0.5], [1 / 3, 0, 2 / 3], 0.75]
    ];
    const page = fixture.compose(runner, 80, 20, examples.map(([[under, alphaUnder, over, alphaOver]], i) => ({
        x: i * 20, y: 0, under, alphaUnder, over, alphaOver, mode: "normal"
    })));
    examples.forEach(([, color, alpha], i) => {
        Expect.color(page.colorAt(i * 20 + 10, 10), color, "color of example " + (i + 1), 0.016);
        Expect.near(fixture.alphaAt(page, i * 20 + 10, 10), alpha, "alpha of example " + (i + 1), 0.016);
    });
});

suite.test("mix-blend-mode", "a partially transparent image blends with the color of the root element", (runner) => {
    for (const mode of ["normal", "multiply"]) {
        const page = runner.render({
            xml: "<r><a/></r>", css: "r { background-color: lime } a { display: block; content: url(\"ducky.png\"); mix-blend-mode: " + mode + " }",
            files: { "ducky.png": new PngWriter().solid(20, 20, [255, 0, 0, 128], { alpha: true }) }
        }).page();
        const image = page.images()[0];
        assert.equal(fixture.modeOf(image), PDF_NAMES[mode], mode);
        assert.ok(page.fills("#00ff00")[0].order < image.order, "the color is behind the image");
        Expect.color(page.colorAt(10, 10), "#ff0000", "source color");
        Expect.near(fixture.alphaAt(page, 10, 10), 0.5, "alpha of the image", 0.016);
    }
});

suite.test("mix-blend-mode", "text blends with the background image of its parent", (runner) => {
    const page = runner.render({
        xml: "<r><d><p>overlay</p></d></r>",
        css: "d, p { display: block } d { background-image: url(\"texture.png\") } p { mix-blend-mode: overlay }",
        files: { "texture.png": new PngWriter().quadrants(20, [[255, 0, 0], [0, 255, 0], [0, 0, 255], [128, 128, 128]]) }
    }).page();
    const glyph = page.find("overlay").glyphs[0];
    const texture = page.records.find((record) => record.kind !== "glyph");
    assert.equal(fixture.modeOf(glyph), "Overlay");
    assert.ok(texture.order < glyph.order, "the texture is behind the text");
    assert.deepEqual(fixture.isolating(glyph, texture), [], "nothing keeps the text from its backdrop");
});

suite.test("compositing", "a source composites over its backdrop with its own alpha", (runner) => {
    const paints = (backdrop, source) => {
        const page = fixture.render(runner, "a { background: " + backdrop + " } b { background: " + source + " }");
        const [under, over] = [page.fills("#ff0000")[0], page.fills("#0000ff")[0]];
        assert.ok(under.order < over.order, "the backdrop is painted first");
        assert.equal(fixture.modeOf(over), "Normal", "source over");
        return [under.alpha * under.groupAlpha, over.alpha * over.groupAlpha];
    };
    for (const [backdrop, source, expected] of [["#ff0000", "#0000ff", [1, 1]], ["#ff0000", "rgb(0 0 255 / 0.5)", [1, 0.5]],
        ["rgb(255 0 0 / 0.5)", "rgb(0 0 255 / 0.5)", [0.5, 0.5]]]) {
        const alphas = paints(backdrop, source);
        Expect.near(alphas[0], expected[0], "backdrop of " + source, 0.005);
        Expect.near(alphas[1], expected[1], source, 0.005);
    }
});

suite.test("compositing", "a group is composed first and then composited once, and a plain wrapper changes nothing", (runner) => {
    const page = fixture.render(runner, "g { opacity: 0.5 }");
    const [first, second] = [page.fills("#ff0000")[0], page.fills("#00ff00")[0]];
    assert.ok(first.groups.some((group) => group.alpha === 0.5 && second.groups.includes(group)), "one group");
    Expect.near(first.alpha, 1, "first child", 0.005);
    Expect.near(second.alpha, 1, "second child", 0.005);
    const paints = (xml) => fixture.render(runner, "w { display: block } b { mix-blend-mode: multiply }", xml).records
        .map((record) => [record.kind, fixture.modeOf(record), record.visible.x0, record.visible.y0, record.visible.x1, record.visible.y1]);
    assert.deepEqual(paints("<r><g><w><a/><b/></w></g></r>"), paints("<r><g><a/><b/></g></r>"));
});

suite.test("isolation", "the root element, its background and its content make one group, to which its opacity applies", (runner) => {
    const page = runner.render({
        xml: "<r><a/></r>", css: "r { background: #ff0000; opacity: 0.5 } a { display: block; width: 100px; height: 100px; background: #00ff00 }"
    }).page();
    const [root, child] = [page.fills("#ff0000")[0], page.fills("#00ff00")[0]];
    assert.ok(root.groups.some((group) => group.isolated && group.alpha === 0.5 && child.groups.includes(group)));
});

suite.test("isolation", "filter, clip-path and mask of the root element apply to its background and its content", (runner) => {
    const render = (css) => runner.render({
        xml: "<r><a/></r>", css: "r { background: #ff0000; height: 500px; " + css + " } a { display: block; width: 100px; height: 100px; background: #00ff00 }"
    }).page();
    const filtered = render("filter: invert(1)");
    Expect.color(filtered.colorAt(300, 300), "#00ffff", "filtered background");
    Expect.color(filtered.colorAt(50, 50), "#ff00ff", "filtered content");
    const clipped = render("clip-path: inset(0 350px 0 0)");
    Expect.color(clipped.colorAt(25, 300), "#ff0000", "background inside the clip");
    Expect.color(clipped.colorAt(25, 50), "#00ff00", "content inside the clip");
    Expect.color(clipped.colorAt(75, 300), "#ffffff", "background outside the clip");
    Expect.color(clipped.colorAt(75, 50), "#ffffff", "content outside the clip");
    const masked = render("mask-image: linear-gradient(black, transparent)");
    const paints = [...masked.fills("#ff0000"), ...masked.fills("#00ff00")];
    if (paints.length > 0) {
        assert.ok(masked.has("#ff0000") && masked.has("#00ff00"), "background and content");
        assert.ok(paints.every((record) => record.softMask !== null || record.groups.some((group) => group.softMask !== null)), "masked");
    } else {
        assert.ok(fixture.alphaAt(masked, 300, 50) > fixture.alphaAt(masked, 300, 450), "composed with the mask");
    }
});

suite.test("isolation", "a filtered element is an isolated group", (runner) => {
    const page = fixture.render(runner, "r { background: #0000ff } g { filter: blur(1px) } b { mix-blend-mode: multiply }");
    const vector = page.fills("#00ff00")[0];
    if (vector !== undefined) {
        assert.ok(fixture.isolating(vector, page.fills("#0000ff")[0]).length > 0, "isolated group");
    } else {
        Expect.color(page.colorAt(125, 125), "#00ff00", "composed without the backdrop");
    }
});

suite.test("isolation", "an isolated element does not let its content blend with what is behind it", (runner) => {
    const isolating = (value) => {
        const page = fixture.render(runner, "r { background: #0000ff } g { isolation: " + value + " } b { mix-blend-mode: multiply }");
        return fixture.isolating(page.fills("#00ff00")[0], page.fills("#0000ff")[0]).length;
    };
    assert.equal(isolating("auto"), 0, "auto");
    assert.equal(isolating("isolate"), 1, "isolate");
    const inherited = fixture.render(runner, "r { background: #0000ff; isolation: isolate } g { isolation: inherit }"
        + " b { mix-blend-mode: multiply }");
    assert.equal(fixture.isolating(inherited.fills("#00ff00")[0], inherited.fills("#0000ff")[0]).length, 1, "inherit");
});

suite.test("isolation", "opacity on a parent keeps a difference blend away from the color of the page", (runner) => {
    const page = runner.render({
        xml: "<r><g><b/></g></r>",
        css: "r { background: #00ff00 } g { display: block; width: 200px; background: #ff0000; opacity: 0.95 }"
            + " b { display: block; width: 100px; height: 100px; background: #ffffff; mix-blend-mode: difference }"
    }).page();
    const image = page.fills("#ffffff")[0];
    assert.equal(fixture.modeOf(image), "Difference");
    assert.ok(fixture.isolating(image, page.fills("#00ff00")[0]).length > 0, "away from the root background");
    assert.deepEqual(fixture.isolating(image, page.fills("#ff0000")[0]), [], "with the parent background");
});

suite.test("isolation", "a background image is an isolated group", (runner) => {
    const page = runner.render({
        xml: "<r><a/></r>",
        css: "r { background: #ff0000 } a { display: block; width: 100px; height: 100px; background: url(\"blend.svg\") no-repeat }",
        files: { "blend.svg": SVG("<rect width=\"100\" height=\"100\" fill=\"#00ff00\" style=\"mix-blend-mode: multiply\"/>") }
    }).page();
    assert.ok(fixture.isolating(page.fills("#00ff00")[0], page.fills("#ff0000")[0]).length > 0, "away from the root background");
});

suite.test("isolation", "a filtered SVG group is isolated", (runner) => {
    const page = runner.render({
        xml: "<r><a/></r>", css: "a { display: block; content: url(\"filtered.svg\") }",
        files: {
            "filtered.svg": SVG("<filter id=\"f\" color-interpolation-filters=\"sRGB\"><feOffset/></filter><rect width=\"100\""
                + " height=\"100\" fill=\"#ff0000\"/><g filter=\"url(#f)\"><rect width=\"50\" height=\"50\" fill=\"#00ff00\""
                + " style=\"mix-blend-mode: multiply\"/></g>")
        }
    }).page();
    const vector = page.fills("#00ff00")[0];
    if (vector !== undefined) {
        assert.ok(fixture.isolating(vector, page.fills("#ff0000")[0]).length > 0, "isolated group");
    } else {
        Expect.color(page.colorAt(25, 25), "#00ff00", "composed without the backdrop");
    }
});

suite.test("mix-blend-mode", "the blended element is one group, whose content blends as a whole", (runner) => {
    const page = fixture.render(runner, "g { mix-blend-mode: multiply }");
    const record = page.fills("#00ff00")[0];
    assert.equal(record.groupBlend, "Multiply");
    assert.equal(record.blend, "Normal", "the child does not blend with its sibling");
});

suite.test("isolation", "isolate makes an isolated group and auto does not", (runner) => {
    // The blended child may be an isolated group itself, so the groups are compared with those of auto.
    const isolated = (value) => fixture.render(runner, "g { isolation: " + value + " } b { mix-blend-mode: multiply }")
        .fills("#00ff00")[0].groups.filter((group) => group.isolated).length;
    const plain = isolated("auto");
    assert.equal(isolated("isolate"), plain + 1, "isolate");
    assert.equal(isolated("isolate; isolation: both"), plain + 1, "invalid value");
});

suite.test("isolation", "is not inherited", (runner) => {
    const page = fixture.render(runner, "r { isolation: isolate }", "<r><g><a/></g></r>");
    const record = page.fills("#ff0000")[0];
    assert.ok(record.groups.length <= 1, "only the root is a group");
});

suite.test(["isolation", "mix-blend-mode"], "turns the element into a stacking context", (runner) => {
    const color = (value) => fixture.render(runner, "g { background: #0000ff; " + value + " } a { z-index: -1 } b { display: none }")
        .colorAt(25, 25).map((part) => Math.round(part)).join();
    assert.equal(color("isolation: auto"), "0,0,1", "a negative level goes behind a box that is no context");
    assert.equal(color("isolation: isolate"), "1,0,0", "isolate");
    assert.equal(color("mix-blend-mode: multiply"), "1,0,0", "blending");
});

suite.test("isolation", "every stacking context is an isolated group", (runner) => {
    const record = fixture.render(runner, "g { opacity: 0.5 } b { mix-blend-mode: multiply }").fills("#00ff00")[0];
    assert.ok(record.groups.some((group) => group.isolated && group.alpha === 0.5), "the group of the opacity");
});

const SVG = (content) => "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"100\" height=\"100\">" + content + "</svg>";

suite.test("mix-blend-mode", "blends an image and text with the content behind them", (runner) => {
    const image = runner.render({
        xml: "<r><g><a/><b/></g></r>",
        css: "g, a, b { display: block } a { width: 100px; height: 100px; background: #ff0000 } b { content: url(\"green.svg\");"
            + " margin-top: -50px; mix-blend-mode: multiply }",
        files: { "green.svg": SVG("<rect width=\"100\" height=\"100\" fill=\"#00ff00\"/>") }
    }).page();
    assert.equal(fixture.mode(image), "Multiply", "image");
    const text = runner.render({ xml: "<r><a>x</a></r>", css: "a { display: block; mix-blend-mode: overlay }" }).page();
    const glyph = text.find("x").glyphs[0];
    assert.equal(glyph.blend !== "Normal" ? glyph.blend : glyph.groupBlend, "Overlay", "text");
});

suite.test("isolation", "keeps the content of an image in a group of its own", (runner) => {
    // Section 3.4.2: the content of an image is always rendered into an isolated group, so it cannot blend with what is behind the image.
    const page = runner.render({
        xml: "<r><a/></r>", css: "r { background: #ff0000 } a { display: block; content: url(\"blend.svg\") }",
        files: { "blend.svg": SVG("<rect width=\"100\" height=\"100\" fill=\"#00ff00\" style=\"mix-blend-mode: multiply\"/>") }
    }).page();
    assert.ok(fixture.isolating(page.fills("#00ff00")[0], page.fills("#ff0000")[0]).length > 0, "away from the root background");
});

suite.test(["mix-blend-mode", "isolation"], "apply to the elements of an SVG image, whose groups are not isolated otherwise", (runner) => {
    const render = (style) => runner.render({
        xml: "<r><a/></r>", css: "a { display: block; content: url(\"groups.svg\") }",
        files: {
            "groups.svg": SVG("<rect width=\"100\" height=\"100\" fill=\"#ff0000\"/><g style=\"" + style + "\"><rect width=\"50\" height=\"50\""
                + " fill=\"#00ff00\" style=\"mix-blend-mode: multiply\"/></g>")
        }
    }).page().fills("#00ff00")[0];
    const plain = render("");
    assert.equal(fixture.modeOf(plain), "Multiply", "blends");
    assert.equal(render("isolation: isolate").groups.filter((group) => group.isolated).length,
        plain.groups.filter((group) => group.isolated).length + 1, "one more isolated group");
});

suite.test("isolation", "applies to the container and referencing elements of an SVG image", (runner) => {
    const isolated = (content) => runner.render({
        xml: "<r><a/></r>", css: "a { display: block; content: url(\"elements.svg\") }",
        files: { "elements.svg": SVG("<rect width=\"100\" height=\"100\" fill=\"#ff0000\"/>" + content) }
    }).page().fills("#00ff00")[0].groups.filter((group) => group.isolated).length;
    const box = "<rect width=\"50\" height=\"50\" fill=\"#00ff00\" style=\"mix-blend-mode: multiply\"/>";
    const elements = [
        (style) => "<svg width=\"60\" height=\"60\"" + style + ">" + box + "</svg>",
        (style) => "<a href=\"#q\"" + style + ">" + box + "</a>",
        (style) => "<switch" + style + ">" + box + "</switch>",
        (style) => "<defs><g id=\"q\">" + box + "</g></defs><use href=\"#q\"" + style + "/>",
        (style) => "<defs><symbol id=\"q\">" + box + "</symbol></defs><use href=\"#q\"" + style + "/>"
    ];
    for (const element of elements) {
        assert.ok(isolated(element(" style=\"isolation: isolate\"")) > isolated(element("")), element(""));
    }
});

suite.test("isolation", "opacity, blending, masking and 3D transforms isolate an SVG group, 2D transforms and clipping do not", (runner) => {
    const isolated = (content) => runner.render({
        xml: "<r><a/></r>", css: "a { display: block; content: url(\"groups.svg\") }",
        files: {
            "groups.svg": SVG("<mask id=\"m\"><rect width=\"100\" height=\"100\" fill=\"#fff\"/></mask><clipPath id=\"c\"><rect"
                + " width=\"100\" height=\"100\"/></clipPath><rect width=\"100\" height=\"100\" fill=\"#ff0000\"/>" + content)
        }
    }).page().fills("#00ff00")[0].groups.filter((group) => group.isolated).length;
    const box = "<rect width=\"50\" height=\"50\" fill=\"#00ff00\" style=\"mix-blend-mode: multiply\"/>";
    const group = (attributes) => isolated("<g " + attributes + ">" + box + "</g>");
    const plain = group("");
    assert.equal(plain, isolated(box), "a group alone is not isolated");
    for (const attributes of ["opacity=\"0.5\"", "style=\"mix-blend-mode: screen\"", "mask=\"url(#m)\"",
        "style=\"transform: rotateY(10deg)\""]) {
        assert.ok(group(attributes) > plain, attributes);
    }
    for (const attributes of ["transform=\"translate(1 1)\"", "transform=\"rotate(5)\"", "clip-path=\"url(#c)\""]) {
        assert.equal(group(attributes), plain, attributes);
    }
});

suite.test("isolation", "everything that creates a stacking context makes an isolated group, and a plain element makes none", (runner) => {
    const isolated = (css) => fixture.render(runner, "g { " + css + " } b { mix-blend-mode: multiply }")
        .fills("#00ff00")[0].groups.filter((group) => group.isolated).length;
    const plain = isolated("position: static");
    assert.equal(isolated("padding: 0; background: #ffffff"), plain, "an element alone is no group");
    for (const css of ["transform: translate(0px)", "z-index: 0", "clip-path: inset(0)",
        "mask-image: linear-gradient(black, black)", "will-change: opacity", "opacity: 0.5", "position: fixed", "position: sticky",
        "position: static; z-index: 1 } r { display: flex", "position: static; z-index: 1 } r { display: grid", "perspective: 100px",
        "transform: rotateX(10deg)", "rotate: 5deg", "scale: 1.1", "translate: 5px", "contain: paint", "contain: layout",
        "mix-blend-mode: screen"]) {
        assert.ok(isolated(css) > plain, css);
    }
});

suite.test("mix-blend-mode", "clipping is applied before blending", (runner) => {
    const page = fixture.render(runner, "b { mix-blend-mode: multiply; clip-path: inset(0 50% 0 0) }");
    assert.equal(fixture.mode(page), "Multiply");
    Expect.color(page.colorAt(75, 125), "#00ff00", "inside the clip");
    Expect.color(page.colorAt(125, 125), "#ffffff", "clipped away");
});

suite.test("mix-blend-mode", "every shape of an SVG image blends with the ones below it", (runner) => {
    const page = runner.render({
        xml: "<r><a/></r>", css: "a { display: block; content: url(\"circles.svg\") }",
        files: {
            "circles.svg": "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"120\" height=\"120\"><style>circle { mix-blend-mode: screen }"
                + "</style><circle cx=\"40\" cy=\"40\" r=\"40\" fill=\"#ff0000\"/><circle cx=\"80\" cy=\"40\" r=\"40\" fill=\"#00ff00\"/>"
                + "<circle cx=\"60\" cy=\"80\" r=\"40\" fill=\"#0000ff\"/></svg>"
        }
    }).page();
    for (const color of ["#ff0000", "#00ff00", "#0000ff"]) {
        assert.equal(fixture.modeOf(page.fills(color)[0]), "Screen", color);
    }
});

suite.test("background-blend-mode", "lists from the top layer and repeats a short list", (runner) => {
    const modes = (value) => fixture.render(runner, "a { background-color: #00ff00; background-image: linear-gradient(red, red),"
        + " linear-gradient(blue, blue), linear-gradient(white, white); background-blend-mode: " + value + " } b { display: none }",
    "<r><g><a/></g></r>").records.map((record) => (record.blend !== "Normal" ? record.blend : record.groupBlend))
        .filter((mode) => mode !== undefined && mode !== "Normal").join();
    assert.equal(modes("screen, multiply, darken"), "Darken,Multiply,Screen", "painted bottom layer first");
    assert.equal(modes("screen, multiply"), "Screen,Multiply,Screen", "repeated");
});

suite.test("background-blend-mode", "is reset by the background shorthand and stays inside the element", (runner) => {
    const render = (css) => fixture.render(runner, "r { background: #0000ff } a { " + css + " }", "<r><g><a/></g></r>");
    const reset = render("background-blend-mode: multiply; background: linear-gradient(red, red), #00ff00");
    assert.ok(reset.records.every((record) => fixture.modeOf(record) === "Normal"), "shorthand resets");
    const page = render("background: linear-gradient(red, red), #00ff00; background-blend-mode: multiply");
    const blended = page.records.filter((record) => fixture.modeOf(record) === "Multiply");
    const root = page.fills("#0000ff")[0];
    assert.ok(blended.length > 0 && blended.every((record) => fixture.isolating(record, root).length > 0), "isolated group");
});

suite.test("background-blend-mode", "accepts every blend mode and is not inherited", (runner) => {
    const layer = "a { background: linear-gradient(red, red), #00ff00; ";
    const modes = (css) => fixture.render(runner, css + " b { display: none }", "<r><g><a/></g></r>").records
        .map((record) => (record.blend !== "Normal" ? record.blend : record.groupBlend));
    for (const [value, name] of Object.entries(PDF_NAMES)) {
        if (value !== "normal") {
            assert.ok(modes(layer + "background-blend-mode: " + value + " }").includes(name), value);
        }
    }
    assert.ok(!modes("g { background-blend-mode: multiply } " + layer + " }").includes("Multiply"), "not inherited");
});

suite.test("background-blend-mode", "a gradient of difference blends with the image below it and not with the page", (runner) => {
    const page = runner.render({
        xml: "<r><a/></r>",
        css: "r { background: #00ff00 } a { display: block; width: 200px; height: 200px; background-size: 200px 200px;"
            + " background-repeat: no-repeat; background-image: linear-gradient(to right, #000000 0%, #ffffff 100%), url(\"ducky.svg\");"
            + " background-blend-mode: difference, normal }",
        files: { "ducky.svg": SVG("<rect width=\"50\" height=\"50\" fill=\"#ff0000\"/>") }
    }).page();
    const image = page.fills("#ff0000")[0];
    const gradient = fixture.top(page, 150, 150);
    assert.equal(fixture.modeOf(image), "Normal", "bottom image");
    assert.equal(fixture.modeOf(gradient), "Difference", "gradient");
    assert.ok(image.order < gradient.order, "the first layer is on top");
    assert.ok(fixture.isolating(gradient, page.fills("#00ff00")[0]).length > 0, "not blended with the page");
});

suite.test("background-blend-mode", "ignores surplus values, drops a list with an invalid value and takes inherit", (runner) => {
    const layer = "a { background: linear-gradient(red, red), #00ff00; ";
    const modes = (css) => fixture.render(runner, css + " b { display: none }", "<r><g><a/></g></r>").records
        .map((record) => fixture.modeOf(record)).filter((mode) => mode !== "Normal");
    assert.deepEqual(modes(layer + "background-blend-mode: multiply, screen, darken }"), ["Multiply"], "surplus");
    for (const value of ["screen, plus", "screen,", "screen multiply"]) {
        assert.deepEqual(modes(layer + "background-blend-mode: multiply; background-blend-mode: " + value + " }"), ["Multiply"], value);
    }
    assert.deepEqual(modes("g { background-blend-mode: screen } " + layer + "background-blend-mode: inherit }"), ["Screen"], "inherit");
});

suite.test("background-blend-mode", "applies to every kind of element, the root element included", (runner) => {
    const blended = "background: linear-gradient(red, red), #00ff00; background-blend-mode: multiply";
    for (const css of ["a { " + blended + " }", "a { display: inline-block; " + blended + " }", "a { display: table-cell; " + blended + " }",
        "a::before { content: \"before\"; " + blended + " }", "r { height: 100px; " + blended + " }"]) {
        const page = runner.render({ xml: "<r><a>text</a></r>", css }).page();
        const modes = page.records.filter((record) => record.kind !== "glyph").map((record) => fixture.modeOf(record));
        assert.ok(modes.includes("Multiply"), css);
    }
});

suite.test("background-blend-mode", "blends the background and not the border and the text", (runner) => {
    const page = runner.render({
        xml: "<r><a>text</a></r>", css: "a { display: block; border: 5px solid #0000ff; background: linear-gradient(red, red), #00ff00;"
            + " background-blend-mode: multiply }"
    }).page();
    assert.equal(fixture.modeOf(page.find("text").glyphs[0]), "Normal", "text");
    const borders = [...page.fills("#0000ff"), ...page.strokes("#0000ff")];
    assert.ok(borders.length > 0 && borders.every((record) => fixture.modeOf(record) === "Normal"), "border");
});

suite.test("background-blend-mode", "blends each background layer with the ones below it", (runner) => {
    const modes = (value) => fixture.render(runner, "a { background: linear-gradient(red, red), linear-gradient(blue, blue), #00ff00;"
        + " background-blend-mode: " + value + " } b { display: none }", "<r><g><a/></g></r>").records
        .filter((record) => record.kind !== "glyph").map((record) => (record.blend !== "Normal" ? record.blend : record.groupBlend));
    assert.ok(modes("multiply").filter((mode) => mode === "Multiply").length >= 2, "one value for every layer");
    const two = modes("screen, multiply");
    assert.ok(two.includes("Screen") && two.includes("Multiply"), "list per layer: " + two);
    assert.ok(modes("normal").every((mode) => mode === "Normal"), "normal");
    assert.ok(modes("multiply; background-blend-mode: plus").includes("Multiply"), "invalid value");
});
