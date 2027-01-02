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

import { Expect } from "../support/Expect.mjs";
import { PngWriter } from "../support/PngWriter.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

class Fitting {
    constructor() {
        this.writer = new PngWriter();
        this.picture = this.writer.solid(40, 20, [255, 0, 0]);
    }

    box(runner, css, picture = this.picture, size = "width: 200px; height: 200px; ") {
        return runner.render({
            xml: "<r><a/></r>", files: { "picture.png": picture },
            css: "a { display: block; position: absolute; left: 100px; top: 100px; " + size + "content: url(picture.png); " + css + " }"
        }).page().images()[0].box;
    }
}

const suite = new SpecSuite("css-images-4");
const fixture = new Fitting();

class Notations {
    constructor() {
        const writer = new PngWriter();
        this.files = {
            "red.png": writer.solid(20, 20, [255, 0, 0]),
            "blue.png": writer.solid(40, 40, [0, 0, 255]),
            "quad.png": writer.quadrants(20, [[255, 0, 0], [0, 255, 0], [0, 0, 255], [128, 128, 128]])
        };
    }

    page(runner, value, extra = "") {
        return runner.render({
            xml: "<r><a/></r>", files: this.files,
            css: "a { display: block; width: 200px; height: 100px; margin: 100px 0 0 100px; background-repeat: no-repeat; background-image: "
                + value + "; " + extra + " }"
        }).page();
    }

    check(runner, value, points, message = value, extra = "") {
        const page = this.page(runner, value, extra);
        for (const [x, y, color] of points) {
            Expect.color(page.colorAt(x, y), color, message + " at " + x + "," + y, 0.03);
        }
    }
}

const notations = new Notations();

suite.test("background-image", "selects one option of image-set() and takes its resolution", (runner) => {
    const size = (value) => notations.page(runner, value).images()[0].box;
    Expect.box(size("image-set(\"blue.png\" 2x)"), { width: 20, height: 20 }, "string and x");
    Expect.box(size("image-set(url(blue.png) 192dpi)"), { width: 20, height: 20 }, "url and dpi");
    notations.check(runner, "image-set(\"blue.png\" type(\"image/nonsense\"), \"red.png\" type(\"image/png\"))", [[110, 110, "#ff0000"]],
        "unsupported type is removed");
    notations.check(runner, "image-set(\"red.png\" 1x, \"blue.png\" 1x)", [[110, 110, "#ff0000"]], "a repeated resolution is removed");
    notations.check(runner, "image-set(\"red.png\" type(\"image/nonsense\"))", [[110, 110, "#ffffff"]], "no option left");
    notations.check(runner, "image-set(linear-gradient(lime, lime) 1x)", [[110, 110, "#00ff00"]], "gradient option");
    for (const invalid of ["image-set(\"red.png\" -1x)", "image-set(image-set(\"red.png\" 1x) 1x)", "image-set()"]) {
        notations.check(runner, "linear-gradient(lime, lime); background-image: " + invalid, [[110, 110, "#00ff00"]], invalid);
    }
});

suite.test("background-image", "draws image() colors, fallbacks and fragments", (runner) => {
    notations.check(runner, "image(lime)", [[110, 110, "#00ff00"], [295, 195, "#00ff00"]], "solid color fills the area");
    notations.check(runner, "image(\"missing.png\", lime)", [[110, 110, "#00ff00"]], "fallback");
    notations.check(runner, "image(\"red.png\", lime)", [[110, 110, "#ff0000"], [150, 110, "#ffffff"]], "the color is unused");
    notations.check(runner, "image(\"quad.png#xywh=10,0,10,10\")", [[105, 105, "#00ff00"], [115, 105, "#ffffff"]], "fragment");
    notations.check(runner, "image(\"quad.png#nonsense\", blue)", [[105, 105, "#0000ff"]], "a fragment that is not understood");
});

suite.test("background-image", "mixes images and colors with cross-fade()", (runner) => {
    notations.check(runner, "cross-fade(red 50%, blue)", [[150, 150, [0.5, 0, 0.5]]]);
    notations.check(runner, "cross-fade(red, blue)", [[150, 150, [0.5, 0, 0.5]]], "omitted percentages");
    notations.check(runner, "cross-fade(red 25%)", [[150, 150, [1, 0.75, 0.75]]], "the rest is transparent");
    notations.check(runner, "cross-fade(red 100%, blue 100%)", [[150, 150, [0.5, 0, 0.5]]], "rescaled");
    notations.check(runner, "cross-fade(url(red.png) 50%, url(blue.png))", [[110, 110, [0.5, 0, 0.5]]], "images");
    Expect.box(notations.page(runner, "cross-fade(url(red.png), url(blue.png))").images()[0].box, { width: 30, height: 30 }, "weighted size");
    notations.check(runner, "linear-gradient(lime, lime); background-image: cross-fade(red 120%, blue)", [[150, 150, "#00ff00"]], "invalid");
});

suite.test("background-image", "draws conic gradients", (runner) => {
    // The box is 200 by 100 with its center at 200,150, and the angle runs clockwise from the top.
    const quarters = "red 0 25%, lime 0 50%, blue 0 75%, black 0";
    notations.check(runner, "conic-gradient(" + quarters + ")", [[210, 140, "#ff0000"], [210, 160, "#00ff00"], [190, 160, "#0000ff"],
        [190, 140, "#000000"]], "quarters");
    notations.check(runner, "conic-gradient(from 90deg, " + quarters + ")", [[210, 160, "#ff0000"], [190, 160, "#00ff00"]], "from");
    notations.check(runner, "conic-gradient(at 0% 0%, " + quarters + ")", [[150, 150, "#00ff00"]], "position");
    notations.check(runner, "conic-gradient(red 0deg, red 180deg, blue 180deg)", [[250, 150, "#ff0000"], [150, 150, "#0000ff"]], "angles");
    notations.check(runner, "repeating-conic-gradient(red 0 45deg, blue 45deg 90deg)", [[210, 130, "#ff0000"], [230, 140, "#0000ff"]], "repeating");
});

suite.test("background-image", "interpolates gradient colors in the space named", (runner) => {
    notations.check(runner, "linear-gradient(in srgb-linear to right, black, white)", [[200, 150, [0.735, 0.735, 0.735]]], "linear light");
    notations.check(runner, "linear-gradient(to right in srgb, black, white)", [[200, 150, [0.5, 0.5, 0.5]]], "srgb");
    notations.check(runner, "linear-gradient(in hsl longer hue to right, red, red)", [[200, 150, "#00ffff"]], "longer hue");
});

suite.test("object-fit", "fill, contain, cover, none and scale-down", (runner) => {
    const at = (value, size) => fixture.box(runner, "object-fit: " + value, fixture.picture, size);
    Expect.box(at("fill"), { x: 100, y: 100, width: 200, height: 200 }, "fill");
    Expect.box(fixture.box(runner, ""), { width: 200, height: 200 }, "initial fill");
    Expect.box(at("contain"), { x: 100, y: 150, width: 200, height: 100 }, "contain");
    Expect.box(at("cover"), { x: 0, y: 100, width: 400, height: 200 }, "cover");
    Expect.box(at("none"), { x: 180, y: 190, width: 40, height: 20 }, "none");
    Expect.box(at("scale-down"), { width: 40, height: 20 }, "scale-down of a small image");
    Expect.box(at("scale-down", "width: 20px; height: 20px; "), { width: 20, height: 10 }, "scale-down of a large image");
    Expect.box(at("contain; object-fit: stretch"), { width: 200, height: 100 }, "invalid value");
});

suite.test("object-fit", "takes the natural size from the image resolution", (runner) => {
    const at = (value) => fixture.box(runner, "image-resolution: 2dppx; object-fit: " + value);
    Expect.box(at("none"), { x: 190, y: 195, width: 20, height: 10 }, "none");
    Expect.box(at("scale-down"), { width: 20, height: 10 }, "scale-down");
    Expect.box(at("contain"), { width: 200, height: 100 }, "contain");
});

suite.test("image-resolution", "sets the natural size from the resolution", (runner) => {
    const natural = (value, picture = fixture.picture) => fixture.box(runner, "image-resolution: " + value, picture, "");
    // 1dppx is the initial value: one image pixel per CSS pixel.
    Expect.box(natural("1dppx"), { width: 40, height: 20 }, "1dppx");
    Expect.box(natural("2dppx"), { width: 20, height: 10 }, "2dppx");
    Expect.box(natural("2x"), { width: 20, height: 10 }, "x unit");
    Expect.box(natural("192dpi"), { width: 20, height: 10 }, "dpi");
    Expect.box(natural("48dpi"), { width: 80, height: 40 }, "lower resolution");
    Expect.box(natural("2dppx; image-resolution: -1dppx"), { width: 20, height: 10 }, "negative is invalid");
});

suite.test("image-resolution", "from-image reads the resolution of the file", (runner) => {
    const tagged = fixture.writer.solid(40, 20, [255, 0, 0], { dpi: 192 });
    const natural = (value, picture) => fixture.box(runner, "image-resolution: " + value, picture, "");
    Expect.box(natural("from-image", tagged), { width: 20, height: 10 }, "tagged", 0.3);
    Expect.box(natural("from-image", fixture.picture), { width: 40, height: 20 }, "untagged");
    Expect.box(natural("from-image 4dppx", tagged), { width: 20, height: 10 }, "file wins over the fallback");
    Expect.box(natural("from-image 4dppx", fixture.picture), { width: 10, height: 5 }, "fallback");
    Expect.box(natural("4dppx", tagged), { width: 10, height: 5 }, "a resolution alone overrides the file");
    Expect.box(natural("1dppx snap", fixture.picture), { width: 40, height: 20 }, "snap");
    Expect.box(natural("4dppx from-image", tagged), { width: 20, height: 10 }, "either order");
    Expect.box(natural("snap from-image", tagged), { width: 20, height: 10 }, "snap before from-image");
    Expect.box(natural("2dppx; image-resolution: snap", fixture.picture), { width: 20, height: 10 }, "snap alone is invalid");
});

suite.test("image-resolution", "applies to decorative, generated and inherited images, not to vectors", (runner) => {
    const first = (xml, css, files = notations.files) => runner.render({ xml: xml, files: files, css: css }).page().images()[0].box;
    const background = notations.page(runner, "url(blue.png)", "image-resolution: 2dppx").images()[0].box;
    Expect.box(background, { width: 20, height: 20 }, "background image");
    Expect.box(first("<r><a/></r>", "r { image-resolution: 2dppx; } a { display: block; } a::before { content: url(blue.png); }"),
        { width: 20, height: 20 }, "inherited by generated content");
    Expect.box(fixture.box(runner, "image-resolution: 300dpi", fixture.writer.solid(300, 150, [255, 0, 0]), ""),
        { width: 96, height: 48 }, "300dpi");
    Expect.box(fixture.box(runner, "image-resolution: 75.5906dpcm", fixture.picture, ""), { width: 20, height: 10 }, "dpcm", 0.1);
    const svg = "<svg xmlns='http://www.w3.org/2000/svg' width='40' height='20'><rect width='40' height='20'/></svg>";
    const page = runner.render({
        xml: "<r><a/></r>", files: { "shape.svg": svg },
        css: "a { display: block; position: absolute; left: 100px; top: 100px; content: url(shape.svg); image-resolution: 2dppx; }"
    }).page();
    Expect.color(page.colorAt(138, 118), "#000000", "a vector image keeps its size");
    Expect.color(page.colorAt(142, 118), "#ffffff", "and no more");
});

suite.test("object-fit", "combines scale-down with contain or cover", (runner) => {
    const at = (value, size) => fixture.box(runner, "object-fit: " + value, fixture.picture, size);
    Expect.box(at("contain scale-down"), { width: 40, height: 20 }, "none is smaller than contain");
    Expect.box(at("scale-down contain"), { width: 40, height: 20 }, "either order");
    Expect.box(at("cover scale-down"), { width: 40, height: 20 }, "none is smaller than cover");
    Expect.box(at("contain scale-down", "width: 20px; height: 20px; "), { width: 20, height: 10 }, "contain is smaller");
    Expect.box(at("cover scale-down", "width: 10px; height: 10px; "), { width: 20, height: 10 }, "cover is smaller");
    Expect.box(at("contain; object-fit: none scale-down"), { width: 200, height: 100 }, "none takes no flag");
    Expect.box(at("contain; object-fit: fill scale-down"), { width: 200, height: 100 }, "fill takes no flag");
});

class Forms {
    constructor() {
        this.writer = new PngWriter();
    }

    oriented() {
        const tiff = Buffer.from([0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0]);
        const picture = this.writer.solid(40, 20, [255, 0, 0]);
        // The signature and IHDR take 33 bytes, and eXIf goes before the image data.
        return Buffer.concat([picture.subarray(0, 33), this.writer.chunk("eXIf", tiff), picture.subarray(33)]);
    }

    same(runner, first, second, points) {
        const one = notations.page(runner, first);
        const other = notations.page(runner, second);
        for (const [x, y] of points) {
            Expect.color(one.colorAt(x, y), other.colorAt(x, y), first + " against " + second + " at " + x + "," + y, 0.03);
        }
    }
}

const forms = new Forms();

suite.test("background-image", "takes the resolution and the type of an image-set() option", (runner) => {
    const files = { ...notations.files, "tagged.png": forms.writer.solid(40, 20, [255, 0, 0], { dpi: 192 }) };
    const size = (value) => runner.render({
        xml: "<r><a/></r>", files: files,
        css: "a { display: block; width: 200px; height: 100px; image-resolution: from-image; background-repeat: no-repeat; "
            + "background-image: " + value + "; }"
    }).page().images()[0].box;
    Expect.box(size("image-set(\"tagged.png\")"), { width: 20, height: 10 }, "the resolution of the file is honored", 0.3);
    Expect.box(size("image-set(\"tagged.png\" 1x)"), { width: 40, height: 20 }, "the option overrides the file");
    Expect.box(size("image-set(\"blue.png\" 2dppx)"), { width: 20, height: 20 }, "dppx");
    Expect.box(size("image-set(\"blue.png\" 75.5906dpcm)"), { width: 20, height: 20 }, "dpcm", 0.1);
    Expect.box(size("image-set(\"blue.png\" calc(1x * 2))"), { width: 20, height: 20 }, "calc");
    Expect.box(size("image-set(\"red.png\" 1x, \"blue.png\" 2x)"), { width: 20, height: 20 }, "whichever option is chosen");
    notations.check(runner, "image-set(\"red.png\" type(\"image/jpeg\"))", [[110, 110, "#ff0000"]], "a wrong supported type");
    notations.check(runner, "image-set(\"blue.png\" type(\"nonsense\"), \"red.png\")", [[110, 110, "#ff0000"]], "invalid MIME type");
    notations.check(runner, "image-set(\"blue.png\" type(\"image/avif\"), \"red.png\" type(\"image/png\"))", [[110, 110, "#ff0000"]],
        "the next type");
    notations.check(runner, "image-set(\"red.png\" type(\"image/png\"), \"blue.png\" type(\"image/png\"))", [[110, 110, "#ff0000"]],
        "both default to 1x");
    notations.check(runner, "image-set(\"red.png\" 96dpi, \"blue.png\" 1x)", [[110, 110, "#ff0000"]], "the same resolution");
    Expect.box(size("image-set(\"blue.png\" type(\"image/png\") 2x)"), { width: 20, height: 20 }, "type before resolution");
    notations.check(runner, "-webkit-image-set(\"red.png\" 1x)", [[110, 110, "#ff0000"]], "deprecated alias");
});

suite.test("background-image", "handles the sources and fallbacks of image()", (runner) => {
    notations.check(runner, "image(url(red.png), blue)", [[110, 110, "#ff0000"]], "url form");
    notations.check(runner, "image(\"missing.png\")", [[110, 110, "#00ff00"]], "no fallback", "background-color: #00ff00");
    notations.check(runner, "linear-gradient(lime, lime); background-image: image()", [[110, 110, "#00ff00"]], "empty is invalid");
    notations.check(runner, "image(rgba(0, 0, 255, 0.5)), url(red.png)", [[110, 110, [0.5, 0, 0.5]], [150, 110, [0.5, 0.5, 1]]], "tint");
    const clear = forms.writer.image(20, 20, () => [255, 0, 0, 0], { alpha: true });
    const page = runner.render({
        xml: "<r><a/></r>", files: { "clear.png": clear },
        css: "a { display: block; width: 200px; height: 100px; margin: 100px 0 0 100px; background-repeat: no-repeat; "
            + "background-image: image(\"clear.png\", black); }"
    }).page();
    Expect.color(page.colorAt(110, 110), "#ffffff", "the fallback does not show under a transparent image");
    const turned = runner.render({
        xml: "<r><a/></r>", files: { "turned.png": forms.oriented() },
        css: "a { display: block; width: 200px; height: 100px; background-repeat: no-repeat; background-image: image(\"turned.png\"); }"
    }).page();
    Expect.box(turned.images()[0].box, { width: 20, height: 40 }, "orientation from the metadata");
});

suite.test("background-image", "flips an image() with a direction", (runner) => {
    const corner = (value, direction, color) => notations.check(runner, value, [[105, 105, color]], value + " in " + direction,
        "direction: " + direction);
    corner("image(ltr \"quad.png\")", "rtl", "#00ff00");
    corner("image(ltr \"quad.png\")", "ltr", "#ff0000");
    corner("image(rtl \"quad.png\")", "ltr", "#00ff00");
    corner("image(rtl \"quad.png\")", "rtl", "#ff0000");
    corner("image(\"quad.png\")", "rtl", "#ff0000");
});

suite.test("background-image", "distributes, rescales and sizes cross-fade()", (runner) => {
    const all = [[150, 150, [0.6, 0.2, 0.2]]];
    notations.check(runner, "cross-fade(red 60%, blue, lime)", all, "the rest is shared");
    notations.check(runner, "cross-fade(60% red, blue, lime)", all, "percentage first");
    notations.check(runner, "cross-fade(red 100%, blue 100%, lime)", [[150, 150, [0.5, 0, 0.5]]], "omitted floored at zero");
    notations.check(runner, "cross-fade(red)", [[150, 150, "#ff0000"]], "one argument");
    notations.check(runner, "cross-fade(red 0%)", [[150, 150, "#ffffff"]], "nothing retained");
    notations.check(runner, "cross-fade(white, transparent)", [[150, 150, [0.5, 1, 0.5]]], "premultiplied",
        "background-color: #00ff00");
    notations.check(runner, "cross-fade(rgb(255 0 0 / 1) 40%, rgb(0 255 0 / 0.5) 20%, rgb(0 0 255 / 0) 40%)",
        [[150, 150, [0.9, 0.6, 0.5]]], "alpha weights");
    notations.check(runner, "cross-fade(cross-fade(red, blue), lime)", [[150, 150, [0.25, 0.5, 0.25]]], "nested");
    notations.check(runner, "linear-gradient(lime, lime); background-image: cross-fade(red -10%, blue)", [[150, 150, "#00ff00"]],
        "negative is invalid");
    const size = (value) => notations.page(runner, value).images()[0].box;
    Expect.box(size("cross-fade(url(red.png) 25%, url(blue.png) 75%)"), { width: 35, height: 35 }, "weighted by percentage");
    Expect.box(size("cross-fade(url(red.png) 25%, url(blue.png) 25%)"), { width: 30, height: 30 }, "normalized weights");
    Expect.box(size("cross-fade(url(blue.png) 50%, red)"), { width: 40, height: 40 }, "a color has no size");
});

suite.test("background-image", "takes the image of an element with element()", (runner) => {
    const page = (source, xml = "<r><a/><s xml:id=\"src\"/></r>") => runner.render({
        xml: xml,
        css: "a { display: block; width: 200px; height: 100px; margin: 100px 0 0 100px; background-repeat: no-repeat; "
            + "background-image: element(#src); } s { display: block; position: absolute; left: 0; top: 300px; width: 100px; "
            + "height: 40px; background-color: #00ff00; " + source + " }"
    }).page();
    const plain = page("z-index: 0;");
    Expect.color(plain.colorAt(150, 120), "#00ff00", "a stacking context");
    Expect.color(plain.colorAt(205, 120), "#ffffff", "natural width");
    Expect.color(plain.colorAt(150, 145), "#ffffff", "natural height");
    const bordered = page("z-index: 0; border: 10px solid #ff0000; box-shadow: 30px 30px 0 #0000ff;");
    Expect.color(bordered.colorAt(105, 105), "#ff0000", "the border box");
    Expect.color(bordered.colorAt(150, 130), "#00ff00", "inside the border");
    Expect.color(bordered.colorAt(225, 130), "#ffffff", "a shadow outside is clipped");
    Expect.color(page("z-index: 0; transform: translate(30px, 0);").colorAt(105, 120), "#00ff00", "its transform is ignored");
    Expect.color(page("z-index: 0; display: none;").colorAt(150, 120), "#ffffff", "not rendered");
    Expect.color(page("position: static;").colorAt(150, 120), "#ffffff", "no stacking context");
    Expect.color(page("z-index: 0;", "<r><a/><s xml:id=\"other\"/></r>").colorAt(150, 120), "#ffffff", "no such element");
});

suite.test("background-image", "treats element() cycles as invalid images", (runner) => {
    const check = (xml, css) => {
        const page = runner.render({
            xml: xml,
            css: "a { display: block; position: relative; z-index: 0; width: 200px; height: 100px; margin: 100px 0 0 100px; "
                + "background-color: #00ff00; } " + css
        }).page();
        Expect.color(page.colorAt(110, 110), "#00ff00", css);
    };
    check("<r><a xml:id=\"self\"/></r>", "a { background-image: element(#self); }");
    check("<r xml:id=\"root\"><a/></r>", "a { background-image: element(#root); }");
    check("<r><a xml:id=\"one\"/><s xml:id=\"two\"/></r>", "a { background-image: element(#two); } "
        + "s { display: block; position: relative; z-index: 0; height: 20px; background-image: element(#one); }");
});

suite.test("background-image", "joins an element broken across pages for element()", (runner) => {
    const page = runner.render({
        xml: "<r><d/><s xml:id=\"src\"><c/><e/></s></r>",
        css: "d { display: block; width: 25px; height: 200px; background-repeat: no-repeat; background-size: 25px 200px; "
            + "background-image: element(#src); } s { display: block; position: relative; z-index: 0; width: 100px; } "
            + "c { display: block; height: 400px; background-color: #00ff00; } e { display: block; height: 400px; "
            + "background-color: #0000ff; }"
    }).page();
    Expect.color(page.colorAt(10, 50), "#00ff00", "first fragment");
    Expect.color(page.colorAt(10, 150), "#0000ff", "second fragment");
});

suite.test("background-image", "takes SVG paint servers as element() sources", (runner) => {
    const xml = "<r><svg xmlns=\"http://www.w3.org/2000/svg\" width=\"0\" height=\"0\"><defs>"
        + "<pattern id=\"p\" patternUnits=\"userSpaceOnUse\" width=\"10\" height=\"10\"><rect width=\"5\" height=\"10\" "
        + "fill=\"#00ff00\"/></pattern><linearGradient id=\"g\"><stop offset=\"0.5\" stop-color=\"#00ff00\"/>"
        + "<stop offset=\"0.5\" stop-color=\"#0000ff\"/></linearGradient><linearGradient id=\"u\" gradientUnits=\"userSpaceOnUse\" "
        + "x1=\"0\" x2=\"100\"><stop offset=\"0.5\" stop-color=\"#00ff00\"/><stop offset=\"0.5\" stop-color=\"#0000ff\"/>"
        + "</linearGradient><rect id=\"q\" width=\"10\" height=\"10\"/></defs></svg><a/></r>";
    const page = (id) => runner.render({
        xml: xml,
        css: "svg { position: absolute; } a { display: block; width: 200px; height: 100px; margin: 100px 0 0 100px; "
            + "background-image: element(#" + id + "); }"
    }).page();
    const pattern = page("p");
    Expect.color(pattern.colorAt(102, 150), "#00ff00", "pattern tile");
    Expect.color(pattern.colorAt(107, 150), "#ffffff", "between tiles");
    const box = page("g");
    Expect.color(box.colorAt(190, 150), "#00ff00", "bounding box units, first half");
    Expect.color(box.colorAt(210, 150), "#0000ff", "bounding box units, second half");
    const user = page("u");
    Expect.color(user.colorAt(140, 150), "#00ff00", "user space units are px");
    Expect.color(user.colorAt(160, 150), "#0000ff", "past the middle of the vector");
    Expect.color(page("q").colorAt(110, 110), "#ffffff", "a shape in defs is no paint source");
});

suite.test("background-image", "interpolates in Oklab unless the colors are legacy ones", (runner) => {
    const gray = (space, level) => notations.check(runner, "linear-gradient(" + space
        + "to right, color(srgb 0 0 0), color(srgb 1 1 1))", [[200, 150, [level, level, level]]], space + "gray");
    gray("", 0.389);
    gray("in oklab ", 0.389);
    gray("in oklch ", 0.389);
    gray("in lab ", 0.466);
    gray("in lch ", 0.466);
    gray("in xyz ", 0.735);
    notations.check(runner, "linear-gradient(to right, black, white)", [[200, 150, [0.5, 0.5, 0.5]]], "legacy colors stay in sRGB");
    notations.check(runner, "linear-gradient(to right, transparent, red)", [[200, 150, [1, 0.5, 0.5]]], "premultiplied");
    notations.check(runner, "linear-gradient(in hsl increasing hue to right, red, blue)", [[200, 150, "#00ff00"]], "increasing");
    notations.check(runner, "linear-gradient(in hsl decreasing hue to right, red, blue)", [[200, 150, "#ff00ff"]], "decreasing");
    notations.check(runner, "linear-gradient(in hsl to right, red, blue)", [[200, 150, "#ff00ff"]], "shorter by default");
    notations.check(runner, "linear-gradient(to right in oklch, oklch(0.628 0.2577 29.234), #888888, green)",
        [[150, 150, [0.793, 0.404, 0.351]]], "a missing hue is taken from the other color");
    notations.check(runner, "radial-gradient(circle in hsl longer hue, red, red)", [[250, 150, [0.5, 0, 1]]], "radial");
});

suite.test("background-image", "accepts the Level 4 gradient syntax", (runner) => {
    for (const single of ["linear-gradient(lime)", "radial-gradient(lime)", "conic-gradient(lime)"]) {
        notations.check(runner, single, [[110, 110, "#00ff00"], [290, 190, "#00ff00"]], "one stop");
    }
    notations.check(runner, "linear-gradient(currentcolor, currentcolor)", [[110, 110, "#00ff00"]], "currentcolor", "color: #00ff00");
    notations.check(runner, "radial-gradient(circle 50%, lime 0 100%, red 0)", [[275, 150, "#00ff00"], [283, 150, "#ff0000"]],
        "a percentage circle uses the scaled diagonal");
    notations.check(runner, "radial-gradient(ellipse closest-side farthest-side at 25% 25%, lime 0 100%, red 0)",
        [[195, 125, "#00ff00"], [205, 125, "#ff0000"], [150, 195, "#00ff00"], [150, 105, "#00ff00"]], "two extents");
    for (const invalid of ["radial-gradient(circle closest-side farthest-side, red, blue)", "radial-gradient(circle 10px 20px, red, blue)",
        "stripes(red 1fr, blue 1fr)", "linear-gradient(in nonsense, red, blue)", "conic-gradient(from 90, red, blue)"]) {
        notations.check(runner, "linear-gradient(lime, lime); background-image: " + invalid, [[110, 110, "#00ff00"]], invalid);
    }
});

suite.test("background-image", "places conic color stops as the examples describe", (runner) => {
    const points = [[240, 150], [200, 185], [160, 150], [215, 115], [185, 115]];
    const base = "conic-gradient(#f06, gold)";
    for (const form of ["conic-gradient(at 50% 50%, #f06, gold)", "conic-gradient(from 0deg, #f06, gold)",
        "conic-gradient(from 0deg at center, #f06, gold)", "conic-gradient(from 0, #f06, gold)",
        "conic-gradient(#f06 0%, gold 100%)", "conic-gradient(#f06 0deg, gold 1turn)"]) {
        forms.same(runner, base, form, points);
    }
    forms.same(runner, "conic-gradient(white -50%, black 150%)", "conic-gradient(white -180deg, black 540deg)", points);
    forms.same(runner, "conic-gradient(white -50%, black 150%)", "conic-gradient(hsl(0, 0%, 75%), hsl(0, 0%, 25%))", points);
    forms.same(runner, "conic-gradient(from 45deg, white, black, white)",
        "conic-gradient(hsl(0, 0%, 75%), white 45deg, black 225deg, hsl(0, 0%, 75%))", points);
    notations.check(runner, "conic-gradient(red, 90deg, blue)", [[240, 150, [0.5, 0, 0.5]]], "angular hint");
    notations.check(runner, "conic-gradient(yellowgreen 40%, gold 0deg 75%, #f06 0deg)",
        [[240, 150, "#9acd32"], [200, 185, "#ffd700"], [175, 125, "#ff0066"]], "pie");
    notations.check(runner, "conic-gradient(in hsl longer hue, red 0 100%)",
        [[240, 150, [0.5, 1, 0]], [200, 185, "#00ffff"], [160, 150, [0.5, 0, 1]]], "rainbow between two positions");
    notations.check(runner, "conic-gradient(red, magenta, blue, aqua, lime, yellow, red)",
        [[234.6, 130, "#ff00ff"], [200, 185, "#00ffff"]], "hue wheel");
});

suite.test("background-image", "repeats conic gradients as the examples describe", (runner) => {
    notations.check(runner, "repeating-conic-gradient(hsla(0, 0%, 100%, 0.2) 0deg 15deg, hsla(0, 0%, 100%, 0) 0deg 30deg)",
        [[205.2, 110.3, [0.2, 0.733, 0.84]], [215.3, 113, "#00aacc"]], "starburst", "background-color: #00aacc");
    const tiles = "background-repeat: repeat; background-size: 60px 60px";
    const squares = [[145, 115, "#000000"], [145, 145, "#ffffff"], [115, 145, "#000000"], [115, 115, "#ffffff"],
        [205, 115, "#000000"]];
    notations.check(runner, "repeating-conic-gradient(black 0deg 25%, white 0deg 50%)", squares, "checkerboard", tiles);
    notations.check(runner, "conic-gradient(black 25%, white 0deg 50%, black 0deg 75%, white 0deg)", squares, "without repeating", tiles);
});

suite.test("list-style-image", "draws a gradient marker in a 1em square and replaces an invalid image", (runner) => {
    const page = (image) => runner.render({
        xml: "<r><a>x</a></r>",
        css: "a { display: list-item; margin-left: 100px; list-style-position: inside; list-style-type: decimal; "
            + "list-style-image: " + image + "; }"
    }).page();
    const marker = page("linear-gradient(lime, lime)");
    Expect.color(marker.colorAt(101, 1), "#00ff00", "start corner");
    Expect.color(marker.colorAt(119, 19), "#00ff00", "end corner");
    Expect.color(marker.colorAt(121, 10), "#ffffff", "1em wide");
    Expect.color(marker.colorAt(110, 21), "#ffffff", "1em high");
    if (page("url(missing.png)").strings("#000000").join("").indexOf("1.") === -1) {
        throw new Error("an invalid image does not give way to list-style-type");
    }
});
