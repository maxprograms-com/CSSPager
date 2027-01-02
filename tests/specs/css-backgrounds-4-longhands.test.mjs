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
const GREEN = "#00ff00";
const BLUE = "#0000ff";
const WHITE = "#ffffff";
const GRAY = "#808080";

const PNG = new PngWriter();
const FILES = {
    "tile.png": PNG.quadrants(20, [[255, 0, 0], [0, 255, 0], [0, 0, 255], [128, 128, 128]]),
    "red.png": PNG.solid(20, 20, [255, 0, 0]),
    "green.png": PNG.solid(20, 20, [0, 255, 0]),
    "blue.png": PNG.solid(20, 20, [0, 0, 255])
};
const SINGLE = "background-image: url(tile.png); background-repeat: no-repeat; ";

const REPEATS = [
    { property: "background-repeat-x", horizontal: true },
    { property: "background-repeat-y", horizontal: false },
    { property: "background-repeat-inline", horizontal: true },
    { property: "background-repeat-block", horizontal: false }
];

const POSITIONS = [
    { property: "background-position-x", horizontal: true, near: ["left", "x-start"], far: ["right", "x-end"],
        foreign: ["top", "bottom", "y-start", "start", "inline-start"] },
    { property: "background-position-y", horizontal: false, near: ["top", "y-start"], far: ["bottom", "y-end"],
        foreign: ["left", "right", "x-start", "end", "block-end"] },
    { property: "background-position-inline", horizontal: true, near: ["start"], far: ["end"],
        foreign: ["left", "top", "x-start", "inline-start"] },
    { property: "background-position-block", horizontal: false, near: ["start"], far: ["end"],
        foreign: ["top", "left", "y-end", "block-start"] }
];

class Longhands {
    render(runner, css) {
        return runner.render({
            xml: "<r><a/></r>", files: FILES,
            css: "a { display: block; width: 200px; height: 100px; margin: 100px 0 0 100px; " + css + " }"
        }).page();
    }

    nested(runner, parent, css) {
        return runner.render({
            xml: "<r><p><a/></p></r>", files: FILES,
            css: "p { display: contents; " + parent + " } a { display: block; width: 200px; height: 100px; margin: 100px 0 0 100px; " + css + " }"
        }).page();
    }

    pseudo(runner, name, css) {
        // The letter is 60px wide and the line 144px, both on a line whose middle is at 100px.
        const letter = name === "first-letter";
        const text = letter ? "<a>MM</a>" : "<a>aaaa bbbb</a>";
        const page = runner.render({
            xml: "<r>" + text + "</r>", files: FILES,
            css: "a { display: block; margin-left: 20px; width: 160px; line-height: 200px; font-size: " + (letter ? 100 : 60) + "px }"
                + " a::" + name + " { " + css + " }"
        }).page();
        return { page, left: 20, right: letter ? 80 : 164 };
    }

    colors(page, points, message) {
        for (const [x, y, color] of points) {
            Expect.color(page.colorAt(x, y), color, message + " at " + x + "," + y);
        }
    }

    tile(x, y, size = 20) {
        const near = size / 4;
        const far = near * 3;
        return [[x + near, y + near, RED], [x + far, y + near, GREEN], [x + near, y + far, BLUE], [x + far, y + far, GRAY]];
    }

    point(horizontal, along, across = 5) {
        return horizontal ? [100 + along, 100 + across] : [100 + across, 100 + along];
    }

    place(horizontal, along, across = 0, size = 20) {
        return horizontal ? this.tile(100 + along, 100 + across, size) : this.tile(100 + across, 100 + along, size);
    }

    rows(horizontal) {
        return horizontal ? "0 0, 0 30px, 0 60px" : "0 0, 30px 0, 60px 0";
    }

    bands(page, x) {
        const found = [];
        for (let y = 1; y < 300; y += 2) {
            if (page.colorAt(x, y).join() === "1,0,0") {
                found.push(y);
            }
        }
        return found;
    }
}

const suite = new SpecSuite("css-backgrounds-4-longhands");
const fixture = new Longhands();

for (const { property, horizontal } of REPEATS) {
    const second = horizontal ? GREEN : BLUE;

    suite.test(property, "is repeat initially, is not inherited and takes the CSS wide keywords", (runner) => {
        const at = (css) => fixture.nested(runner, property + ": no-repeat", "background-image: url(tile.png); " + css)
            .colorAt(...fixture.point(horizontal, 25));
        Expect.color(at(""), RED, "not inherited");
        Expect.color(at(property + ": inherit"), WHITE, "inherit");
        for (const value of ["initial", "unset"]) {
            Expect.color(at(property + ": no-repeat; " + property + ": " + value), RED, value);
        }
    });

    suite.test(property, "applies to the first letter and the first line", (runner) => {
        for (const name of ["first-letter", "first-line"]) {
            const { page, left } = fixture.pseudo(runner, name, "background-image: url(red.png); " + property + ": no-repeat");
            if (horizontal) {
                fixture.colors(page, [[left + 10, 100, RED], [left + 40, 100, WHITE]], name);
            } else {
                fixture.colors(page, [[left + 10, 100, WHITE], [left + 40, 100, WHITE]], name);
                assert.ok(fixture.bands(page, left + 40).length > 0, name + " still repeats along the line");
            }
        }
    });

    suite.test(property, "repeats, spaces, rounds or places the image once in its axis", (runner) => {
        const size = horizontal ? "width: 92px; height: 20px; " : "width: 20px; height: 92px; ";
        const at = (value, points) => {
            const page = fixture.render(runner, size + SINGLE + "background-size: 20px 20px; " + property + ": " + value);
            fixture.colors(page, points.map(([along, color]) => [...fixture.point(horizontal, along), color]), value);
        };
        at("repeat", [[5, RED], [15, second], [25, RED], [77, second]]);
        // Four tiles leave 12px, shared as three gaps of 4px.
        at("space", [[5, RED], [22, WHITE], [29, RED], [77, RED], [87, second]]);
        // 92 / 20 rounds to 5 tiles of 18.4px.
        at("round", [[5, RED], [22, RED], [78, RED], [87, second]]);
        at("no-repeat", [[5, RED], [25, WHITE], [77, WHITE]]);
    });

    suite.test(property, "space and round continue their pattern over the painting area", (runner) => {
        const size = horizontal ? "width: 92px; height: 20px; " : "width: 20px; height: 92px; ";
        const at = (value) => fixture.render(runner, size + "border: 24px solid transparent; " + SINGLE + "background-size: 20px 20px; "
            + property + ": " + value);
        // The positioning area starts 24px inside the box.
        const spaced = at("space");
        fixture.colors(spaced, [[...fixture.point(horizontal, 5, 29), RED], [...fixture.point(horizontal, 15, 29), second],
            [...fixture.point(horizontal, 22, 29), WHITE], [...fixture.point(horizontal, 125, 29), RED]], "space");
        const rounded = at("round");
        fixture.colors(rounded, [[...fixture.point(horizontal, 10, 29), RED], [...fixture.point(horizontal, 19, 29), second],
            [...fixture.point(horizontal, 120, 29), RED]], "round");
    });

    suite.test(property, "space takes the position only when there is no room for two images", (runner) => {
        const at = (length) => fixture.render(runner, (horizontal ? "width: " + length + "px; height: 20px; " : "width: 20px; height: " + length + "px; ")
            + SINGLE + "background-position: right bottom; " + property + ": space");
        fixture.colors(at(30), [[...fixture.point(horizontal, 5), WHITE], ...fixture.place(horizontal, 10)], "one image");
        fixture.colors(at(50), [...fixture.place(horizontal, 0), ...fixture.place(horizontal, 30), [...fixture.point(horizontal, 25), WHITE]],
            "two images");
    });

    suite.test(property, "is matched to the layers, repeating a short list and dropping excess values", (runner) => {
        const at = (value) => fixture.render(runner, "background-image: url(red.png), url(green.png), url(blue.png); background-position: "
            + fixture.rows(horizontal) + "; background-repeat: no-repeat; " + property + ": " + value);
        const points = (colors) => colors.map((color, i) => [...fixture.point(horizontal, 45, 30 * i + 5), color]);
        fixture.colors(at("repeat, no-repeat"), points([RED, WHITE, BLUE]), "short list");
        fixture.colors(at("no-repeat, repeat, no-repeat, repeat"), points([WHITE, GREEN, WHITE]), "long list");
        fixture.colors(at("repeat"), points([RED, GREEN, BLUE]), "one value");
    });

    suite.test(property, "takes a single repetition keyword for each layer", (runner) => {
        for (const value of ["repeat-x", "repeat-y", "repeat-block", "repeat-inline", "repeat repeat", "space round", "none", "repeat,"]) {
            const page = fixture.render(runner, SINGLE + property + ": " + value);
            fixture.colors(page, [[105, 105, RED], [125, 105, WHITE], [105, 125, WHITE]], "invalid " + value);
        }
    });

    suite.test([property, "background-repeat", "background"], "is reset by the shorthands and overrides them when it is later", (runner) => {
        const point = fixture.point(horizontal, 25);
        const at = (css) => fixture.render(runner, "background-image: url(tile.png); " + css).colorAt(...point);
        Expect.color(at(property + ": no-repeat; background-repeat: repeat"), RED, "background-repeat");
        Expect.color(at(property + ": no-repeat; background: url(tile.png)"), RED, "background");
        Expect.color(at("background-repeat: repeat; " + property + ": no-repeat"), WHITE, "after background-repeat");
        Expect.color(at("background: url(tile.png); " + property + ": no-repeat"), WHITE, "after background");
    });
}

suite.test(["background-repeat-block", "background-repeat-inline"], "follow every writing mode", (runner) => {
    for (const mode of ["vertical-rl", "vertical-lr", "sideways-rl", "sideways-lr"]) {
        const at = (property) => fixture.render(runner, "writing-mode: " + mode + "; " + SINGLE + "background-position: left top; " + property + ": repeat");
        fixture.colors(at("background-repeat-block"), [[125, 105, RED], [105, 125, WHITE]], mode + " block");
        fixture.colors(at("background-repeat-inline"), [[125, 105, WHITE], [105, 125, RED]], mode + " inline");
    }
});

for (const [mode, physical, logical, horizontal] of [
    ["horizontal-tb", "background-repeat-y", "background-repeat-block", false],
    ["vertical-rl", "background-repeat-y", "background-repeat-inline", false],
    ["vertical-rl", "background-repeat-x", "background-repeat-block", true]
]) {
    suite.test([physical, logical], "cascade as one logical property group in " + mode, (runner) => {
        const at = (css) => fixture.render(runner, "writing-mode: " + mode + "; " + SINGLE + "background-position: left top; " + css)
            .colorAt(...fixture.point(horizontal, 25));
        Expect.color(at(physical + ": repeat; " + logical + ": no-repeat"), WHITE, "the logical one is later");
        Expect.color(at(logical + ": no-repeat; " + physical + ": repeat"), RED, "the physical one is later");
    });
}

suite.test("background-repeat-y", "leaves the other axis of the shorthand as it was in the example", (runner) => {
    const whole = fixture.render(runner, "background: white url(tile.png); background-repeat-y: repeat; background-position: center");
    fixture.colors(whole, [...fixture.tile(190, 100), ...fixture.tile(190, 180), ...fixture.tile(110, 140)], "the shorthand repeats across");
    const band = fixture.render(runner, "background: white url(tile.png); background-repeat-x: no-repeat; background-repeat-y: repeat;"
        + " background-position: center");
    fixture.colors(band, [...fixture.tile(190, 100), ...fixture.tile(190, 180), [185, 150, WHITE], [215, 150, WHITE]], "vertical band");
});

for (const first of ["repeat", "space", "round", "no-repeat"]) {
    suite.test("background-repeat", "takes " + first + " for the horizontal axis with any other keyword for the vertical one", (runner) => {
        // The tiles start at 20px when repeated, at 24px when spaced and at 18.4px when rounded.
        const expected = (keyword, second) => ({
            "repeat": [RED, second], "space": [WHITE, RED], "round": [RED, RED], "no-repeat": [WHITE, WHITE]
        })[keyword];
        for (const last of ["repeat", "space", "round", "no-repeat"]) {
            const page = fixture.render(runner, "width: 92px; height: 92px; background-image: url(tile.png); background-size: 20px 20px;"
                + " background-repeat: " + first + " " + last);
            const [nearX, farX] = expected(first, GREEN);
            const [nearY, farY] = expected(last, BLUE);
            fixture.colors(page, [[122, 103, nearX], [177, 103, farX], [103, 122, nearY], [103, 177, farY]], first + " " + last);
        }
    });
}

suite.test("background-repeat", "takes repeat-block and repeat-inline only alone", (runner) => {
    for (const value of ["repeat-block repeat", "repeat repeat-inline", "repeat-inline repeat-block", "repeat-block no-repeat", "space space space"]) {
        const page = fixture.render(runner, SINGLE + "background-repeat: " + value);
        fixture.colors(page, [[105, 105, RED], [125, 105, WHITE], [105, 125, WHITE]], "invalid " + value);
    }
});

suite.test("background-image", "does not take the color of the dot example", (runner) => {
    const page = fixture.render(runner, "background-image: url(tile.png) white; background-repeat: space");
    assert.equal(page.images().length, 0, "invalid declaration");
    Expect.color(page.colorAt(105, 105), WHITE, "nothing drawn");
});

for (const { property, horizontal, near, far, foreign } of POSITIONS) {
    const length = horizontal ? 200 : 100;
    const free = length - 20;
    const second = horizontal ? GREEN : BLUE;

    suite.test(property, "is 0% initially, is not inherited and takes the CSS wide keywords", (runner) => {
        const at = (css) => fixture.nested(runner, property + ": 30px", SINGLE + css);
        fixture.colors(at(""), fixture.place(horizontal, 0), "not inherited");
        fixture.colors(at(property + ": inherit"), fixture.place(horizontal, 30), "inherit");
        for (const value of ["initial", "unset"]) {
            fixture.colors(at(property + ": 50px; " + property + ": " + value), fixture.place(horizontal, 0), value);
        }
    });

    suite.test(property, "applies to the first letter and the first line", (runner) => {
        for (const name of ["first-letter", "first-line"]) {
            const { page, left, right } = fixture.pseudo(runner, name, "background-image: url(red.png); background-repeat: "
                + (horizontal ? "repeat-y" : "repeat-x") + "; " + property + ": " + far[0]);
            if (horizontal) {
                fixture.colors(page, [[left + 10, 100, WHITE], [right - 10, 100, RED]], name);
            } else {
                const bands = fixture.bands(page, left + 10);
                assert.ok(bands.length > 0 && bands[0] > 100, name + " at the bottom of the box");
            }
        }
    });

    suite.test(property, "takes a keyword alone or with an offset", (runner) => {
        const at = (value) => fixture.render(runner, SINGLE + property + ": " + value);
        for (const keyword of near) {
            fixture.colors(at(keyword), fixture.place(horizontal, 0), keyword);
            fixture.colors(at(keyword + " 10px"), fixture.place(horizontal, 10), keyword + " 10px");
            fixture.colors(at(keyword + " 25%"), fixture.place(horizontal, free * 0.25), keyword + " 25%");
        }
        for (const keyword of far) {
            fixture.colors(at(keyword), fixture.place(horizontal, free), keyword);
            fixture.colors(at(keyword + " 10px"), fixture.place(horizontal, free - 10), keyword + " 10px");
            fixture.colors(at(keyword + " 25%"), fixture.place(horizontal, free * 0.75), keyword + " 25%");
        }
    });

    suite.test(property, "takes lengths and percentages from the start edge", (runner) => {
        const at = (value) => fixture.render(runner, SINGLE + property + ": " + value);
        for (const [value, offset] of [["0%", 0], ["25%", free * 0.25], ["100%", free], ["2em", 40], ["calc(50% + 10px)", free / 2 + 10]]) {
            fixture.colors(at(value), fixture.place(horizontal, offset), value);
        }
    });

    suite.test(property, "moves the image outward with a negative offset", (runner) => {
        const start = fixture.render(runner, SINGLE + property + ": -10px");
        fixture.colors(start, [[...fixture.point(horizontal, 5), second], [...fixture.point(horizontal, 15), WHITE]], "-10px");
        const end = fixture.render(runner, SINGLE + property + ": " + far[0] + " -10px");
        fixture.colors(end, [[...fixture.point(horizontal, free + 5), WHITE], [...fixture.point(horizontal, free + 15), RED],
            [...fixture.point(horizontal, free + 25), WHITE]], far[0] + " -10px");
    });

    suite.test(property, "takes a percentage of the area minus the size given by background-size", (runner) => {
        const at = (value) => fixture.render(runner, SINGLE + "background-size: 40px; " + property + ": " + value);
        fixture.colors(at("50%"), fixture.place(horizontal, (length - 40) * 0.5, 0, 40), "50%");
        fixture.colors(at("100%"), fixture.place(horizontal, length - 40, 0, 40), "100%");
        fixture.colors(at("center"), fixture.place(horizontal, (length - 40) * 0.5, 0, 40), "center");
    });

    suite.test(property, "is matched to the layers, repeating a short list and dropping excess values", (runner) => {
        const at = (value) => fixture.render(runner, "background-image: url(tile.png), url(tile.png), url(tile.png); background-repeat: no-repeat;"
            + " background-position: " + fixture.rows(horizontal) + "; " + property + ": " + value);
        const points = (offsets) => offsets.flatMap((offset, i) => fixture.place(horizontal, offset, 30 * i));
        fixture.colors(at("10px, " + far[0]), points([10, free, 10]), "short list");
        const long = at("10px, 50px, 30px, 70px");
        fixture.colors(long, [...points([10, 50, 30]), [...fixture.point(horizontal, 75), WHITE]], "long list");
    });

    suite.test(property, "refuses other forms and the keywords of other axes", (runner) => {
        const values = ["center 10px", "center " + near[0], "10px " + near[0], "10px 20px", near[0] + " " + far[0], near[0] + " 10px 20px", "auto",
            "10px,", ...foreign];
        for (const value of values) {
            const page = fixture.render(runner, SINGLE + property + ": 30px; " + property + ": " + value);
            fixture.colors(page, fixture.place(horizontal, 30), "invalid " + value);
        }
    });

    suite.test([property, "background-position", "background"], "is reset by the shorthands and overrides one axis when it is later", (runner) => {
        const at = (css) => fixture.render(runner, SINGLE + css);
        fixture.colors(at(property + ": 30px; background-position: 40px 50px"), fixture.tile(140, 150), "background-position");
        fixture.colors(at(property + ": 30px; background: url(tile.png) no-repeat"), fixture.tile(100, 100), "background");
        const placed = horizontal ? fixture.tile(110, 150) : fixture.tile(140, 110);
        fixture.colors(at("background-position: 40px 50px; " + property + ": 10px"), placed, "after background-position");
        fixture.colors(at("background: url(tile.png) 40px 50px no-repeat; " + property + ": 10px"), placed, "after background");
    });
}

suite.test(["background-position-x", "background-position-y"], "resolve start and end by the writing mode and direction", (runner) => {
    for (const [mode, direction, right, bottom] of [
        ["horizontal-tb", "rtl", true, false], ["vertical-rl", "ltr", true, false], ["vertical-rl", "rtl", true, true],
        ["vertical-lr", "ltr", false, false], ["vertical-lr", "rtl", false, true], ["sideways-lr", "ltr", false, true],
        ["sideways-lr", "rtl", false, false]
    ]) {
        const at = (x, y) => fixture.render(runner, "writing-mode: " + mode + "; direction: " + direction + "; " + SINGLE
            + "background-position-x: " + x + "; background-position-y: " + y);
        const name = mode + " " + direction;
        fixture.colors(at("x-start 10px", "y-start 5px"), fixture.tile(right ? 270 : 110, bottom ? 175 : 105), name + " start");
        fixture.colors(at("x-end", "y-end"), fixture.tile(right ? 100 : 280, bottom ? 100 : 180), name + " end");
    }
});

suite.test(["background-position-inline", "background-position-block"], "measure offsets and percentages from the start side", (runner) => {
    const at = (css) => fixture.render(runner, SINGLE + "background-position: left top; " + css);
    for (const [css, x, y] of [
        ["direction: rtl; background-position-inline: 25%", 235, 100],
        ["direction: rtl; background-position-inline: center", 190, 100],
        ["direction: rtl; background-position-inline: start 10px", 270, 100],
        ["direction: rtl; background-position-inline: end 10px", 110, 100],
        ["direction: rtl; background-position-block: 25%", 100, 120],
        ["writing-mode: vertical-rl; background-position-block: 25%", 235, 100],
        ["writing-mode: vertical-rl; background-position-block: center", 190, 100],
        ["writing-mode: vertical-rl; background-position-block: end 10px", 110, 100],
        ["writing-mode: vertical-lr; background-position-block: 10px", 110, 100],
        ["writing-mode: vertical-rl; background-position-inline: 25%", 100, 120],
        ["writing-mode: vertical-rl; direction: rtl; background-position-inline: 25%", 100, 160],
        ["writing-mode: vertical-rl; direction: rtl; background-position-inline: end 10px", 100, 110]
    ]) {
        fixture.colors(at(css), fixture.tile(x, y), css);
    }
});

for (const [mode, physical, logical, start, end, placed, moved] of [
    ["horizontal-tb", "background-position-x", "background-position-inline", "left", "end", [100, 100], [280, 100]],
    ["horizontal-tb", "background-position-y", "background-position-block", "top", "end", [100, 100], [100, 180]],
    ["vertical-rl", "background-position-y", "background-position-inline", "top", "end", [100, 100], [100, 180]],
    ["vertical-rl", "background-position-x", "background-position-block", "left", "start", [100, 100], [280, 100]]
]) {
    suite.test([physical, logical], "cascade as one logical property group in " + mode, (runner) => {
        const at = (css) => fixture.render(runner, "writing-mode: " + mode + "; " + SINGLE + "background-position: left top; " + css);
        fixture.colors(at(physical + ": " + start + "; " + logical + ": " + end), fixture.tile(...moved), "the logical one is later");
        fixture.colors(at(logical + ": " + end + "; " + physical + ": " + start), fixture.tile(...placed), "the physical one is later");
    });
}

for (const [name, css, values] of [
    ["horizontal text", "", [
        ["x-start y-end", 0, 80], ["y-end x-end", 180, 80], ["x-end", 180, 40], ["y-end", 90, 80], ["block-end", 90, 80], ["inline-end", 180, 40],
        ["block-end inline-start", 0, 80], ["inline-end block-start", 180, 0], ["inline-end center", 180, 40], ["center block-end", 90, 80],
        ["start end", 180, 0], ["end start", 0, 80], ["start start", 0, 0], ["center end", 180, 40], ["end center", 90, 80], ["x-end 10px", 180, 10],
        ["10px y-end", 10, 80], ["left y-end", 0, 80], ["top x-end", 180, 0]
    ]],
    ["right to left text", "direction: rtl; ", [
        ["x-start y-start", 180, 0], ["x-end", 0, 40], ["inline-start block-end", 180, 80], ["start end", 0, 0], ["end start", 180, 80]
    ]],
    ["vertical text", "writing-mode: vertical-rl; ", [
        ["x-start y-start", 180, 0], ["x-end y-end", 0, 80], ["block-start", 180, 40], ["inline-end", 90, 80], ["block-end inline-end", 0, 80],
        ["start end", 180, 80], ["end start", 0, 0]
    ]]
]) {
    suite.test("background-position", "takes the flow relative keywords of <position> in " + name, (runner) => {
        for (const [value, x, y] of values) {
            const page = fixture.render(runner, css + SINGLE + "background-position: " + value);
            fixture.colors(page, fixture.tile(100 + x, 100 + y), value);
        }
    });
}

suite.test("background-position", "takes an offset after each flow relative keyword", (runner) => {
    const at = (value, css = "") => fixture.render(runner, css + SINGLE + "background-position: " + value);
    for (const value of ["x-end 10px y-end 5px", "y-end 5px x-end 10px", "block-end 5px inline-end 10px", "inline-end 10px block-end 5px",
        "end 5px end 10px", "right 10px y-end 5px"]) {
        fixture.colors(at(value), fixture.tile(270, 175), value);
    }
    // The first of the two start and end keywords is the one of the block axis.
    fixture.colors(at("start 10% end 10%"), fixture.tile(262, 108), "start 10% end 10%");
    fixture.colors(at("end 10px start 20px", "writing-mode: vertical-rl; "), fixture.tile(110, 120), "vertical end 10px start 20px");
    fixture.colors(at("x-start 10px y-start 20px", "direction: rtl; "), fixture.tile(270, 120), "right to left");
});

suite.test("background-position", "refuses flow relative keywords in combinations the grammar does not have", (runner) => {
    for (const value of ["start", "end", "start 10px", "10px end", "x-start left", "x-start block-end", "block-start block-end", "inline-start 10px",
        "10px x-end", "y-end 10px", "start left", "x-start 10px top", "y-end 5px center", "x-end 1px y-end", "start 1px end",
        "x-start 10px inline-end 10px", "center 10px y-end 5px"]) {
        const page = fixture.render(runner, SINGLE + "background-position: 30px 40px; background-position: " + value);
        fixture.colors(page, fixture.tile(130, 140), "invalid " + value);
    }
});

suite.test("background", "takes the logical keywords of background-repeat and background-position", (runner) => {
    const at = (value, css = "") => fixture.render(runner, css + "background: " + value);
    fixture.colors(at("url(tile.png) repeat-inline"), [...fixture.tile(280, 100), [105, 125, WHITE]], "repeat-inline");
    fixture.colors(at("url(tile.png) repeat-block"), [...fixture.tile(100, 180), [125, 105, WHITE]], "repeat-block");
    fixture.colors(at("url(tile.png) left top repeat-block", "writing-mode: vertical-rl; "), [...fixture.tile(280, 100), [105, 125, WHITE]],
        "vertical repeat-block");
    fixture.colors(at("url(tile.png) no-repeat block-end 5px inline-end 10px"), fixture.tile(270, 175), "block-end and inline-end");
    fixture.colors(at("url(tile.png) no-repeat start end / 40px"), fixture.tile(260, 100, 40), "start end with a size");
});
