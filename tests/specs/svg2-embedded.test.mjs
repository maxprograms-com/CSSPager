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
import { PngWriter } from "../support/PngWriter.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const RED = "#ff0000";
const BLUE = "#0000ff";
const GREEN = "#008000";
const WHITE = "#ffffff";
const BLACK = "#000000";
const NS = "xmlns=\"http://www.w3.org/2000/svg\"";
const XHTML = "xmlns=\"http://www.w3.org/1999/xhtml\"";
const png = new PngWriter();

class Embedded {
    files() {
        return {
            "red.png": png.solid(40, 20, [255, 0, 0]),
            "two.png": png.image(40, 20, (x) => (x < 20 ? [255, 0, 0] : [0, 0, 255]))
        };
    }

    render(runner, body, css = "", files = {}) {
        const xml = "<r><svg " + NS + " width=\"300\" height=\"300\">" + body + "</svg></r>";
        return runner.render({
            xml, files: { ...this.files(), ...files }, css: "svg { display: block } @page { size: 500px 600px } " + css
        });
    }

    page(runner, body, css = "", files = {}) {
        return this.render(runner, body, css, files).page();
    }

    samples(page, list, message = "color") {
        for (const [x, y, color] of list) {
            Expect.color(page.colorAt(x, y), color, message + " at " + x + "," + y);
        }
    }

    image(attributes) {
        return "<image href=\"red.png\" " + attributes + "/>";
    }

    html(attributes, content) {
        return "<foreignObject " + attributes + ">" + content + "</foreignObject>";
    }

    div(style) {
        return "<div " + XHTML + " style=\"display: block; " + style + "\"/>";
    }

    svgFile(attributes, content) {
        return "<svg " + NS + " " + attributes + ">" + content + "</svg>";
    }

    grayJpeg() {
        const table = [1, ...new Array(15).fill(0), 0];
        return Buffer.from([
            0xff, 0xd8, 0xff, 0xdb, 0, 67, 0, ...new Array(64).fill(1),
            0xff, 0xc0, 0, 11, 8, 0, 8, 0, 8, 1, 1, 0x11, 0,
            0xff, 0xc4, 0, 20, 0x00, ...table,
            0xff, 0xc4, 0, 20, 0x10, ...table,
            0xff, 0xda, 0, 8, 1, 1, 0, 0, 63, 0, 0x3f, 0xff, 0xd9
        ]);
    }
}

const suite = new SpecSuite("svg2-embedded");
const embedded = new Embedded();

suite.test("image", "renders a PNG file into its positioning rectangle", (runner) => {
    const page = embedded.page(runner, embedded.image("x=\"50\" y=\"60\" width=\"80\" height=\"40\""));
    assert.equal(page.images().length, 1);
    embedded.samples(page, [[52, 62, RED], [128, 98, RED], [48, 80, WHITE], [132, 80, WHITE], [90, 58, WHITE], [90, 102, WHITE]]);
});

suite.test("image", "renders a JPEG file", (runner) => {
    const body = "<image href=\"g.jpg\" width=\"40\" height=\"40\"/>";
    const page = embedded.page(runner, body, "", { "g.jpg": embedded.grayJpeg() });
    assert.equal(page.images().length, 1);
    Expect.box(page.images()[0].visible, { x: 0, y: 0, width: 40, height: 40 }, "JPEG region", 0.5);
});

suite.test("image", "renders an SVG file as graphics", (runner) => {
    const file = embedded.svgFile("width=\"10\" height=\"10\"", "<rect width=\"10\" height=\"10\" fill=\"red\"/>");
    const page = embedded.page(runner, "<image href=\"a.svg\" width=\"100\" height=\"100\"/>", "", { "a.svg": file });
    embedded.samples(page, [[50, 50, RED], [98, 98, RED], [102, 50, WHITE]]);
});

suite.test("image", "keeps the alpha channel of the raster image", (runner) => {
    const files = { "a.png": png.solid(10, 10, [255, 0, 0, 128], { alpha: true }) };
    const page = embedded.page(runner, "<image href=\"a.png\" width=\"40\" height=\"40\"/>", "", files);
    assert.ok(page.images()[0].stream.get("SMask") !== undefined, "soft mask image");
});

suite.test("image", "is rendered for the width and height of the current coordinate system", (runner) => {
    const body = "<g transform=\"translate(10 10) scale(2)\">" + embedded.image("width=\"40\" height=\"20\"") + "</g>";
    embedded.samples(embedded.page(runner, body), [[12, 12, RED], [88, 48, RED], [92, 30, WHITE], [50, 52, WHITE]]);
});

suite.test(["image", "preserveAspectRatio"], "fits the image inside the rectangle by default", (runner) => {
    const page = embedded.page(runner, embedded.image("width=\"100\" height=\"100\""));
    embedded.samples(page, [[50, 50, RED], [2, 27, RED], [98, 73, RED], [50, 22, WHITE], [50, 78, WHITE]]);
});

suite.test(["image", "preserveAspectRatio"], "aligns or stretches the image", (runner) => {
    const top = embedded.page(runner, embedded.image("width=\"100\" height=\"100\" preserveAspectRatio=\"xMinYMin meet\""));
    embedded.samples(top, [[50, 2, RED], [50, 48, RED], [50, 52, WHITE]], "xMinYMin");
    const none = embedded.page(runner, embedded.image("width=\"100\" height=\"100\" preserveAspectRatio=\"none\""));
    embedded.samples(none, [[2, 2, RED], [98, 98, RED]], "none");
});

suite.test(["image", "overflow"], "clips a slice layout to the positioning rectangle unless visible", (runner) => {
    const body = embedded.image("x=\"100\" width=\"100\" height=\"100\" preserveAspectRatio=\"xMidYMid slice\"");
    embedded.samples(embedded.page(runner, body), [[150, 50, RED], [95, 50, WHITE], [205, 50, WHITE]], "hidden");
    embedded.samples(embedded.page(runner, body, "image { overflow: visible }"), [[60, 50, RED], [240, 50, RED]], "visible");
});

suite.test(["image", "preserveAspectRatio"], "on the root of an embedded SVG is ignored", (runner) => {
    const file = embedded.svgFile("width=\"20\" height=\"10\" viewBox=\"0 0 10 10\" preserveAspectRatio=\"xMidYMid meet\"",
        "<rect width=\"10\" height=\"10\" fill=\"red\"/>");
    const body = "<image href=\"a.svg\" width=\"200\" height=\"100\" preserveAspectRatio=\"none\"/>";
    embedded.samples(embedded.page(runner, body, "", { "a.svg": file }), [[2, 2, RED], [198, 98, RED]]);
});

suite.test(["image", "preserveAspectRatio"], "is ignored for an SVG image without intrinsic ratio", (runner) => {
    const file = embedded.svgFile("", "<rect width=\"100%\" height=\"100%\" fill=\"red\"/>");
    const body = "<image href=\"a.svg\" width=\"200\" height=\"60\" preserveAspectRatio=\"xMidYMid meet\"/>";
    embedded.samples(embedded.page(runner, body, "", { "a.svg": file }), [[2, 2, RED], [198, 58, RED], [202, 30, WHITE]]);
});

suite.test("image", "auto size of an image without intrinsic size is 300 by 150", (runner) => {
    const file = embedded.svgFile("", "<rect width=\"100%\" height=\"100%\" fill=\"red\"/>");
    const page = embedded.page(runner, "<image href=\"a.svg\"/>", "", { "a.svg": file });
    embedded.samples(page, [[298, 148, RED], [150, 152, WHITE]]);
});

suite.test("image", "auto size with only an intrinsic ratio uses the default sizing algorithm", (runner) => {
    const file = embedded.svgFile("viewBox=\"0 0 10 10\"", "<rect width=\"10\" height=\"10\" fill=\"red\"/>");
    const page = embedded.page(runner, "<image href=\"a.svg\"/>", "", { "a.svg": file });
    embedded.samples(page, [[2, 2, RED], [148, 148, RED], [152, 75, WHITE], [75, 152, WHITE]]);
});

suite.test("image", "with zero width or height is not rendered", (runner) => {
    for (const size of ["width=\"0\" height=\"20\"", "width=\"40\" height=\"0\""]) {
        const page = embedded.page(runner, embedded.image(size));
        assert.equal(page.images().filter((record) => !record.visible.isEmpty()).length, 0, size);
    }
});

suite.test(["image", "object-fit"], "determines the concrete object size", (runner) => {
    const body = embedded.image("x=\"100\" width=\"100\" height=\"100\" preserveAspectRatio=\"none\"");
    const contain = embedded.page(runner, body, "image { object-fit: contain }");
    embedded.samples(contain, [[150, 50, RED], [150, 22, WHITE], [150, 78, WHITE]], "contain");
    const cover = embedded.page(runner, body, "image { object-fit: cover; overflow: visible }");
    embedded.samples(cover, [[60, 50, RED], [240, 50, RED]], "cover");
    const none = embedded.page(runner, body, "image { object-fit: none }");
    embedded.samples(none, [[150, 50, RED], [132, 42, RED], [128, 50, WHITE], [150, 38, WHITE], [150, 62, WHITE]], "none");
});

suite.test(["image", "object-position"], "places the object and can move it out of the rectangle", (runner) => {
    const body = embedded.image("x=\"100\" width=\"100\" height=\"100\"");
    const top = embedded.page(runner, body, "image { object-fit: contain; object-position: 0 0 }");
    embedded.samples(top, [[150, 2, RED], [150, 48, RED], [150, 52, WHITE]], "top");
    const moved = "image { object-fit: none; object-position: -20px 0 }";
    embedded.samples(embedded.page(runner, body, moved), [[95, 10, WHITE], [105, 10, RED], [125, 10, WHITE]], "clipped");
    embedded.samples(embedded.page(runner, body, moved + " image { overflow: visible }"), [[85, 10, RED]], "visible");
});

suite.test("image", "crops a raster image with a media fragment", (runner) => {
    const sized = embedded.page(runner, "<image href=\"two.png#xywh=20,0,20,20\" width=\"100\" height=\"100\"/>");
    embedded.samples(sized, [[5, 50, BLUE], [95, 50, BLUE]], "cropped region");
    const auto = embedded.page(runner, "<image href=\"two.png#xywh=20,0,20,20\"/>");
    embedded.samples(auto, [[10, 10, BLUE], [30, 10, WHITE]], "intrinsic size of the fragment");
});

suite.test("image", "gets no inherited properties", (runner) => {
    const file = embedded.svgFile("width=\"10\" height=\"10\"", "<rect width=\"10\" height=\"10\"/>");
    const body = "<g fill=\"red\"><image href=\"a.svg\" width=\"100\" height=\"100\" fill=\"red\"/></g>";
    embedded.samples(embedded.page(runner, body, "rect { fill: blue }", { "a.svg": file }), [[50, 50, BLACK]]);
});

suite.test("image", "does not process the references of the embedded image", (runner) => {
    const outer = embedded.svgFile("width=\"100\" height=\"100\"", "<rect width=\"20\" height=\"20\" fill=\"red\"/>"
        + "<image href=\"a.svg\" x=\"50\" y=\"50\" width=\"50\" height=\"50\"/>");
    const page = embedded.page(runner, "<image href=\"a.svg\" width=\"100\" height=\"100\"/>", "", { "a.svg": outer });
    embedded.samples(page, [[10, 10, RED], [55, 55, WHITE]]);
});

suite.test("image", "with a fragment only renders the whole file again", (runner) => {
    const xml = "<?xml version=\"1.0\"?><svg " + NS + " width=\"100\" height=\"100\">"
        + "<rect id=\"t\" width=\"20\" height=\"20\" fill=\"red\"/><image href=\"#t\" x=\"50\" y=\"50\" width=\"50\" height=\"50\"/></svg>";
    const page = runner.render({
        xml: "<r><svg " + NS + " width=\"100\" height=\"100\"><image href=\"a.svg\" width=\"100\" height=\"100\"/></svg></r>",
        css: "svg { display: block }", files: { "a.svg": xml }
    }).page();
    embedded.samples(page, [[10, 10, RED]], "first level");
});

suite.test(["image", "margin", "top"], "CSS positioning properties do not move the element", (runner) => {
    const body = embedded.image("x=\"50\" y=\"50\" width=\"40\" height=\"20\"");
    const css = "image { position: absolute; top: 100px; left: 100px; margin: 30px }";
    embedded.samples(embedded.page(runner, body, css), [[52, 52, RED], [88, 68, RED], [48, 60, WHITE]]);
});

suite.test("foreignObject", "lays out its content in the positioning rectangle", (runner) => {
    const body = embedded.html("x=\"50\" y=\"60\" width=\"100\" height=\"80\"", embedded.div("height: 20px; background: red"));
    embedded.samples(embedded.page(runner, body), [[52, 62, RED], [148, 78, RED], [152, 70, WHITE], [100, 82, WHITE]]);
});

suite.test("foreignObject", "is the containing block of absolutely positioned children", (runner) => {
    const style = "position: absolute; right: 0; bottom: 0; width: 20px; height: 20px; background: red";
    const body = embedded.html("x=\"50\" y=\"50\" width=\"100\" height=\"100\"", embedded.div(style));
    embedded.samples(embedded.page(runner, body), [[132, 132, RED], [148, 148, RED], [128, 128, WHITE]]);
});

suite.test("foreignObject", "allows positioning its children with CSS margins", (runner) => {
    const body = embedded.html("width=\"100\" height=\"100\"", embedded.div("margin: 30px; height: 20px; background: red"));
    const page = embedded.page(runner, body, "foreignObject { margin: 50px; top: 50px }");
    embedded.samples(page, [[32, 32, RED], [68, 48, RED], [28, 40, WHITE], [72, 40, WHITE]]);
});

suite.test("foreignObject", "is subject to the transforms, opacity and clipping of SVG", (runner) => {
    const content = embedded.div("height: 100px; background: red");
    const body = "<clipPath id=\"c\"><rect width=\"30\" height=\"100\"/></clipPath>"
        + "<g transform=\"scale(2)\"><g clip-path=\"url(#c)\" opacity=\"0.5\">" + embedded.html("width=\"50\" height=\"20\"", content)
        + "</g></g>";
    const page = embedded.page(runner, body, "foreignObject { overflow: hidden }");
    embedded.samples(page, [[10, 10, RED], [58, 38, RED], [62, 20, WHITE], [20, 42, WHITE]]);
    assert.ok(page.fills(RED).some((record) => Math.abs(record.groupAlpha * record.alpha - 0.5) < 0.01), "half transparent");
});

suite.test(["foreignObject", "overflow"], "hides or shows content outside the rectangle", (runner) => {
    const body = embedded.html("width=\"50\" height=\"50\"", embedded.div("width: 100px; height: 100px; background: red"));
    embedded.samples(embedded.page(runner, body, "foreignObject { overflow: hidden }"), [[25, 25, RED], [75, 25, WHITE]], "hidden");
    embedded.samples(embedded.page(runner, body, "foreignObject { overflow: visible }"), [[75, 75, RED]], "visible");
});

suite.test("foreignObject", "with zero or auto width or height is not rendered", (runner) => {
    const content = embedded.div("width: 40px; height: 40px; background: red");
    for (const size of ["", "width=\"0\" height=\"50\"", "width=\"50\" height=\"0\"", "width=\"50\""]) {
        const page = embedded.page(runner, embedded.html(size, content));
        assert.equal(page.fills(RED).length, 0, "size " + size);
    }
});

suite.test("foreignObject", "does not render SVG elements without an svg root", (runner) => {
    const bare = embedded.html("width=\"100\" height=\"100\"", "<rect width=\"50\" height=\"50\" fill=\"red\"/>");
    embedded.samples(embedded.page(runner, bare), [[25, 25, WHITE]], "bare rect");
    const inner = "<div " + XHTML + " style=\"display: block\">" + embedded.svgFile("width=\"50\" height=\"50\" style=\"display: block\"",
        "<rect width=\"50\" height=\"50\" fill=\"red\"/>") + "</div>";
    embedded.samples(embedded.page(runner, embedded.html("width=\"100\" height=\"100\"", inner)), [[25, 25, RED]], "svg fragment");
});

suite.test("foreignObject", "can hold a MathML expression", (runner) => {
    const math = "<math xmlns=\"http://www.w3.org/1998/Math/MathML\"><mfrac><mn>1</mn><mn>2</mn></mfrac></math>";
    const page = embedded.page(runner, embedded.html("width=\"100\" height=\"100\"", math));
    const one = page.find("1");
    const two = page.find("2");
    assert.ok(one.y < two.y, "numerator above denominator");
});

suite.test(["foreignObject", "switch", "requiredExtensions"], "falls back to SVG for an unsupported extension", (runner) => {
    const body = "<switch><foreignObject width=\"100\" height=\"50\" requiredExtensions=\"http://example.com/none\">"
        + embedded.div("height: 50px; background: blue") + "</foreignObject>"
        + "<rect width=\"100\" height=\"50\" fill=\"green\"/></switch>";
    embedded.samples(embedded.page(runner, body), [[50, 25, GREEN]]);
});
