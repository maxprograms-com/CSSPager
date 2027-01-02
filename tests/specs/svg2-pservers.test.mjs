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

const RED = [1, 0, 0];
const BLUE = [0, 0, 1];
const GREEN = [0, 128 / 255, 0];
const WHITE = [1, 1, 1];
const BLACK = [0, 0, 0];
const VIOLET = [170 / 255, 136 / 255, 1];
const PEACH = [1, 221 / 255, 204 / 255];
const PLUM = [221 / 255, 160 / 255, 221 / 255];
const NS = "xmlns=\"http://www.w3.org/2000/svg\"";
const STOPS = "<stop offset=\"0\" stop-color=\"red\"/><stop offset=\"1\" stop-color=\"blue\"/>";
const USER = "gradientUnits=\"userSpaceOnUse\"";

class Servers {
    page(runner, body, attributes = "width=\"300\" height=\"200\"", files = {}) {
        const xml = "<r><svg " + NS + " " + attributes + ">" + body + "</svg></r>";
        return runner.render({ xml, files, css: "svg { display: block } @page { size: 500px 600px }" }).page();
    }

    linear(runner, attributes, stops = STOPS, shape = "width=\"100\" height=\"100\"") {
        return this.page(runner, "<linearGradient id=\"g\" " + attributes + ">" + stops + "</linearGradient>"
            + "<rect " + shape + " fill=\"url(#g)\"/>");
    }

    radial(runner, attributes, stops = STOPS, shape = "width=\"200\" height=\"200\"") {
        return this.page(runner, "<radialGradient id=\"g\" " + attributes + ">" + stops + "</radialGradient>"
            + "<rect " + shape + " fill=\"url(#g)\"/>");
    }

    pattern(runner, attributes, content, shape = "width=\"100\" height=\"100\"") {
        return this.page(runner, "<pattern id=\"p\" " + attributes + ">" + content + "</pattern>"
            + "<rect " + shape + " fill=\"url(#p)\"/>");
    }

    mix(first, second, t) {
        return first.map((value, i) => value + (second[i] - value) * t);
    }

    at(page, x, y, expected, message = "color") {
        Expect.color(page.colorAt(x, y), expected, message + " at " + x + "," + y, 0.02);
    }

    opacity(page, x, y) {
        const found = page.records.filter((record) => record.kind !== "glyph" && page.covers(record, x, y));
        assert.ok(found.length > 0, "something painted at " + x + "," + y);
        const record = found[found.length - 1];
        const mask = record.softMask ?? record.groups.map((group) => group.softMask).find((value) => value !== null);
        return record.alpha * record.groupAlpha * (mask === null || mask === undefined ? 1 : this.maskValue(page, mask, x, y));
    }

    maskValue(page, mask, x, y) {
        for (let i = mask.paints.length - 1; i >= 0; i--) {
            const paint = mask.paints[i];
            if (page.covers(paint, x, y)) {
                const color = page.colorOf(paint, x, y);
                if (color !== undefined) {
                    return mask.type === "Alpha" ? paint.alpha : color[0];
                }
            }
        }
        return 0;
    }

    alphaAt(page, x, y, expected, message = "opacity") {
        Expect.near(this.opacity(page, x, y), expected, message + " at " + x + "," + y, 0.02);
    }
}

const suite = new SpecSuite("svg2-pservers");
const servers = new Servers();

suite.test("paint servers", "are used to fill and to stroke through url references", (runner) => {
    const body = "<linearGradient id=\"g\" " + USER + " x2=\"100\">" + STOPS + "</linearGradient>"
        + "<line x1=\"0\" y1=\"20\" x2=\"100\" y2=\"20\" stroke=\"url(#g)\" stroke-width=\"10\"/>";
    const page = servers.page(runner, body);
    servers.at(page, 25, 20, servers.mix(RED, BLUE, 0.25), "stroke");
    servers.at(page, 75, 20, servers.mix(RED, BLUE, 0.75), "stroke");
});

suite.test("paint servers", "can be referenced when they or an ancestor have display none", (runner) => {
    const body = "<g style=\"display: none\"><linearGradient id=\"g\" style=\"display: none\"><stop stop-color=\"red\"/></linearGradient>"
        + "<pattern id=\"p\" width=\"1\" height=\"1\" display=\"none\"><rect width=\"40\" height=\"40\" fill=\"blue\"/></pattern></g>"
        + "<rect width=\"40\" height=\"40\" fill=\"url(#g)\"/><rect x=\"50\" width=\"40\" height=\"40\" fill=\"url(#p)\"/>";
    const page = servers.page(runner, body);
    servers.at(page, 20, 20, RED, "gradient");
    servers.at(page, 70, 20, BLUE, "pattern");
});

suite.test("paint servers", "inherit properties from their own ancestors and not from the referencing element", (runner) => {
    const body = "<g fill=\"blue\" style=\"stop-color: blue\"><g style=\"color: blue\">"
        + "<pattern id=\"p\" width=\"1\" height=\"1\"><rect width=\"40\" height=\"40\"/></pattern></g></g>"
        + "<g style=\"color: red\"><linearGradient id=\"g\"><stop stop-color=\"currentColor\"/></linearGradient></g>"
        + "<g fill=\"green\" style=\"color: green\"><rect width=\"40\" height=\"40\" fill=\"url(#p)\"/>"
        + "<rect x=\"50\" width=\"40\" height=\"40\" fill=\"url(#g)\"/></g>";
    const page = servers.page(runner, body);
    servers.at(page, 20, 20, BLUE, "pattern content");
    servers.at(page, 70, 20, RED, "currentColor of the stop");
});

suite.test(["linearGradient", "stop"], "fills the rectangle of example lingrad01", (runner) => {
    const body = "<defs><linearGradient id=\"g\"><stop offset=\"5%\" stop-color=\"#A8F\"/><stop offset=\"95%\" stop-color=\"#FDC\"/>"
        + "</linearGradient></defs><rect fill=\"url(#g)\" stroke=\"black\" stroke-width=\"2\" x=\"25\" y=\"25\" width=\"250\" height=\"150\"/>";
    const page = servers.page(runner, body, "width=\"300\" height=\"200\" viewBox=\"0 0 300 200\"");
    servers.at(page, 30, 100, VIOLET, "before the first stop");
    servers.at(page, 150, 100, servers.mix(VIOLET, PEACH, 0.5), "middle");
    servers.at(page, 87.5, 40, servers.mix(VIOLET, PEACH, (0.25 - 0.05) / 0.9), "quarter");
    servers.at(page, 270, 100, PEACH, "after the last stop");
    servers.at(page, 25, 100, BLACK, "stroke");
});

suite.test(["x1", "y1", "x2", "y2"], "default to a horizontal gradient across the bounding box", (runner) => {
    const page = servers.linear(runner, "", STOPS, "x=\"50\" y=\"20\" width=\"200\" height=\"100\"");
    servers.at(page, 100, 30, servers.mix(RED, BLUE, 0.25));
    servers.at(page, 100, 110, servers.mix(RED, BLUE, 0.25));
    servers.at(page, 200, 70, servers.mix(RED, BLUE, 0.75));
});

suite.test(["x1", "y1", "x2", "y2"], "accept numbers and percentages", (runner) => {
    for (const attributes of ["x1=\"0.25\" x2=\"0.75\"", "x1=\"25%\" x2=\"75%\""]) {
        const page = servers.linear(runner, attributes);
        servers.at(page, 10, 50, RED, attributes);
        servers.at(page, 50, 50, servers.mix(RED, BLUE, 0.5), attributes);
        servers.at(page, 90, 50, BLUE, attributes);
    }
    const page = servers.linear(runner, "x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"");
    servers.at(page, 50, 25, servers.mix(RED, BLUE, 0.25), "vertical");
});

suite.test(["x1", "x2"], "are not presentation attributes", (runner) => {
    const body = "<style>linearGradient { x1: 90px; x2: 100px }</style><linearGradient id=\"g\">" + STOPS + "</linearGradient>"
        + "<rect width=\"100\" height=\"100\" fill=\"url(#g)\"/>";
    servers.at(servers.page(runner, body), 50, 50, servers.mix(RED, BLUE, 0.5));
});

suite.test("linearGradient", "keeps the color constant on the normal of the gradient vector", (runner) => {
    const page = servers.linear(runner, USER + " x1=\"0\" y1=\"0\" x2=\"100\" y2=\"100\"");
    for (const [x, y] of [[50, 50], [80, 20], [20, 80]]) {
        servers.at(page, x, y, servers.mix(RED, BLUE, 0.5));
    }
});

suite.test("gradientUnits", "objectBoundingBox takes the normal in bounding box space", (runner) => {
    const page = servers.linear(runner, "x2=\"1\" y2=\"1\"", STOPS, "width=\"200\" height=\"100\"");
    servers.at(page, 100, 50, servers.mix(RED, BLUE, 0.5), "centre");
    servers.at(page, 150, 25, servers.mix(RED, BLUE, 0.5), "other diagonal");
    servers.at(page, 50, 75, servers.mix(RED, BLUE, 0.5), "other diagonal");
});

suite.test("gradientUnits", "userSpaceOnUse uses the user space of the referencing element", (runner) => {
    const body = "<linearGradient id=\"g\" " + USER + " x2=\"100\">" + STOPS + "</linearGradient>"
        + "<g transform=\"translate(100 0)\"><rect x=\"-50\" width=\"200\" height=\"40\" fill=\"url(#g)\"/></g>"
        + "<rect y=\"100\" width=\"50\" height=\"40\" transform=\"scale(2 1)\" fill=\"url(#g)\"/>";
    const page = servers.page(runner, body);
    servers.at(page, 125, 20, servers.mix(RED, BLUE, 0.25), "translated");
    servers.at(page, 75, 20, RED, "before the vector");
    servers.at(page, 50, 120, servers.mix(RED, BLUE, 0.25), "scaled with the element");
});

suite.test("gradientUnits", "userSpaceOnUse takes percentages of the viewport", (runner) => {
    const page = servers.linear(runner, USER + " x2=\"50%\"", STOPS, "width=\"300\" height=\"40\"");
    servers.at(page, 75, 20, servers.mix(RED, BLUE, 0.5));
    servers.at(page, 200, 20, BLUE);
    const initial = servers.linear(runner, USER, STOPS, "width=\"300\" height=\"40\"");
    servers.at(initial, 75, 20, servers.mix(RED, BLUE, 0.25), "x2 is 100%");
});

suite.test("gradientTransform", "is applied to the gradient coordinate system", (runner) => {
    const moved = servers.linear(runner, USER + " x2=\"100\" gradientTransform=\"translate(100 0)\"", STOPS, "width=\"300\" height=\"40\"");
    servers.at(moved, 125, 20, servers.mix(RED, BLUE, 0.25), "translate");
    const scaled = servers.linear(runner, USER + " x2=\"100\" gradientTransform=\"scale(2)\"", STOPS, "width=\"300\" height=\"40\"");
    servers.at(scaled, 50, 20, servers.mix(RED, BLUE, 0.25), "scale");
});

suite.test("gradientTransform", "is post-multiplied to the bounding box transform", (runner) => {
    const shifted = servers.linear(runner, "gradientTransform=\"translate(0.5 0)\"", STOPS, "width=\"200\" height=\"100\"");
    servers.at(shifted, 50, 50, RED, "half of the box is empty");
    servers.at(shifted, 150, 50, servers.mix(RED, BLUE, 0.25), "translation in box units");
    const turned = servers.linear(runner, "gradientTransform=\"rotate(90)\"", STOPS, "width=\"200\" height=\"100\"");
    servers.at(turned, 30, 25, servers.mix(RED, BLUE, 0.25), "vertical after rotation");
    servers.at(turned, 170, 25, servers.mix(RED, BLUE, 0.25), "vertical after rotation");
});

suite.test("spreadMethod", "pad repeats the terminal colors and is the initial value", (runner) => {
    for (const attributes of ["x1=\"40%\" x2=\"60%\"", "x1=\"40%\" x2=\"60%\" spreadMethod=\"pad\""]) {
        const page = servers.linear(runner, attributes);
        servers.at(page, 10, 50, RED, attributes);
        servers.at(page, 45, 50, servers.mix(RED, BLUE, 0.25), attributes);
        servers.at(page, 90, 50, BLUE, attributes);
    }
});

suite.test("spreadMethod", "reflect mirrors the gradient and repeat restarts it", (runner) => {
    const cases = [["reflect", [[35, 0.25], [65, 0.75], [85, 0.25], [15, 0.75]]], ["repeat", [[35, 0.75], [65, 0.25], [85, 0.25], [15, 0.75]]]];
    for (const [method, samples] of cases) {
        const page = servers.linear(runner, "x1=\"40%\" x2=\"60%\" spreadMethod=\"" + method + "\"");
        for (const [x, t] of samples) {
            servers.at(page, x, 50, servers.mix(RED, BLUE, t), method);
        }
    }
});

suite.test("linearGradient", "with coincident end points paints the last stop color and opacity", (runner) => {
    const stops = "<stop offset=\"0\" stop-color=\"red\"/><stop offset=\"1\" stop-color=\"blue\" stop-opacity=\"0.5\"/>";
    const page = servers.linear(runner, "x1=\"0.5\" y1=\"0.5\" x2=\"0.5\" y2=\"0.5\"", stops);
    for (const x of [5, 95]) {
        servers.at(page, x, 50, BLUE);
        servers.alphaAt(page, x, 50, 0.5);
    }
});

suite.test("stop", "offset is a number or a percentage with initial value 0", (runner) => {
    const stops = "<stop stop-color=\"red\"/><stop offset=\"50%\" stop-color=\"blue\"/><stop offset=\"1\" stop-color=\"green\"/>";
    const page = servers.linear(runner, "", stops);
    servers.at(page, 25, 50, servers.mix(RED, BLUE, 0.5));
    servers.at(page, 75, 50, servers.mix(BLUE, GREEN, 0.5));
});

suite.test("stop", "offsets outside 0 to 1 are clamped", (runner) => {
    const stops = "<stop offset=\"-1\" stop-color=\"red\"/><stop offset=\"200%\" stop-color=\"blue\"/>";
    const page = servers.linear(runner, "", stops);
    servers.at(page, 25, 50, servers.mix(RED, BLUE, 0.25));
    servers.at(page, 75, 50, servers.mix(RED, BLUE, 0.75));
});

suite.test("stop", "offset smaller than an earlier one is raised to the largest earlier offset", (runner) => {
    const stops = "<stop offset=\"0.5\" stop-color=\"red\"/><stop offset=\"0.2\" stop-color=\"blue\"/><stop offset=\"1\" stop-color=\"blue\"/>";
    const page = servers.linear(runner, "", stops);
    servers.at(page, 35, 50, RED);
    servers.at(page, 65, 50, BLUE);
});

suite.test("stop", "with equal offsets the latter controls, as in the spec example", (runner) => {
    const stops = "<stop offset=\"0\" stop-color=\"white\"/><stop offset=\"0.2\" stop-color=\"red\"/>"
        + "<stop offset=\"0.2\" stop-color=\"blue\"/><stop offset=\"1\" stop-color=\"black\"/>";
    const page = servers.linear(runner, "", stops);
    servers.at(page, 10, 50, servers.mix(WHITE, RED, 0.5));
    servers.at(page, 19.5, 50, servers.mix(WHITE, RED, 0.975));
    servers.at(page, 20.5, 50, servers.mix(BLUE, BLACK, 0.5 / 80));
    servers.at(page, 60, 50, servers.mix(BLUE, BLACK, 0.5));
});

suite.test("stop", "a gradient without stops paints as fill none", (runner) => {
    const body = "<linearGradient id=\"g\"/><radialGradient id=\"h\"/><rect width=\"40\" height=\"40\" fill=\"url(#g)\"/>"
        + "<rect x=\"50\" width=\"40\" height=\"40\" fill=\"url(#h)\"/>";
    const page = servers.page(runner, body);
    servers.at(page, 20, 20, WHITE, "linear");
    servers.at(page, 70, 20, WHITE, "radial");
});

suite.test("stop", "a gradient with one stop paints a solid color with its opacity", (runner) => {
    const stops = "<stop offset=\"0.5\" stop-color=\"red\" stop-opacity=\"0.5\"/>";
    for (const page of [servers.linear(runner, "", stops), servers.radial(runner, "", stops)]) {
        for (const x of [5, 95]) {
            servers.at(page, x, 50, RED);
            servers.alphaAt(page, x, 50, 0.5);
        }
    }
});

suite.test("stop-color", "is initially black and is not inherited", (runner) => {
    const page = servers.linear(runner, "style=\"stop-color: red\"", "<stop/>");
    servers.at(page, 50, 50, BLACK);
});

suite.test("stop-color", "accepts inherit, currentColor and a style sheet rule", (runner) => {
    const inherited = servers.linear(runner, "style=\"stop-color: red\"", "<stop style=\"stop-color: inherit\"/>");
    servers.at(inherited, 50, 50, RED, "inherit");
    const current = servers.linear(runner, "color=\"blue\"", "<stop stop-color=\"currentColor\"/>");
    servers.at(current, 50, 50, BLUE, "currentColor");
    const ruled = servers.linear(runner, "", "<style>stop { stop-color: green }</style><stop stop-color=\"red\"/>");
    servers.at(ruled, 50, 50, GREEN, "style rule over presentation attribute");
});

suite.test("stop-color", "transparent is black with no opacity and colors are not premultiplied", (runner) => {
    const stops = "<stop offset=\"0\" stop-color=\"red\"/><stop offset=\"1\" stop-color=\"transparent\"/>";
    const page = servers.linear(runner, "", stops);
    servers.at(page, 50, 50, [0.5, 0, 0]);
    servers.alphaAt(page, 50, 50, 0.5);
    servers.alphaAt(page, 25, 50, 0.75);
});

suite.test("stop-opacity", "is interpolated between stops", (runner) => {
    const stops = "<stop offset=\"0\" stop-color=\"red\"/><stop offset=\"1\" stop-color=\"red\" stop-opacity=\"0\"/>";
    const page = servers.linear(runner, "", stops);
    servers.alphaAt(page, 25, 50, 0.75);
    servers.alphaAt(page, 75, 50, 0.25);
});

suite.test("stop-opacity", "is initially 1, is not inherited, is clamped and accepts percentages", (runner) => {
    const cases = [["style=\"stop-opacity: 0.5\"", "", 1], ["", "stop-opacity=\"2\"", 1], ["", "stop-opacity=\"25%\"", 0.25]];
    for (const [gradient, stop, expected] of cases) {
        const page = servers.linear(runner, gradient, "<stop stop-color=\"red\" " + stop + "/>");
        servers.alphaAt(page, 50, 50, expected, gradient + stop);
    }
    const hidden = servers.linear(runner, "", "<stop stop-color=\"red\" stop-opacity=\"-1\"/>");
    if (hidden.records.some((record) => record.kind !== "glyph" && hidden.covers(record, 50, 50))) {
        servers.alphaAt(hidden, 50, 50, 0, "negative value is clamped to 0");
    }
});

suite.test("stop-opacity", "multiplies the alpha of stop-color", (runner) => {
    const page = servers.linear(runner, "", "<stop stop-color=\"rgba(255, 0, 0, 0.5)\" stop-opacity=\"0.5\"/>");
    servers.alphaAt(page, 50, 50, 0.25);
});

suite.test(["radialGradient", "stop"], "fills the rectangle of example radgrad01", (runner) => {
    const body = "<defs><radialGradient id=\"g\" " + USER + " cx=\"150\" cy=\"100\" r=\"100\">"
        + "<stop offset=\"0%\" stop-color=\"#A8F\"/><stop offset=\"50%\" stop-color=\"#FDC\"/><stop offset=\"100%\" stop-color=\"#A8F\"/>"
        + "</radialGradient></defs><rect x=\"25\" y=\"25\" width=\"250\" height=\"150\" fill=\"url(#g)\"/>";
    const page = servers.page(runner, body);
    servers.at(page, 150, 100, VIOLET, "focal point");
    servers.at(page, 175, 100, servers.mix(VIOLET, PEACH, 0.5));
    servers.at(page, 200, 100, PEACH);
    servers.at(page, 150, 50, PEACH);
    servers.at(page, 250, 100, VIOLET, "perimeter");
    servers.at(page, 270, 100, VIOLET, "outside the end circle");
});

suite.test(["cx", "cy", "r"], "default to 50% of the bounding box", (runner) => {
    const page = servers.radial(runner, "");
    servers.at(page, 100, 100, RED);
    servers.at(page, 150, 100, servers.mix(RED, BLUE, 0.5));
    servers.at(page, 100, 25, servers.mix(RED, BLUE, 0.75));
    servers.at(page, 5, 5, BLUE);
});

suite.test(["cx", "cy", "r"], "are not presentation attributes", (runner) => {
    const body = "<style>radialGradient { r: 10px; cx: 0; cy: 0 }</style><radialGradient id=\"g\">" + STOPS + "</radialGradient>"
        + "<rect width=\"200\" height=\"200\" fill=\"url(#g)\"/>";
    servers.at(servers.page(runner, body), 150, 100, servers.mix(RED, BLUE, 0.5));
});

suite.test("gradientUnits", "of a radial gradient in box units gives elliptical rings on a non-square box", (runner) => {
    const page = servers.radial(runner, "", STOPS, "width=\"200\" height=\"100\"");
    servers.at(page, 150, 50, servers.mix(RED, BLUE, 0.5), "horizontal");
    servers.at(page, 100, 75, servers.mix(RED, BLUE, 0.5), "vertical");
});

suite.test("gradientUnits", "userSpaceOnUse takes radial percentages of the viewport", (runner) => {
    const body = "<radialGradient id=\"g\" " + USER + ">" + STOPS + "</radialGradient>"
        + "<rect width=\"40\" height=\"200\" x=\"80\" fill=\"url(#g)\"/>";
    const page = servers.page(runner, body, "width=\"200\" height=\"200\"");
    servers.at(page, 100, 100, RED);
    servers.at(page, 100, 150, servers.mix(RED, BLUE, 0.5));
    servers.at(page, 100, 199, servers.mix(RED, BLUE, 0.99));
});

suite.test(["gradientTransform", "radialGradient"], "moves and scales the circles", (runner) => {
    const page = servers.radial(runner, USER + " cx=\"0\" cy=\"0\" fx=\"0\" fy=\"0\" r=\"50\" "
        + "gradientTransform=\"translate(100 100) scale(2 1)\"");
    servers.at(page, 150, 100, servers.mix(RED, BLUE, 0.5));
    servers.at(page, 100, 125, servers.mix(RED, BLUE, 0.5));
});

suite.test(["fx", "fy"], "set the point where the first stop is", (runner) => {
    const page = servers.radial(runner, USER + " cx=\"100\" cy=\"100\" r=\"100\" fx=\"50\" fy=\"100\"");
    servers.at(page, 50, 100, RED, "focal point");
    servers.at(page, 125, 100, servers.mix(RED, BLUE, 0.5), "towards the far side");
    servers.at(page, 25, 100, servers.mix(RED, BLUE, 0.5), "towards the near side");
});

suite.test(["fx", "fy"], "have the initial value 50%", (runner) => {
    const page = servers.radial(runner, "cx=\"25%\" r=\"75%\"");
    servers.at(page, 100, 100, RED, "focal point stays at the middle of the box");
});

suite.test("fr", "maps the first stop to the perimeter of the start circle", (runner) => {
    const page = servers.radial(runner, USER + " cx=\"100\" cy=\"100\" fx=\"100\" fy=\"100\" r=\"100\" fr=\"50\"");
    servers.at(page, 100, 100, RED, "inside the start circle");
    servers.at(page, 140, 100, RED, "inside the start circle");
    servers.at(page, 175, 100, servers.mix(RED, BLUE, 0.5));
});

suite.test("fr", "is initially 0%", (runner) => {
    const page = servers.radial(runner, "");
    servers.at(page, 125, 100, servers.mix(RED, BLUE, 0.25));
});

suite.test("radialGradient", "with the focal point outside the end circle paints a cone", (runner) => {
    const page = servers.radial(runner, USER + " cx=\"150\" cy=\"100\" r=\"50\" fx=\"25\" fy=\"100\"");
    servers.at(page, 60, 100, servers.mix(RED, BLUE, 7 / 15), "inside the cone");
    servers.at(page, 150, 100, BLUE, "inside the cone");
    servers.at(page, 25, 20, WHITE, "outside the cone");
    servers.at(page, 5, 100, WHITE, "behind the apex");
});

suite.test("radialGradient", "draws nothing when the start circle fully overlaps the end circle", (runner) => {
    const page = servers.radial(runner, USER + " cx=\"100\" cy=\"100\" fx=\"100\" fy=\"100\" r=\"50\" fr=\"150\"");
    for (const [x, y] of [[100, 100], [130, 100], [190, 190]]) {
        servers.at(page, x, y, WHITE);
    }
});

suite.test("radialGradient", "with repeat and the focal point on the circle paints the average color", (runner) => {
    const page = servers.radial(runner, USER + " cx=\"100\" cy=\"100\" r=\"50\" fx=\"150\" fy=\"100\" spreadMethod=\"repeat\"");
    for (const [x, y] of [[100, 100], [70, 90], [40, 40]]) {
        servers.at(page, x, y, servers.mix(RED, BLUE, 0.5));
    }
});

suite.test(["spreadMethod", "radialGradient"], "pads, reflects or repeats the rings", (runner) => {
    const cases = [["pad", 1, 1], ["reflect", 0.75, 0.25], ["repeat", 0.25, 0.75]];
    for (const [method, first, second] of cases) {
        const page = servers.radial(runner, USER + " cx=\"100\" cy=\"100\" fx=\"100\" fy=\"100\" r=\"40\" spreadMethod=\"" + method + "\"");
        servers.at(page, 150, 100, servers.mix(RED, BLUE, first), method);
        servers.at(page, 170, 100, servers.mix(RED, BLUE, second), method);
    }
});

suite.test(["r", "fr"], "negative values are errors that leave the rest of the document rendered", (runner) => {
    for (const attribute of ["r=\"-1\"", "fr=\"-1\""]) {
        const body = "<radialGradient id=\"g\" " + attribute + ">" + STOPS + "</radialGradient>"
            + "<rect width=\"40\" height=\"40\" fill=\"url(#g)\"/><rect x=\"50\" width=\"40\" height=\"40\" fill=\"green\"/>";
        servers.at(servers.page(runner, body), 70, 20, GREEN, attribute);
    }
});

suite.test("href", "takes attributes and stops from a template gradient", (runner) => {
    const body = "<linearGradient id=\"t\" " + USER + " x1=\"40\" x2=\"60\" spreadMethod=\"repeat\" "
        + "gradientTransform=\"translate(20 0)\">" + STOPS + "</linearGradient><linearGradient id=\"g\" href=\"#t\"/>"
        + "<rect width=\"200\" height=\"40\" fill=\"url(#g)\"/>";
    const page = servers.page(runner, body);
    servers.at(page, 65, 20, servers.mix(RED, BLUE, 0.25), "every attribute is copied");
    servers.at(page, 105, 20, servers.mix(RED, BLUE, 0.25), "repeat is copied");
});

suite.test("href", "takes only the attributes that the element does not specify", (runner) => {
    const body = "<linearGradient id=\"t\" x2=\"0\" y2=\"1\" spreadMethod=\"repeat\">" + STOPS + "</linearGradient>"
        + "<linearGradient id=\"g\" href=\"#t\" x2=\"1\" y2=\"0\"/><rect width=\"100\" height=\"100\" fill=\"url(#g)\"/>";
    const page = servers.page(runner, body);
    servers.at(page, 25, 80, servers.mix(RED, BLUE, 0.25));
});

suite.test("href", "is followed to any depth", (runner) => {
    const body = "<linearGradient id=\"a\">" + STOPS + "</linearGradient><linearGradient id=\"b\" href=\"#a\" x2=\"0\" y2=\"1\"/>"
        + "<linearGradient id=\"c\" href=\"#b\"/><linearGradient id=\"g\" href=\"#c\"/>"
        + "<rect width=\"100\" height=\"100\" fill=\"url(#g)\"/>";
    servers.at(servers.page(runner, body), 50, 25, servers.mix(RED, BLUE, 0.25));
});

suite.test("href", "content is cloned only when the element has nothing but descriptive elements", (runner) => {
    const template = "<linearGradient id=\"t\"><stop stop-color=\"red\"/></linearGradient>";
    const body = template + "<linearGradient id=\"g\" href=\"#t\"><title>a</title><desc>b</desc><metadata>c</metadata></linearGradient>"
        + "<linearGradient id=\"h\" href=\"#t\"><stop stop-color=\"blue\"/></linearGradient>"
        + "<rect width=\"40\" height=\"40\" fill=\"url(#g)\"/><rect x=\"50\" width=\"40\" height=\"40\" fill=\"url(#h)\"/>";
    const page = servers.page(runner, body);
    servers.at(page, 20, 20, RED, "cloned");
    servers.at(page, 70, 20, BLUE, "own stops");
});

suite.test("href", "cloned content inherits its styles from the host element", (runner) => {
    const body = "<linearGradient id=\"t\" style=\"stop-color: red; color: red\"><stop style=\"stop-color: inherit\"/></linearGradient>"
        + "<linearGradient id=\"g\" href=\"#t\" style=\"stop-color: blue\"/><rect width=\"40\" height=\"40\" fill=\"url(#g)\"/>"
        + "<linearGradient id=\"u\" color=\"red\"><stop stop-color=\"currentColor\"/></linearGradient>"
        + "<linearGradient id=\"h\" href=\"#u\" color=\"green\"/><rect x=\"50\" width=\"40\" height=\"40\" fill=\"url(#h)\"/>";
    const page = servers.page(runner, body);
    servers.at(page, 20, 20, BLUE, "inherit");
    servers.at(page, 70, 20, GREEN, "currentColor");
});

suite.test("href", "between linear and radial gradients shares stops and common attributes", (runner) => {
    const body = "<linearGradient id=\"l\" " + USER + " x2=\"10\" spreadMethod=\"repeat\">" + STOPS + "</linearGradient>"
        + "<radialGradient id=\"g\" href=\"#l\" cx=\"100\" cy=\"100\" fx=\"100\" fy=\"100\" r=\"40\"/>"
        + "<rect width=\"200\" height=\"200\" fill=\"url(#g)\"/>"
        + "<radialGradient id=\"q\" r=\"0.1\"><stop offset=\"0\" stop-color=\"red\"/><stop offset=\"1\" stop-color=\"blue\"/></radialGradient>"
        + "<linearGradient id=\"h\" href=\"#q\"/><rect x=\"200\" width=\"100\" height=\"100\" fill=\"url(#h)\"/>";
    const page = servers.page(runner, body);
    servers.at(page, 110, 100, servers.mix(RED, BLUE, 0.25), "units copied from a linear gradient");
    servers.at(page, 150, 100, servers.mix(RED, BLUE, 0.25), "spread method copied");
    servers.at(page, 225, 50, servers.mix(RED, BLUE, 0.25), "stops copied from a radial gradient");
});

suite.test(["href", "radialGradient"], "copies the circles of a radial template", (runner) => {
    const body = "<radialGradient id=\"t\" " + USER + " cx=\"100\" cy=\"100\" r=\"100\" fx=\"50\" fy=\"100\" fr=\"10\">" + STOPS
        + "</radialGradient><radialGradient id=\"g\" href=\"#t\"/><rect width=\"200\" height=\"200\" fill=\"url(#g)\"/>";
    const page = servers.page(runner, body);
    servers.at(page, 55, 100, RED, "inside the inherited start circle");
    servers.at(page, 130, 100, servers.mix(RED, BLUE, 0.5), "halfway between the circles");
});

suite.test("href", "accepts the deprecated xlink:href and gives precedence to href", (runner) => {
    const xlink = "xmlns:xlink=\"http://www.w3.org/1999/xlink\"";
    const body = "<linearGradient id=\"a\"><stop stop-color=\"red\"/></linearGradient>"
        + "<linearGradient id=\"b\"><stop stop-color=\"blue\"/></linearGradient>"
        + "<linearGradient id=\"g\" xlink:href=\"#a\"/><linearGradient id=\"h\" xlink:href=\"#a\" href=\"#b\"/>"
        + "<rect width=\"40\" height=\"40\" fill=\"url(#g)\"/><rect x=\"50\" width=\"40\" height=\"40\" fill=\"url(#h)\"/>";
    const page = servers.page(runner, body, "width=\"300\" height=\"200\" " + xlink);
    servers.at(page, 20, 20, RED, "xlink:href");
    servers.at(page, 70, 20, BLUE, "href wins");
});

suite.test("href", "can reference a template in another file", (runner) => {
    const library = "<svg " + NS + "><linearGradient id=\"t\"><stop stop-color=\"red\"/></linearGradient>"
        + "<pattern id=\"q\" width=\"1\" height=\"1\"><rect width=\"100\" height=\"100\" fill=\"blue\"/></pattern></svg>";
    const body = "<linearGradient id=\"g\" href=\"lib.svg#t\"/><pattern id=\"p\" href=\"lib.svg#q\"/>"
        + "<rect width=\"40\" height=\"40\" fill=\"url(#g)\"/><rect x=\"50\" width=\"40\" height=\"40\" fill=\"url(#p)\"/>";
    const page = servers.page(runner, body, "width=\"300\" height=\"200\"", { "lib.svg": library });
    servers.at(page, 20, 20, RED, "gradient");
    servers.at(page, 70, 20, BLUE, "pattern");
});

suite.test("href", "to an element of the wrong type or to itself is not a template", (runner) => {
    const body = "<rect id=\"r\" width=\"0\" height=\"0\"/><pattern id=\"p\" width=\"1\" height=\"1\"/>"
        + "<linearGradient id=\"a\" href=\"#r\"><stop stop-color=\"red\"/></linearGradient>"
        + "<linearGradient id=\"b\" href=\"#p\"><stop stop-color=\"blue\"/></linearGradient>"
        + "<linearGradient id=\"c\" href=\"#c\"><stop stop-color=\"green\"/></linearGradient>"
        + "<rect width=\"40\" height=\"40\" fill=\"url(#a)\"/><rect x=\"50\" width=\"40\" height=\"40\" fill=\"url(#b)\"/>"
        + "<rect x=\"100\" width=\"40\" height=\"40\" fill=\"url(#c)\"/>";
    const page = servers.page(runner, body);
    servers.at(page, 20, 20, RED, "rect");
    servers.at(page, 70, 20, BLUE, "pattern");
    servers.at(page, 120, 20, GREEN, "itself");
});

suite.test("pattern", "places the content of the spec example relative to the tile origin", (runner) => {
    const page = servers.pattern(runner, "patternUnits=\"userSpaceOnUse\" x=\"10\" y=\"10\" width=\"20\" height=\"20\"",
        "<rect x=\"5\" y=\"5\" width=\"10\" height=\"10\" fill=\"red\"/>");
    for (const [x, y] of [[20, 20], [40, 20], [20, 60], [2, 2]]) {
        servers.at(page, x, y, RED, "tile");
    }
    for (const [x, y] of [[12, 12], [30, 20], [20, 30]]) {
        servers.at(page, x, y, WHITE, "gap");
    }
});

suite.test("pattern", "draws the triangles of example pattern01 clipped to the tile", (runner) => {
    const body = "<defs><pattern id=\"p\" patternUnits=\"userSpaceOnUse\" x=\"0\" y=\"0\" width=\"50\" height=\"50\" viewBox=\"0 0 10 10\">"
        + "<path d=\"M 0 0 L 7 0 L 3.5 7 z\" fill=\"plum\" stroke=\"blue\"/></pattern></defs>"
        + "<ellipse fill=\"url(#p)\" stroke=\"black\" stroke-width=\"2\" cx=\"150\" cy=\"100\" rx=\"125\" ry=\"75\"/>";
    const page = servers.page(runner, body, "width=\"300\" height=\"200\" viewBox=\"0 0 300 200\"");
    servers.at(page, 117, 108, PLUM, "triangle");
    servers.at(page, 145, 140, WHITE, "between triangles");
    servers.at(page, 117, 101, BLUE, "stroke inside the tile");
    servers.at(page, 117, 98, WHITE, "stroke clipped above the tile");
});

suite.test("pattern", "clips its content to the tile", (runner) => {
    const page = servers.pattern(runner, "patternUnits=\"userSpaceOnUse\" width=\"40\" height=\"40\"",
        "<rect x=\"-10\" y=\"-10\" width=\"20\" height=\"20\" fill=\"red\"/>");
    servers.at(page, 5, 5, RED, "inside");
    servers.at(page, 35, 35, WHITE, "the part outside the previous tile is not shown");
});

suite.test("patternUnits", "objectBoundingBox is the initial value", (runner) => {
    const content = "<rect width=\"10\" height=\"10\" fill=\"red\"/>";
    for (const attributes of ["width=\"0.5\" height=\"0.5\"", "width=\"50%\" height=\"50%\""]) {
        const page = servers.pattern(runner, attributes, content, "x=\"20\" y=\"20\" width=\"100\" height=\"60\"");
        servers.at(page, 25, 25, RED, attributes);
        servers.at(page, 75, 25, RED, attributes);
        servers.at(page, 25, 55, RED, attributes);
        servers.at(page, 45, 25, WHITE, attributes);
    }
});

suite.test(["patternUnits", "x", "y"], "offset the tiles from the bounding box", (runner) => {
    const page = servers.pattern(runner, "x=\"0.25\" y=\"0.25\" width=\"0.5\" height=\"0.5\"",
        "<rect width=\"10\" height=\"10\" fill=\"red\"/>", "x=\"100\" width=\"100\" height=\"100\"");
    servers.at(page, 130, 30, RED);
    servers.at(page, 180, 80, RED);
    servers.at(page, 105, 5, WHITE);
});

suite.test("patternUnits", "userSpaceOnUse takes percentages of the viewport", (runner) => {
    const page = servers.pattern(runner, "patternUnits=\"userSpaceOnUse\" width=\"10%\" height=\"25%\"",
        "<rect width=\"10\" height=\"10\" fill=\"red\"/>", "width=\"300\" height=\"200\"");
    servers.at(page, 5, 5, RED);
    servers.at(page, 35, 55, RED);
    servers.at(page, 25, 5, WHITE);
});

suite.test("patternContentUnits", "userSpaceOnUse is the initial value", (runner) => {
    const page = servers.pattern(runner, "width=\"1\" height=\"1\"", "<rect width=\"25\" height=\"25\" fill=\"red\"/>");
    servers.at(page, 20, 20, RED);
    servers.at(page, 30, 30, WHITE);
});

suite.test("patternContentUnits", "objectBoundingBox scales the content to the box", (runner) => {
    const page = servers.pattern(runner, "width=\"1\" height=\"1\" patternContentUnits=\"objectBoundingBox\"",
        "<rect width=\"0.25\" height=\"0.5\" fill=\"red\"/>", "width=\"200\" height=\"100\"");
    servers.at(page, 40, 40, RED);
    servers.at(page, 60, 40, WHITE);
    servers.at(page, 40, 60, WHITE);
});

suite.test(["patternContentUnits", "viewBox"], "has no effect when a viewBox is specified", (runner) => {
    const page = servers.pattern(runner, "width=\"0.5\" height=\"0.5\" viewBox=\"0 0 10 10\" patternContentUnits=\"objectBoundingBox\"",
        "<rect width=\"5\" height=\"5\" fill=\"red\"/>");
    servers.at(page, 20, 20, RED);
    servers.at(page, 30, 30, WHITE);
});

suite.test(["viewBox", "preserveAspectRatio"], "fit the pattern content into the tile", (runner) => {
    const content = "<rect width=\"10\" height=\"10\" fill=\"red\"/>";
    const size = "patternUnits=\"userSpaceOnUse\" width=\"100\" height=\"50\" viewBox=\"0 0 10 10\"";
    const meet = servers.pattern(runner, size, content);
    servers.at(meet, 50, 25, RED, "centred");
    servers.at(meet, 10, 25, WHITE, "beside the content");
    const none = servers.pattern(runner, size + " preserveAspectRatio=\"none\"", content);
    servers.at(none, 10, 25, RED, "stretched");
    const start = servers.pattern(runner, size + " preserveAspectRatio=\"xMinYMin meet\"", content);
    servers.at(start, 10, 25, RED, "aligned at the start");
    servers.at(start, 75, 25, WHITE, "aligned at the start");
});

suite.test("patternTransform", "transforms the tiles and their content", (runner) => {
    const content = "<rect width=\"10\" height=\"10\" fill=\"red\"/>";
    const size = "patternUnits=\"userSpaceOnUse\" width=\"20\" height=\"20\" patternTransform=";
    const scaled = servers.pattern(runner, size + "\"scale(2)\"", content);
    servers.at(scaled, 15, 15, RED, "scale");
    servers.at(scaled, 30, 15, WHITE, "scale");
    servers.at(scaled, 55, 15, RED, "scale, second tile");
    const moved = servers.pattern(runner, size + "\"translate(5 0)\"", content);
    servers.at(moved, 12, 5, RED, "translate");
    servers.at(moved, 2, 5, WHITE, "translate");
    const turned = servers.pattern(runner, size + "\"rotate(45)\"", content);
    servers.at(turned, 28.3, 7, RED, "rotate");
    servers.at(turned, 28.3, 21, WHITE, "rotate");
});

suite.test(["width", "height"], "of zero, or not specified, paint nothing", (runner) => {
    const content = "<rect width=\"10\" height=\"10\" fill=\"red\"/>";
    for (const attributes of ["", "width=\"0\" height=\"1\"", "width=\"1\" height=\"0\"", "width=\"1\""]) {
        const page = servers.pattern(runner, attributes, content);
        servers.at(page, 5, 5, WHITE, "attributes " + attributes);
    }
});

suite.test(["width", "height"], "negative values are errors that leave the rest of the document rendered", (runner) => {
    for (const attributes of ["width=\"-1\" height=\"1\"", "width=\"1\" height=\"-1\""]) {
        const body = "<pattern id=\"p\" " + attributes + "><rect width=\"10\" height=\"10\" fill=\"red\"/></pattern>"
            + "<rect width=\"40\" height=\"40\" fill=\"url(#p)\"/><rect x=\"50\" width=\"40\" height=\"40\" fill=\"green\"/>";
        servers.at(servers.page(runner, body), 70, 20, GREEN, attributes);
    }
});

suite.test(["pattern", "href"], "copies the attributes and content of a template pattern", (runner) => {
    const body = "<pattern id=\"t\" patternUnits=\"userSpaceOnUse\" x=\"10\" y=\"10\" width=\"20\" height=\"20\" viewBox=\"0 0 10 10\" "
        + "preserveAspectRatio=\"none\" patternTransform=\"translate(2 0)\"><rect width=\"5\" height=\"5\" fill=\"red\"/></pattern>"
        + "<pattern id=\"m\" href=\"#t\"/><pattern id=\"p\" href=\"#m\"/><rect width=\"100\" height=\"100\" fill=\"url(#p)\"/>";
    const page = servers.page(runner, body);
    servers.at(page, 17, 15, RED, "first tile");
    servers.at(page, 37, 35, RED, "next tile");
    servers.at(page, 27, 15, WHITE, "gap");
    servers.at(page, 11, 15, WHITE, "moved by the transform");
});

suite.test(["pattern", "href"], "keeps its own attributes and content over those of the template", (runner) => {
    const body = "<pattern id=\"t\" patternUnits=\"userSpaceOnUse\" width=\"20\" height=\"20\">"
        + "<rect width=\"10\" height=\"10\" fill=\"red\"/></pattern>"
        + "<pattern id=\"p\" href=\"#t\" width=\"40\"><rect width=\"10\" height=\"10\" fill=\"blue\"/></pattern>"
        + "<rect width=\"100\" height=\"100\" fill=\"url(#p)\"/>";
    const page = servers.page(runner, body);
    servers.at(page, 5, 5, BLUE, "own content");
    servers.at(page, 45, 25, BLUE, "own width and inherited height");
    servers.at(page, 25, 5, WHITE, "own width");
});

suite.test("pattern", "can contain shapes, text, images, use and gradients", (runner) => {
    const body = "<defs><rect id=\"b\" y=\"20\" width=\"10\" height=\"10\" fill=\"blue\"/>"
        + "<linearGradient id=\"g\"><stop stop-color=\"green\"/></linearGradient></defs>"
        + "<pattern id=\"p\" patternUnits=\"userSpaceOnUse\" width=\"100\" height=\"100\">"
        + "<circle cx=\"10\" cy=\"10\" r=\"5\" fill=\"red\"/><use href=\"#b\"/>"
        + "<rect x=\"20\" width=\"10\" height=\"10\" fill=\"url(#g)\"/>"
        + "<text y=\"60\" font-family=\"Mono\" font-size=\"20\" fill=\"red\">A</text></pattern>"
        + "<rect width=\"100\" height=\"100\" fill=\"url(#p)\"/>";
    const page = servers.page(runner, body);
    servers.at(page, 10, 10, RED, "circle");
    servers.at(page, 5, 25, BLUE, "use");
    servers.at(page, 25, 5, GREEN, "gradient");
    const fill = page.records.find((record) => record.kind === "fill" && record.color.pattern !== undefined);
    assert.ok(fill.color.pattern.paints.some((paint) => paint.kind === "glyph" && paint.text === "A"), "text in the pattern");
});
