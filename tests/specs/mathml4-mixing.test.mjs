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
import { ContentProbe } from "../support/ContentProbe.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const suite = new SpecSuite("mathml4-mixing");
const probe = new ContentProbe();

const CI = (text, attributes = "") => "<ci" + attributes + ">" + text + "</ci>";
const CN = (text) => "<cn>" + text + "</cn>";
const APPLY = (name, ...parts) => "<apply><" + name + "/>" + parts.join("") + "</apply>";
const MI = (text, attributes = "") => "<mi" + attributes + ">" + text + "</mi>";
const MN = (text, attributes = "") => "<mn" + attributes + ">" + text + "</mn>";
const MO = (text, attributes = "") => "<mo" + attributes + ">" + text + "</mo>";
const ROW = (...parts) => "<mrow>" + parts.join("") + "</mrow>";
const PAREN = (...parts) => ROW(MO("("), ...parts, MO(")"));
const SUB = "<msub>" + MI("v") + MN("1") + "</msub>";
const SEMANTICS = (...parts) => "<semantics>" + parts.join("") + "</semantics>";
const XML = (encoding, content) => "<annotation-xml encoding=\"" + encoding + "\">" + content + "</annotation-xml>";
const SINE = ROW(ROW(MI("sin"), MO("\u2061"), PAREN(MI("x"))), MO("+"), MN("5"));
const CONTENT = APPLY("plus", APPLY("sin", CI("x")), CN("5"));
const OPENMATH = "<OMA xmlns=\"http://www.openmath.org/OpenMath\"><OMS cd=\"arith1\" name=\"plus\"/><OMA><OMS cd=\"transc1\" name=\"sin\"/><OMV name=\"x\"/></OMA><OMI>5</OMI></OMA>";

suite.test("5", "intent and arg do not change what is drawn", (runner) => {
    const power = (outer, base, script) => "<msup" + outer + ">" + MI("x", base) + MI("n", script) + "</msup>";
    const table = (outer, inner) => "<mrow" + outer + ">" + MO("(") + "<mtable" + inner + "><mtr><mtd>" + MN("1") + "</mtd><mtd>" + MN("0") + "</mtd></mtr></mtable>" + MO(")") + "</mrow>";
    probe.compare(runner, [
        ["a concept with references", power(" intent=\"power($base,$exp)\"", " arg=\"base\"", " arg=\"exp\""), power("", "", "")],
        ["a literal", power(" intent=\"_x-new\"", "", ""), power("", "", "")],
        ["properties of a table", table(" intent=\"$m\"", " arg=\"m\" intent=\":matrix\""), table("", "")],
        ["a silent function", "<mrow intent=\"list :silent ($x,$y)\">" + MI("x", " arg=\"x\"") + MI("y", " arg=\"y\"") + "</mrow>", ROW(MI("x"), MI("y"))]
    ]);
});

suite.test("5.6.1", "an intent with an error is ignored, and so is a reference to nothing", (runner) => {
    const row = (attributes) => "<mrow" + attributes + ">" + MI("x") + MO("+") + MN("1") + "</mrow>";
    probe.compare(runner, ["power(", "$", "(,)", "f($nothing)", ""].map((value) => ["intent=\"" + value + "\"", row(" intent=\"" + value + "\""), row("")]));
});

suite.test(["6.2", "6.5.1"], "semantics is drawn as its first child, or as a presentation that annotates content", (runner) => {
    const others = "<annotation encoding=\"application/x-maple\">sin(x) + 5</annotation><annotation encoding=\"application/x-tex\">\\sin x + 5</annotation>"
        + XML("application/openmath+xml", OPENMATH);
    const direct = ROW(ROW(MI("sin"), MO("\u2061"), MI("x")), MO("+"), MN("5"));
    probe.compare(runner, [
        ["MathML-Presentation", SEMANTICS(CONTENT, XML("MathML-Presentation", SINE), others), SINE, direct],
        ["the media type", SEMANTICS(CONTENT, XML("application/mathml-presentation+xml", SINE), others), SINE, direct],
        ["no presentation", SEMANTICS(CONTENT, others), direct],
        ["no annotations", SEMANTICS(SINE), SINE]
    ]);
});

suite.test(["6.3", "6.5.1"], "content that annotates a presentation is not drawn", (runner) => {
    const product = ROW(ROW(MI("a"), PAREN(ROW(MI("x"), MO("+"), MN("5")))));
    const annotation = (encoding, content) => "<annotation-xml cd=\"mathmlkeys\" name=\"contentequiv\" encoding=\"" + encoding + "\">" + content + "</annotation-xml>";
    probe.compare(runner, [
        ["the example", SEMANTICS(product, annotation("MathML-Content", "<apply>" + CI("a") + APPLY("plus", CI("x"), CN("5")) + "</apply>")), product],
        ["the media type", SEMANTICS(SINE, annotation("application/mathml-content+xml", CONTENT)), SINE],
        ["inside a larger formula", "<msqrt>" + SEMANTICS(SINE, annotation("MathML-Content", CONTENT)) + "</msqrt>", "<msqrt>" + SINE + "</msqrt>"]
    ]);
});

suite.test(["6.4", "6.6.2", "7.3.3"], "annotations with src are not drawn, and a file that is missing is no problem", (runner) => {
    const fraction = "<mfrac>" + MI("a") + ROW(MI("a"), MO("+"), MI("b")) + "</mfrac>";
    probe.compare(runner, [["the example", SEMANTICS(fraction, "<annotation encoding=\"image/png\" src=\"333/formula56.png\"/>",
        "<annotation encoding=\"application/x-maple\" src=\"333/formula56.ms\"/>", "<annotation-xml encoding=\"MathML-Content\" src=\"333/formula56.mml\"/>"), fraction]]);
});

suite.test(["6.6.1", "6.7.2", "6.7.3"], "text and elements of other vocabularies in an annotation are not drawn", (runner) => {
    const sum = (first) => first + MO("+") + MI("b");
    const html = "<html xmlns=\"http://www.w3.org/1999/xhtml\"><head><title>E</title></head><body><p>The base of the natural logarithms.</p></body></html>";
    probe.compare(runner, [
        ["HTML", sum(SEMANTICS(MI("a"), XML("application/xhtml+xml", html))), sum(MI("a"))],
        ["an element without a namespace of its own", sum(SEMANTICS(MI("a"), XML("text/html", "<span>xxx</span>"))), sum(MI("a"))],
        ["no encoding", sum(SEMANTICS(MI("a"), "<annotation-xml><span>xxx</span></annotation-xml>")), sum(MI("a"))],
        ["a CDATA section", sum(SEMANTICS(MI("a"), "<annotation encoding=\"application/x-tex\"><![CDATA[a & b < c]]></annotation>")), sum(MI("a"))]
    ]);
});

suite.test("6.8.1", "characters and presentation elements mixed in a token are a row", (runner) => {
    probe.compare(runner, [
        ["ci", CI("A" + SUB + "B"), ROW(MI("A"), SUB, MI("B"))],
        ["cn", CN("3" + SUB + "4"), ROW(MN("3"), SUB, MN("4"))],
        ["csymbol", "<csymbol>A" + SUB + "B</csymbol>", ROW(MI("A"), SUB, MI("B"))],
        ["several elements", CI(SUB + MO("+") + MI("w")), ROW(SUB, MO("+"), MI("w"))]
    ]);
});

suite.test("6.8.1", "semantics puts a presentation in a content expression", (runner) => {
    const hat = "<mover>" + MI("x") + MO("^") + "</mover>";
    const wrapped = SEMANTICS(hat, XML("MathML-Content", CI("x")));
    probe.compare(runner, [
        ["an operand", APPLY("plus", wrapped, CN("1")), ROW(hat, MO("+"), MN("1"))],
        ["the argument of a function", APPLY("sin", wrapped), ROW(MI("sin"), MO("\u2061"), hat), ROW(MI("sin"), MO("\u2061"), PAREN(hat))]
    ]);
});

suite.test("6.8.2", "content inside a presentation is drawn as its presentation in the same place", (runner) => {
    const content = APPLY("plus", CI("x"), CN("1"));
    const shown = ROW(MI("x"), MO("+"), MN("1"));
    const places = [["msqrt", (part) => "<msqrt>" + part + "</msqrt>"], ["numerator", (part) => "<mfrac>" + part + MN("2") + "</mfrac>"],
        ["superscript", (part) => "<msup>" + MI("e") + part + "</msup>"], ["cell", (part) => "<mtable><mtr><mtd>" + part + "</mtd><mtd>" + MN("2") + "</mtd></mtr></mtable>"],
        ["row", (part) => ROW(MI("y"), MO("="), part)]];
    probe.compare(runner, places.map(([title, place]) => [title, place(content), place(shown)]));
});

suite.test(["6.9.1", "6.9.2"], "parallel markup is drawn once, and its cross-references change nothing", (runner) => {
    const boolean = (name) => {
        const id = (value) => name === undefined ? "" : " " + name + "=\"" + value + "\"";
        const group = (number, first, second) => "<mrow" + id("E." + number) + ">" + MO("(", id("E." + number + ".1")) + MI(first, id("E." + number + ".2")) + MO("+", id("E." + number + ".3"))
            + MI(second, id("E." + number + ".4")) + MO(")", id("E." + number + ".5")) + "</mrow>";
        return "<mrow" + id("E") + ">" + group(1, "a", "b") + MO("\u2062", id("E.2")) + group(3, "c", "d") + "</mrow>";
    };
    const pair = (number, first, second) => "<apply xref=\"E." + number + "\"><xor xref=\"E." + number + ".3\"/>" + CI(first, " xref=\"E." + number + ".2\"")
        + CI(second, " xref=\"E." + number + ".4\"") + "</apply>";
    const linked = "<apply xref=\"E\"><and xref=\"E.2\"/>" + pair(1, "a", "b") + pair(3, "c", "d") + "</apply>";
    const plain = APPLY("and", APPLY("xor", CI("a"), CI("b")), APPLY("xor", CI("c"), CI("d")));
    probe.compare(runner, [
        ["top-level parallel markup", SEMANTICS(boolean(), XML("MathML-Content", plain)), boolean()],
        ["cross-references", SEMANTICS(boolean("id"), XML("MathML-Content", linked)), boolean()]
    ]);
});

class Formula {
    page(runner, body, attributes = "", css = "") {
        return runner.render({
            xml: "<r><math xmlns=\"http://www.w3.org/1998/Math/MathML\"" + attributes + ">" + body + "</math></r>",
            css: "@font-face { font-family: Math; src: url(" + runner.fontUrl("NotoSansMath-Regular.ttf") + ") } math { font-family: Math } " + css
        }).page();
    }
}

const formula = new Formula();
const FOREIGN = "<o:mark xmlns:o=\"urn:other\"/>";
const [ITALIC_A, ITALIC_B, ITALIC_X] = ["\u{1d44e}", "\u{1d44f}", "\u{1d465}"];

suite.test("7.3.4", "schemaLocation on math does not change the formula", (runner) => {
    const draw = (attributes) => probe.signs(formula.page(runner, ROW(MI("x"), MO("+"), MN("1")), attributes));
    const plain = draw("");
    assert.equal(plain.length, 3, "three signs");
    assert.ok(probe.same(draw(" xmlns:xsi=\"http://www.w3.org/2001/XMLSchema-instance\" xsi:schemaLocation=\"http://www.w3.org/Math/XMLSchema/mathml4/mathml4.xsd\""), plain));
});

suite.test("7.4", "unknown attributes, and unknown elements in a token, are silently ignored", (runner) => {
    const tokens = [["mi", "x"], ["mn", "12"], ["mo", "+"], ["mtext", "abc"], ["ms", "abc"]];
    probe.compare(runner, [
        ...tokens.map(([name, text]) => ["an element in " + name, "<" + name + ">" + text + FOREIGN + "</" + name + ">", "<" + name + ">" + text + "</" + name + ">"]),
        ["an attribute", "<mfrac unknown=\"1\">" + MI("a", " unknown=\"2\"") + MI("b") + "</mfrac>", "<mfrac>" + MI("a") + MI("b") + "</mfrac>"]
    ]);
});

suite.test("7.4", "an element of another namespace in the place of an argument is shown as an error", (runner) => {
    const [fraction, sum] = probe.pages(runner, ["<mfrac>" + MI("a") + FOREIGN + "</mfrac>", "<apply><plus/>" + FOREIGN + CI("x") + "</apply>"]);
    const numerator = fraction.find((sign) => sign.text === ITALIC_A);
    assert.ok(numerator !== undefined, "the numerator is drawn");
    // The bar is one of the marks under the numerator, and the error has to be another.
    assert.ok(fraction.filter((sign) => sign.y > numerator.y + 1).length >= 2, "the denominator indicates the error");
    const text = probe.text(sum);
    assert.ok(text.includes("+" + ITALIC_X), "the valid operand is drawn: " + text);
    assert.notEqual(sum[0].text, "+", "the error is in the place of the first operand");
});

suite.test("7.5", "a style sheet can select the elements by the values of their attributes, as in the example", (runner) => {
    const page = formula.page(runner, MN("1", " mathsize=\"small\"") + MN("2"), "", "r { font-size: 50px } math *[mathsize=\"small\"] { font-size: 80% }");
    const sizes = Object.fromEntries(page.of("glyph").map((glyph) => [glyph.text, glyph.size]));
    assert.ok(Math.abs(sizes["1"] - 40) < 0.1 && Math.abs(sizes["2"] - 50) < 0.1, JSON.stringify(sizes));
});

suite.test("D.2", "an element with an error does not remove the valid parts around it", (runner) => {
    const wrong = [["a fraction with one argument", "<mfrac>" + MI("c") + "</mfrac>"], ["a script with three", "<msub>" + MI("c") + MI("c") + MI("c") + "</msub>"],
        ["an underscript without its script", "<munder>" + MI("c") + "</munder>"], ["a selection that is out of range", "<maction actiontype=\"toggle\" selection=\"5\">" + MI("c") + "</maction>"],
        ["an application without its operands", "<apply><divide/></apply>"], ["a long division with one argument", "<mlongdiv>" + MN("3") + "</mlongdiv>"]];
    const pages = probe.pages(runner, wrong.map(([, markup]) => MI("a") + markup + MI("b")));
    wrong.forEach(([title], i) => {
        const [first, last] = [ITALIC_A, ITALIC_B].map((letter) => pages[i].find((sign) => sign.text === letter));
        assert.ok(first !== undefined && last !== undefined, title + ": the parts around it are drawn");
        assert.ok(Math.abs(first.y - last.y) < 0.2, title + ": on one baseline");
        assert.ok(pages[i].some((sign) => sign !== first && sign !== last && sign.x > first.x && sign.x < last.x), title + ": something is in its place");
    });
});

suite.test("D.3", "attributes with data for a program do not change the formula", (runner) => {
    probe.compare(runner, [["the examples", "<maction actiontype=\"highlight\" data-color=\"#ff0000\" other=\"color='#ff0000'\">" + SINE + "</maction>", SINE]]);
});

suite.test("D.5.1", "a link inside another link is not generated", (runner) => {
    const page = formula.page(runner, "<mrow href=\"http://www.example.com/outer\">" + MI("a") + MI("b", " href=\"http://www.example.com/inner\"") + "</mrow>");
    const targets = new Set(page.links().map((link) => link.uri));
    assert.deepEqual([...targets], ["http://www.example.com/outer"]);
});
