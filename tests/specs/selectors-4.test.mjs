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
import { Matcher } from "../support/Matcher.mjs";
import { SpecSuite } from "../support/SpecSuite.mjs";

const suite = new SpecSuite("selectors-4");
const matcher = new Matcher();
const SIBLINGS = "<r><a>1</a><b>2</b><a>3</a><b>4</b><a>5</a></r>";
const TREE = "<r><a>1<b>2<c>3</c></b></a><c>4</c></r>";

suite.test("E", "matches elements by name, with case", (runner) => {
    matcher.check(runner, "<r><a>1</a><A>2</A><b>3</b></r>", [["a", "1"], ["A", "2"], ["b", "3"], ["c", ""]]);
    // One invalid selector invalidates the whole list and drops its rule.
    for (const list of ["a, b..c", "a, n|b", "a, :nonsense"]) {
        const page = runner.render({ xml: "<r><a>1</a></r>", css: list + " { color: red }" }).page();
        assert.equal(page.glyphs("#ff0000").length, 0, list);
    }
});

suite.test("*", "matches any element", (runner) => {
    matcher.check(runner, "<r><a>1<b>2</b></a></r>", [["a *", "2"], ["r *", "12"], ["*|a", "1"]]);
});

suite.test("#id", "matches by ID", (runner) => {
    matcher.check(runner, "<r><a id=\"x\">1</a><a xml:id=\"y\">2</a><a id=\"X\">3</a></r>", [["#x", "1"], ["#y", "2"], ["a#X", "3"], ["#z", ""]]);
});

suite.test(".name", "matches the class of languages that define one", (runner) => {
    const page = runner.render({
        xml: "<r><math xmlns=\"http://www.w3.org/1998/Math/MathML\"><mi class=\"k two\">x</mi><mi>y</mi></math><a class=\"k\">z</a></r>",
        css: "* { color: black } .k { color: red }"
    }).page();
    assert.deepEqual(page.glyphs("#ff0000").map((glyph) => glyph.text.normalize("NFKD")), ["x"], "MathML class only, XML defines none");
});

suite.test("[attr]", "matches the presence of an attribute", (runner) => {
    matcher.check(runner, "<r><a k=\"\">1</a><a>2</a><a K=\"v\">3</a></r>", [["[k]", "1"], ["[K]", "3"], ["a[k][K]", ""]]);
    // Default values declared in the internal subset are required to be in the tree.
    matcher.check(runner, "<!DOCTYPE r [<!ATTLIST a radix CDATA \"decimal\">]><r><a>1</a><a radix=\"octal\">2</a></r>",
        [["a[radix]", "12"], ["a[radix=decimal]", "1"]]);
});

const VALUES = "<r><a k=\"en\">1</a><a k=\"en-US\">2</a><a k=\"a en b\">3</a><a k=\"EN\">4</a><a k=\"xenon\">5</a></r>";

suite.test("[attr=value]", "matches the exact value, with case flags", (runner) => {
    matcher.check(runner, VALUES, [["[k=en]", "1"], ["[k=\"en\"]", "1"], ["[k=en i]", "14"], ["[k=EN s]", "4"], ["[k=\"\"]", ""]]);
});

suite.test("[attr~=value]", "matches a word of the value", (runner) => {
    matcher.check(runner, VALUES, [["[k~=en]", "13"], ["[k~=\"a en\"]", ""], ["[k~=\"\"]", ""]]);
});

suite.test("[attr|=value]", "matches the value or a hyphen prefix", (runner) => {
    matcher.check(runner, VALUES, [["[k|=en]", "12"]]);
});

suite.test("[attr^=value]", "matches a prefix", (runner) => {
    matcher.check(runner, VALUES, [["[k^=en]", "12"], ["[k^=\"\"]", ""]]);
});

suite.test("[attr$=value]", "matches a suffix", (runner) => {
    matcher.check(runner, VALUES, [["[k$=on]", "5"], ["[k$=US]", "2"], ["[k$=\"\"]", ""]]);
});

suite.test("[attr*=value]", "matches a substring", (runner) => {
    matcher.check(runner, VALUES, [["[k*=en]", "1235"], ["[k*=\"\"]", ""]]);
});

suite.test("ns|E", "matches names in a namespace", (runner) => {
    const xml = "<r xmlns:p=\"urn:one\"><p:a>1</p:a><a>2</a><a xmlns=\"urn:two\">3</a><b p:k=\"v\">4</b><b k=\"v\">5</b></r>";
    matcher.check(runner, xml, [["n|a", "1"], ["m|a", "3"], ["|a", "2"], ["*|a", "123"], ["[n|k]", "4"], ["b[k]", "5"], ["b[*|k]", "45"]],
        "@namespace n \"urn:one\"; @namespace m url(urn:two);");
});

suite.test("&", "stands for the parent rule's selector", (runner) => {
    const color = (css) => {
        const page = runner.render({ xml: "<r><p><a k=\"v\">1</a></p><a>2</a></r>", css: "* { display: block } " + css }).page();
        return page.glyphs("#ff0000").map((glyph) => glyph.text).join("");
    };
    assert.equal(color("p { & a { color: red } }"), "1", "descendant");
    assert.equal(color("a { &[k] { color: red } }"), "1", "compound");
    assert.equal(color("p { a { color: red } }"), "1", "implied");
    assert.equal(color("p { > a { color: red } }"), "1", "relative");
    assert.equal(color("a { p & { color: red } }"), "1", "ancestor of the parent selector");
});

suite.test("A B", "matches descendants", (runner) => {
    matcher.check(runner, TREE, [["a c", "3"], ["r c", "34"], ["b a", ""]]);
});

suite.test("A > B", "matches children", (runner) => {
    matcher.check(runner, TREE, [["r > c", "4"], ["a > c", ""], ["b > c", "3"]]);
});

suite.test("A + B", "matches the next sibling", (runner) => {
    matcher.check(runner, SIBLINGS, [["a + b", "24"], ["b + a", "35"], ["a + a", ""]]);
});

suite.test("A ~ B", "matches later siblings", (runner) => {
    matcher.check(runner, SIBLINGS, [["b ~ a", "35"], ["a ~ a", "35"]]);
});

suite.test(":root", "matches the root element", (runner) => {
    matcher.check(runner, "<r>0<a>1</a></r>", [[":root", "0"], ["a:root", ""], [":root > a", "1"]]);
});

suite.test(":empty", "matches elements without content", (runner) => {
    const page = runner.render({
        xml: "<r><a/><a> </a><a><!--c--></a><a>x</a><a><b/></a></r>", css: "a { display: block } a:empty::before { content: \"e\" }"
    }).page();
    // White space between nothing else still counts as empty in Selectors 4.
    Expect.near(page.glyphs().filter((glyph) => glyph.text === "e").length, 3, "empty elements", 0);
});

suite.test(":scope", "is the root outside @scope", (runner) => {
    matcher.check(runner, "<r>0<a>1</a></r>", [[":scope", "0"], [":scope > a", "1"]]);
});

const MIXED = "<r><b>1</b><a>2</a><a>3</a><c>4</c><a>5</a><p><a>6</a></p></r>";

suite.test(":first-child", "matches the first sibling", (runner) => {
    matcher.check(runner, MIXED, [["b:first-child", "1"], ["a:first-child", "6"]]);
});

suite.test(":last-child", "matches the last sibling", (runner) => {
    matcher.check(runner, MIXED, [["a:last-child", "6"], ["c:last-child", ""]]);
});

suite.test(":only-child", "matches an element without siblings", (runner) => {
    matcher.check(runner, MIXED, [["a:only-child", "6"]]);
});

suite.test(":first-of-type", "matches the first of its name", (runner) => {
    matcher.check(runner, MIXED, [["a:first-of-type", "26"], ["c:first-of-type", "4"]]);
});

suite.test(":last-of-type", "matches the last of its name", (runner) => {
    matcher.check(runner, MIXED, [["a:last-of-type", "56"]]);
});

suite.test(":only-of-type", "matches the only one of its name", (runner) => {
    matcher.check(runner, MIXED, [["a:only-of-type", "6"], ["b:only-of-type", "1"]]);
});

const SEVEN = "<r><a>1</a><b>2</b><a>3</a><b>4</b><a>5</a><a>6</a><b>7</b></r>";

suite.test(":nth-child()", "counts from the start", (runner) => {
    matcher.check(runner, SEVEN, [["r > :nth-child(3)", "3"], ["r > :nth-child(odd)", "1357"], ["r > :nth-child(even)", "246"],
        ["r > :nth-child(3n+1)", "147"], ["r > :nth-child(-n+2)", "12"], ["r > :nth-child(n+6)", "67"], ["r > :nth-child(0)", ""],
        ["r > :nth-child(2 of a)", "3"], ["r > :nth-child(odd of b)", "27"]]);
});

suite.test(":nth-last-child()", "counts from the end", (runner) => {
    matcher.check(runner, SEVEN, [["r > :nth-last-child(1)", "7"], ["r > :nth-last-child(-n+2)", "67"], ["r > :nth-last-child(1 of a)", "6"]]);
});

suite.test(":nth-of-type()", "counts siblings of the same name", (runner) => {
    matcher.check(runner, SEVEN, [["a:nth-of-type(2)", "3"], ["b:nth-of-type(odd)", "27"]]);
});

suite.test(":nth-last-of-type()", "counts siblings of the same name from the end", (runner) => {
    matcher.check(runner, SEVEN, [["a:nth-last-of-type(1)", "6"], ["b:nth-last-of-type(2)", "4"]]);
});

suite.test(":is()", "matches any selector of a forgiving list", (runner) => {
    matcher.check(runner, SIBLINGS, [[":is(b)", "24"], ["r > :is(a:first-child, b)", "124"], ["r > :is(b, :nonsense, ::before)", "24"]]);
    const page = runner.render({ xml: "<r><a id=\"i\">1</a></r>", css: ":is(a, #i) { color: red } r > a { color: blue }" }).page();
    assert.equal(page.glyphs("#ff0000").length, 1, "takes the specificity of its most specific argument");
});

suite.test(":matches()", "is the legacy name of :is()", (runner) => {
    matcher.check(runner, SIBLINGS, [["r > :matches(b)", "24"]]);
});

suite.test(":where()", "matches like :is() with no specificity", (runner) => {
    matcher.check(runner, SIBLINGS, [["r > :where(b)", "24"]]);
    const page = runner.render({ xml: "<r><a id=\"i\">1</a></r>", css: "a { color: blue } :where(#i) { color: red }" }).page();
    assert.equal(page.glyphs("#0000ff").length, 1, "zero specificity");
});

suite.test(":not()", "matches elements matching none of the list", (runner) => {
    matcher.check(runner, SIBLINGS, [["r > :not(a)", "24"], ["r > :not(a, b:last-of-type)", "2"], ["r > :not(:nonsense)", ""]]);
});

suite.test(":has()", "matches by related elements", (runner) => {
    const xml = "<r><a>1<b>x</b></a><a>2<c><b>y</b></c></a><a>3</a><d>z</d></r>";
    matcher.check(runner, xml, [["a:has(b)", "12"], ["a:has(> b)", "1"], ["a:has(+ d)", "3"], ["a:has(~ d)", "123"], ["a:has(b, c)", "12"],
        ["a:not(:has(b))", "3"]]);
});

suite.test([":not()", ":has()"], "take complex selectors and the specificity of their most specific argument", (runner) => {
    matcher.check(runner, TREE, [["c:not(a c)", "4"], ["r > :not(r > c)", "1"], ["a:has(b > c)", "1"]]);
    for (const list of ["a:has(:has(b))", "a:has(::before)"]) {
        matcher.check(runner, TREE, [[list, ""]]);
    }
    for (const strong of [":not(#none)", ":has(b, #none)"]) {
        const page = runner.render({ xml: "<r><a><b/>1</a></r>", css: "a" + strong + " { color: red } r > a:first-child { color: blue }" }).page();
        assert.equal(page.glyphs("#ff0000").length, 1, strong);
    }
});

suite.test(":nth-child()", "accepts the forms of An+B and rejects others", (runner) => {
    matcher.check(runner, SEVEN, [["r > :nth-child( 3n + 1 )", "147"], ["r > :nth-child(+3n - 2)", "147"], ["r > :nth-child(n)", "1234567"],
        ["r > :nth-child(N+6)", "67"], ["r > :nth-child(ODD)", "1357"], ["r > :nth-child(3 n)", ""], ["r > :nth-child(+ 2n)", ""],
        ["r > :nth-child(n-7)", "1234567"], ["r > :nth-child(-n)", ""]]);
});

suite.test("*|E", "a default namespace limits type and universal selectors but not attributes", (runner) => {
    const xml = "<r xmlns:p=\"urn:one\"><p:a k=\"v\">1</p:a><a k=\"v\">2</a></r>";
    matcher.check(runner, xml, [["a", "1"], ["r > *", ""], ["*|a", "12"], ["[k]", "1"], ["*|*[k]", "12"]], "@namespace \"urn:one\";");
});

suite.test(":lang()", "matches ranges with wildcards inside", (runner) => {
    const xml = "<r><a xml:lang=\"de-DE\">1</a><a xml:lang=\"de-Latn-DE\">2</a><a xml:lang=\"de-Latn-AT\">3</a><a xml:lang=\"DE-de\">4</a>"
        + "<a xml:lang=\"de-x-DE\">5</a></r>";
    matcher.check(runner, xml, [["a:lang(\"de-*-DE\")", "124"], ["a:lang(de-DE)", "124"], ["a:lang(de)", "12345"]]);
});

suite.test(":lang()", "matches by content language", (runner) => {
    const xml = "<r><a xml:lang=\"en\">1</a><a xml:lang=\"en-GB\">2</a><a xml:lang=\"fr-CH\">3</a><a>4</a></r>";
    matcher.check(runner, xml, [["a:lang(en)", "12"], ["a:lang(en-GB)", "2"], ["a:lang(fr, en-GB)", "23"], ["a:lang(\"*-CH\")", "3"],
        ["a:lang(\"\")", "4"]]);
});

suite.test(":dir()", "matches by directionality", (runner) => {
    const xml = "<r><a xml:lang=\"en\">1</a><a xml:lang=\"he\">2</a><a xml:lang=\"ar\">3</a></r>";
    matcher.check(runner, xml, [["a:dir(ltr)", "1"], ["a:dir(rtl)", "23"], ["a:dir(auto)", ""]]);
    matcher.check(runner, xml, [["a:dir(ltr)", "1"]], "a { direction: rtl }");
});

suite.test([":link", ":any-link"], "match elements that are hyperlinks", (runner) => {
    const xml = "<r><a t=\"https://example.org/\">1</a><a>2</a></r>";
    matcher.check(runner, xml, [["a:link", "1"], ["a:any-link", "1"], ["a:not(:any-link)", "2"]], "a[t] { -csspager-link: attr(t) }");
});

suite.test([":read-only", ":defined"], "match every XML element", (runner) => {
    matcher.check(runner, "<r><a>1</a><b>2</b></r>", [["r > :read-only", "12"], ["r > :defined", "12"]]);
});

suite.test([":hover", ":active", ":focus", ":focus-visible", ":focus-within"], "never match, as there is no user action", (runner) => {
    for (const selector of [":hover", ":active", ":focus", ":focus-visible", ":focus-within"]) {
        matcher.never(runner, selector);
    }
});

suite.test([":visited", ":target"], "never match, as there is no history or current target", (runner) => {
    matcher.never(runner, ":visited");
    matcher.never(runner, ":target");
});

suite.test([":playing", ":paused", ":seeking", ":buffering", ":stalled", ":muted", ":volume-locked"], "never match without media", (runner) => {
    for (const selector of [":playing", ":paused", ":seeking", ":buffering", ":stalled", ":muted", ":volume-locked"]) {
        matcher.never(runner, selector);
    }
});

suite.test([":open", ":popover-open", ":modal", ":fullscreen", ":picture-in-picture"], "never match without interactive display states", (runner) => {
    for (const selector of [":open", ":popover-open", ":modal", ":fullscreen", ":picture-in-picture"]) {
        matcher.never(runner, selector);
    }
});

suite.test([":enabled", ":disabled", ":read-write", ":placeholder-shown", ":autofill", ":default", ":checked", ":unchecked", ":indeterminate"],
    "never match, as XML has no form controls", (runner) => {
        for (const selector of [":enabled", ":disabled", ":read-write", ":placeholder-shown", ":autofill", ":default", ":checked", ":unchecked",
            ":indeterminate"]) {
            matcher.never(runner, selector);
        }
    });

suite.test([":valid", ":invalid", ":in-range", ":out-of-range", ":required", ":optional", ":user-valid", ":user-invalid"],
    "never match without form validation", (runner) => {
        for (const selector of [":valid", ":invalid", ":in-range", ":out-of-range", ":required", ":optional", ":user-valid", ":user-invalid"]) {
            matcher.never(runner, selector);
        }
    });

function redGlyphs(runner, xml, css) {
    const page = runner.render({ xml, css: "* { display: block } " + css }).page();
    return page.glyphs("#ff0000").map((glyph) => glyph.text).join("");
}

function dropped(runner, selectors) {
    // The valid selector in the list shows whether the whole list was rejected.
    for (const selector of selectors) {
        assert.equal(redGlyphs(runner, "<r><a k=\"1\">1</a></r>", "a, " + selector + " { color: red }"), "", selector);
    }
}

suite.test(["E", ":root", ":not()", ":nth-child()"], "selector syntax ignores ASCII case, names do not", (runner) => {
    matcher.check(runner, "<r>0<a>1</a><a>2</a></r>", [[":ROOT", "0"], [":Root", "0"], ["r > :NTH-CHILD(2)", "2"], ["r > :First-Child", "1"],
        ["a:NOT(:last-CHILD)", "1"], ["R > a", ""]]);
});

suite.test(["A B", "E"], "only CSS white space is a descendant combinator", (runner) => {
    matcher.check(runner, "<r><a>1</a></r>", [["r\ta", "1"], ["r\na", "1"], ["r\u3000a", ""], ["r\u2003a", ""]]);
});

suite.test(["#id", "E"], "names are CSS identifiers, with escapes", (runner) => {
    const xml = "<r><foo><a>1</a></foo><a id=\"foo&gt;a\">2</a></r>";
    matcher.check(runner, xml, [["#foo\\>a", "2"], ["#\\66 oo\\>a", "2"], ["\\61 [id]", "2"]]);
    // A hash that does not start an identifier is not an ID selector.
    dropped(runner, ["#1a"]);
});

suite.test(["E", "*"], "rejects empty selectors and a misplaced universal selector", (runner) => {
    dropped(runner, ["", ", a", "a*", "[k]a", "r >", "> > a"]);
});

suite.test(["ns|E", "*"], "|* selects elements without a namespace and undeclared prefixes are invalid", (runner) => {
    const xml = "<r><a k=\"v\">1</a><a xmlns=\"urn:one\" k=\"v\">2</a></r>";
    matcher.check(runner, xml, [["r > |*", "1"], ["|a", "1"], ["n|*", "2"], ["*|*:not(*|*)", ""]], "@namespace n \"urn:one\";");
    dropped(runner, ["q|a", "q|*", "[q|k]"]);
});

suite.test([":is()", ":not()"], "apply the default namespace only to explicit type or universal selectors", (runner) => {
    const xml = "<r xmlns:p=\"urn:one\"><p:a k=\"v\">1</p:a><a k=\"v\">2</a></r>";
    matcher.check(runner, xml, [["*|*:is([k])", "12"], ["*|*:is(*[k])", "1"], ["*|a:not([z])", "12"], ["*|a:not(*[k])", "2"]],
        "@namespace \"urn:one\";");
});

suite.test("[attr=value]", "values are identifiers or strings, and the flags fold ASCII only", (runner) => {
    const xml = "<r><a k=\"en\">1</a><a k=\"&#xC9;\">2</a><a k=\"&#xE9;\">3</a><a k=\"EN\">4</a></r>";
    matcher.check(runner, xml, [["[ k = en ]", "1"], ["[k='en' I]", "14"], ["[k=\"en\"i]", "14"], ["[k=en S]", "1"], ["[k=\"\\E9\" i]", "3"],
        ["[|k=en]", "1"], ["[*|k=en]", "1"]]);
    dropped(runner, ["[k=1]", "[k=en x]", "[k==en]"]);
});

suite.test(":empty", "ignores comments, instructions and empty CDATA but not other characters", (runner) => {
    const xml = "<r><a><?p x?></a><a> <!--c--> </a><a><![CDATA[]]></a><a>&#x9;&#xA;&#xD; </a><a>&#xA0;</a><a>&#x3000;</a></r>";
    const page = runner.render({ xml, css: "a { display: block } a:empty::before { content: \"e\" }" }).page();
    Expect.near(page.glyphs().filter((glyph) => glyph.text === "e").length, 4, "empty elements", 0);
});

suite.test([":first-of-type", ":nth-of-type()"], "take the type as the namespace and the name together", (runner) => {
    const xml = "<r><a>1</a><a xmlns=\"urn:two\">2</a><a>3</a></r>";
    matcher.check(runner, xml, [["r > :first-of-type", "12"], ["r > :nth-of-type(2)", "3"]]);
    dropped(runner, ["a:nth-of-type(1 of a)", "a:nth-last-of-type(1 of a)"]);
});

suite.test(":nth-child()", "reads the An+B microsyntax and a complex selector after of", (runner) => {
    matcher.check(runner, SEVEN, [["r > :nth-child(0n+3)", "3"], ["r > :nth-child(+5)", "5"], ["r > :nth-child(2n- 1)", "1357"],
        ["r > :nth-child(2n -1)", "1357"], ["r > :nth-child(+n+6)", "67"], ["r > :nth-child(10n-1)", ""], ["r > :nth-child(10n+9)", ""],
        ["r > :nth-child(1 of r > b)", "2"], ["r > :nth-child(2 of a + b, a)", "2"]]);
    dropped(runner, ["a:nth-child(3n+-1)", "a:nth-child(- n)", "a:nth-child(2n 1)", "a:nth-child(1.5)", "a:nth-child()"]);
});

suite.test([":is()", ":where()"], "an empty or wholly invalid list is valid and matches nothing", (runner) => {
    for (const selector of [":is()", ":where()", ":is(:nonsense, q|a)", ":where(::before)"]) {
        matcher.never(runner, selector);
    }
});

suite.test([":has()", ":not()"], "take lists that are not forgiving", (runner) => {
    dropped(runner, ["a:has(b, :nonsense)", "a:not(b, :nonsense)", "a:has()", "a:not()", "a:has(::before)", "a:not(::before)", "a:has(:has(b))"]);
});

suite.test(":has()", "anchors its relative selectors at the element", (runner) => {
    const xml = "<r><c><a>1<b>x</b></a></c><a>2<c><b>y</b></c></a></r>";
    matcher.check(runner, xml, [["a:has(c b)", "2"], ["a:has(c > b)", "2"]]);
    // The order of :not() and :has() changes the meaning.
    const sections = "<r><s><h>1</h></s><s><h>2</h><p>x</p></s><s><p>3</p></s></r>";
    matcher.check(runner, sections, [["s:not(:has(h))", "3"], ["s:has(:not(h))", "23"]]);
    matcher.check(runner, "<r><t>1</t><t>2</t><d>3</d></r>", [["t:has(+ t)", "1"]]);
});

const SPECIFIC = "<r><a id=\"i\" k=\"v\" j=\"w\">1</a></r>";

suite.test([":is()", ":where()", ":not()", ":has()", ":nth-child()"], "count in specificity as Selectors 4 calculates it", (runner) => {
    const xml = "<r n=\"1\"><a id=\"i\" k=\"v\" j=\"w\">1<b></b></a></r>";
    const wins = (strong, weak) => {
        assert.equal(redGlyphs(runner, xml, strong + " { color: red } " + weak + " { color: blue }"), "1", strong + " over " + weak);
    };
    const ties = (first, second) => {
        assert.equal(redGlyphs(runner, xml, second + " { color: blue } " + first + " { color: red }"), "1", first + " after " + second);
        assert.equal(redGlyphs(runner, xml, first + " { color: red } " + second + " { color: blue }"), "", second + " after " + first);
    };
    ties(":is(em, #i)", "#i");
    ties("[k]:where(a, #i#i#i)", "[j]");
    ties("a:where(#i)", "a");
    ties(":nth-child(odd of a, [j])", "[k][j]");
    wins(":nth-child(odd of a, [j])", "r > a[k]");
    ties(":not(em, b#foo)", "a#i");
    wins(":not(em, b#foo)", "#i");
    ties("[n] :is([j], #none)", "#i[k]");
    ties("a:has(b, #none)", "a#i");
    ties("*[k]", "[j]");
    ties("*|*[k]", "[j]");
});

suite.test(["#id", "[attr]", "E"], "specificity counts repetitions and each selector of a list by itself", (runner) => {
    const color = (css) => redGlyphs(runner, SPECIFIC, css);
    assert.equal(color("a[k][k] { color: red } a[k] { color: blue }"), "1", "repeated attribute selector");
    assert.equal(color("#i#i { color: red } #i[k][j] { color: blue }"), "1", "repeated ID selector");
    assert.equal(color("a, #i { color: red } r > a[k][j] { color: blue }"), "1", "the most specific matching selector of the list");
    assert.equal(color("#i { color: red } [id=i][k][j] { color: blue }"), "1", "an attribute selector on an ID counts as an attribute");
});

suite.test([":hover", ":focus"], "may follow a pseudo-element, which no other pseudo-element or combinator may", (runner) => {
    for (const selector of ["a::first-line:focus", "a::before:hover"]) {
        assert.equal(redGlyphs(runner, "<r><a>1</a><b>2</b></r>", selector + ", b { color: red }"), "2", selector);
    }
    dropped(runner, ["a::before::before", "a::first-letter em", "a::first-letter + a", "a::before:first-child"]);
});

suite.test(["::before", "::after", "::first-line", "::first-letter"], "accept the one colon notation and any case",
    (runner) => {
        for (const selector of ["a:before", "a:AFTER", "a::Before", "::before"]) {
            const page = runner.render({ xml: "<a>1</a>", css: selector + " { content: \"x\"; color: red }" }).page();
            assert.equal(page.glyphs("#ff0000").map((glyph) => glyph.text).join(""), "x", selector);
        }
        for (const selector of ["a:first-line", "a:first-letter", "a::FIRST-LETTER"]) {
            assert.equal(redGlyphs(runner, "<r><a>1</a></r>", selector + " { color: red }"), "1", selector);
        }
    });

suite.test(["::marker", "::before"], "other pseudo-elements take two colons, with no space after them", (runner) => {
    dropped(runner, ["a:marker", "a: :before", "a:: before", "a::before::before", "a::first-line em"]);
    const page = runner.render({
        xml: "<r><a>1</a></r>",
        css: "a::before { display: list-item; content: \"x\" } a::before::marker { content: \"m\"; color: red }"
    }).page();
    assert.equal(page.glyphs("#ff0000").map((glyph) => glyph.text).join(""), "m", "sub-pseudo-element");
});

suite.test("*", "is assumed before a pseudo-element after a combinator", (runner) => {
    const marked = (selector) => runner.render({
        xml: "<r><a><b>1</b></a></r>", css: selector + " { content: \"+\" }"
    }).page().text().replace(/\s/g, "");
    assert.equal(marked("a ::before"), "+1", "the descendants of a");
    assert.equal(marked("b::before"), "+1");
});

suite.test([":not()", ":nth-child()"], "allow white space only inside the parentheses", (runner) => {
    matcher.check(runner, SIBLINGS, [["r > :not( a )", "24"], ["r > :is( a , b )", "12345"]]);
    dropped(runner, ["a: first-child", "a:not (b)", "a :is (b)"]);
});

suite.test(":dir()", "takes one identifier, and unknown values match nothing", (runner) => {
    const xml = "<r><a xml:lang=\"he\">1</a></r>";
    matcher.check(runner, xml, [["a:dir( rtl )", "1"], ["a:DIR(RTL)", "1"]]);
    matcher.never(runner, ":dir(auto)");
    matcher.never(runner, ":dir(sideways)");
    dropped(runner, ["a:dir(ltr rtl)", "a:dir(\"ltr\")", "a:dir()", "a:dir(ltr, rtl)"]);
});

suite.test(":lang()", "compares canonical tags in extlang form, ignoring ASCII case", (runner) => {
    const xml = "<r><a xml:lang=\"iw\">1</a><a xml:lang=\"yue\">2</a><a xml:lang=\"zh-yue\">3</a><a xml:lang=\"en-gb\">4</a></r>";
    matcher.check(runner, xml, [["a:lang(he)", "1"], ["a:lang(iw)", "1"], ["a:lang(zh)", "23"], ["a:lang(yue)", "23"], ["a:lang(EN-GB)", "4"]]);
});

suite.test(":lang()", "handles escaped wildcards, variants and untagged content", (runner) => {
    const xml = "<r><a xml:lang=\"de-Latf-DE\">1</a><a xml:lang=\"de-DE-1996\">2</a><a xml:lang=\"it-CH\">3</a><a xml:lang=\"und\">4</a>"
        + "<a xml:lang=\"\">5</a></r>";
    matcher.check(runner, xml, [["a:lang(de-DE)", "12"], ["a:lang(\\*-CH)", "3"], ["a:lang(\"*\")", "1234"], ["a:lang('')", "5"],
        ["a:lang(x-none)", ""]]);
    dropped(runner, ["a:lang(*-CH)", "a:lang()", "a:lang(de en)"]);
});

suite.test(":lang()", "uses the inherited language, which an attribute selector does not", (runner) => {
    const xml = "<r xml:lang=\"fr\">0<a>1</a></r>";
    matcher.check(runner, xml, [["a:lang(fr)", "1"], ["a[x|lang|=fr]", ""], ["r[x|lang|=fr]", "0"]],
        "@namespace x \"http://www.w3.org/XML/1998/namespace\";");
});

suite.test(":lang()", "matches implicitly through subtags that the hyphen prefix operator does not", (runner) => {
    const xml = "<r><a xml:lang=\"de-DE\">1</a><a xml:lang=\"de-DE-1996\">2</a><a xml:lang=\"de-Latn-DE\">3</a>"
        + "<a xml:lang=\"de-Latf-DE\">4</a><a xml:lang=\"de-Latn-DE-1996\">5</a></r>";
    matcher.check(runner, xml, [["a:lang(de-DE)", "12345"], ["a[x|lang|=de-DE]", "12"], ["[x|lang]:lang(de-DE)", "12345"]],
        "@namespace x \"http://www.w3.org/XML/1998/namespace\";");
});

suite.test(".name", "matches words of the class attribute, with case", (runner) => {
    const xml = "<r xmlns:h=\"http://www.w3.org/1999/xhtml\"><h:p class=\"pastoral blue aqua&#xA;marine\">1</h:p>"
        + "<h:p class=\"pastoral blue\">2</h:p><h:h1>3</h:h1><h:h1 class=\"pastoral\">4</h:h1></r>";
    matcher.check(runner, xml, [["p.pastoral.marine", "1"], ["h1.pastoral", "4"], [".pastoral", "124"], ["*.pastoral", "124"],
        [".Pastoral", ""], [".pasto", ""]]);
});

suite.test("#id", "takes every attribute that is an ID, whatever its name", (runner) => {
    const xml = "<!DOCTYPE r [<!ATTLIST a name ID #IMPLIED>]><r><a name=\"p371\" xml:id=\"q\">1</a><a id=\"z98y\">2</a></r>";
    matcher.check(runner, xml, [["#p371", "1"], ["#q", "1"], ["a#p371#q", "1"], ["*#z98y", "2"], ["#P371", ""]]);
});

suite.test(":dir()", "uses the directionality of the document language, which an attribute selector does not", (runner) => {
    const xml = "<div xmlns=\"http://www.w3.org/1999/xhtml\" dir=\"rtl\">0<span>1</span><span dir=\"ltr\">2</span>"
        + "<span dir=\"auto\">3</span><span dir=\"auto\">&#x5D0;</span></div>";
    matcher.check(runner, xml, [["span:dir(rtl)", "1\u05D0"], ["span:dir(ltr)", "23"], ["span[dir=rtl]", ""], ["span[dir=auto]:dir(rtl)", "\u05D0"]]);
});

suite.test([":first-child", ":last-child", ":only-child", ":nth-child()", ":only-of-type"], "match the root, which has no siblings",
    (runner) => {
        const xml = "<a>0<a>1</a></a>";
        for (const selector of ["a:first-child", "a:last-child", "a:only-child", "a:nth-child(1)", "a:only-of-type", "a:nth-last-of-type(1)"]) {
            matcher.check(runner, xml, [[selector, "01"], ["* > " + selector, "1"]]);
        }
    });

suite.test(":nth-child()", "filtering by a selector differs from adding it to the compound", (runner) => {
    const xml = "<r><li>1</li><li k=\"v\">2</li><li>3</li><li k=\"v\">4</li><li k=\"v\">5</li><li k=\"v\">6</li></r>";
    matcher.check(runner, xml, [["r > :nth-child(-n+3 of li[k])", "245"], ["li[k]:nth-child(-n+3)", "2"],
        ["li:nth-child(even of :not([k]))", "3"], ["li:nth-child(even of [k])", "46"]]);
});

suite.test([":only-child", ":only-of-type"], "have the specificity of one pseudo-class", (runner) => {
    for (const [weak, strong] of [[":only-child", ":first-child:last-child"], [":only-child", ":nth-child(1):nth-last-child(1)"],
        [":only-of-type", ":first-of-type:last-of-type"]]) {
        const css = "a" + strong + " { color: red } a" + weak + " { color: blue }";
        assert.equal(redGlyphs(runner, "<r><a>1</a></r>", css), "1", strong + " over " + weak);
    }
});

suite.test([":nth-of-type()", ":first-of-type", ":last-of-type"], "select by position among siblings of one type", (runner) => {
    const headings = "<body><h2>1</h2><h2>2</h2><p>p</p><h2>3</h2><h2>4</h2></body>";
    matcher.check(runner, headings, [["body > h2:nth-of-type(n+2):nth-last-of-type(n+2)", "23"],
        ["body > h2:not(:first-of-type):not(:last-of-type)", "23"], ["h2:nth-of-type(2)", "2"], ["*:nth-child(2 of h2)", "2"]]);
    const list = "<dl><dt>1</dt><dd><dl><dt>2</dt><dd>3</dd><dt>4</dt><dd>5</dd></dl></dd></dl>";
    matcher.check(runner, list, [["dl dt:first-of-type", "12"]]);
});

suite.test("A B", "needs an ancestor at any depth, and each step of a longer selector a further one", (runner) => {
    const xml = "<div><p>1</p><q><p>2</p><s><p>3</p></s></q></div>";
    matcher.check(runner, xml, [["div p", "123"], ["div * p", "23"], ["div * * p", "3"]]);
});

suite.test(["A B", "A > B"], "try every possible relative before failing", (runner) => {
    matcher.check(runner, "<a><b><x><b><c>1</c></b></x></b></a>", [["a > b c", "1"], ["a > x c", ""]]);
    matcher.check(runner, "<div><ol><li><q><p>1</p></q></li></ol><ul><li><p>2</p></li></ul></div>", [["div ol>li p", "1"]]);
    matcher.check(runner, "<r><a>1</a><b>2</b><c>3</c><b>4</b><d>5</d><c>6</c></r>", [["a + b ~ c", "36"], ["a ~ b + c", "3"]]);
});

suite.test(["A + B", "A ~ B"], "ignore text between siblings", (runner) => {
    matcher.check(runner, "<r><a>1</a> text <b>2</b> more <c>3</c></r>", [["a + b", "2"], ["a ~ c", "3"]]);
});

suite.test(["#id", "[attr]", "E"], "specificity compares IDs, then attributes, then types, without carrying between them", (runner) => {
    let open = "";
    let close = "";
    let types = "";
    for (let i = 0; i < 12; i++) {
        open += "<r>";
        close += "</r>";
        types += "r ";
    }
    const xml = open + "<a id=\"i\" k=\"v\">1</a>" + close;
    assert.equal(redGlyphs(runner, xml, "[k] { color: red } " + types + "a { color: blue }"), "1", "one attribute over many types");
    assert.equal(redGlyphs(runner, xml, "#i { color: red } " + "[k]".repeat(12) + " { color: blue }"), "1", "one ID over many attributes");
    // Counts past a byte must be clamped, not carried into the ID count.
    assert.equal(redGlyphs(runner, xml, "#i { color: red } " + "[k]".repeat(300) + " { color: blue }"), "1", "no overflow");
});

suite.test("::before", "counts a pseudo-element with the type selectors", (runner) => {
    const color = (css) => runner.render({ xml: "<r><a k=\"v\">1</a></r>", css: css }).page()
        .glyphs("#ff0000").map((glyph) => glyph.text).join("");
    assert.equal(color("[k]::before { content: \"x\"; color: red } a::before { color: blue }"), "x", "an attribute over types");
    assert.equal(color("r a::before { content: \"x\"; color: red } a::before { color: blue }"), "x", "three over two");
});

suite.test([":is()", ":where()"], "give items that are invalid no specificity", (runner) => {
    const css = ":is(a, #i:nonsense, #i::before) { color: red } r > a { color: blue }";
    assert.equal(redGlyphs(runner, "<r><a id=\"i\">1</a></r>", css), "");
});

suite.test(["ns|E", "[attr]", ".name", "::before"], "forbid white space inside names, matchers and colons", (runner) => {
    const color = (selector) => runner.render({
        xml: "<r xmlns=\"urn:one\"><a k=\"v\">1</a></r>",
        css: "@namespace n \"urn:one\"; n|r, " + selector + " { color: red }"
    }).page().glyphs("#ff0000").length;
    assert.equal(color("n|a"), 1, "the list without white space is kept");
    assert.equal(color("n|a[ k = v ]"), 1, "white space inside the brackets is allowed");
    for (const selector of ["n| a", "n |a", "* |a", "n|a[n| k]", "n|a[k ~ = v]", "n|a[k ^ = v]", "n|a. k", "n|a: :before"]) {
        assert.equal(color(selector), 0, selector);
    }
});

suite.test([":before", ":after", ":first-line"], "are never read as pseudo-classes", (runner) => {
    dropped(runner, ["a:before[k]", "a:before#i", "a:after:first-child", "a:first-line a"]);
});

suite.test(["::-webkit-", ":-webkit-autofill"], "keep the list of a legacy vendor selector and match nothing", (runner) => {
    for (const selector of ["a::-webkit-asdf", "a::-WEBKIT-asdf", "a:-webkit-autofill"]) {
        assert.equal(redGlyphs(runner, "<r><a>1</a><b>2</b></r>", selector + ", b { color: red }"), "2", selector);
    }
    dropped(runner, ["a::-webkit-jkl()", "a::-moz-asdf", "a:-webkit-asdf"]);
});

suite.test([":any-link", ":link"], "match the a and area elements of HTML that have an href", (runner) => {
    const xml = "<r xmlns:h=\"http://www.w3.org/1999/xhtml\"><h:a href=\"https://example.org/\">1</h:a><h:a>2</h:a>"
        + "<h:area href=\"#x\">3</h:area><h:p href=\"#x\">4</h:p></r>";
    matcher.check(runner, xml, [[":any-link", "13"], [":link", "13"], [":is(:link, :visited)", "13"], [":visited", ""]]);
});

suite.test([":hover", ":focus", ":target"], "are valid where they never match, so their lists are kept", (runner) => {
    for (const selector of ["a:focus:hover", "a.note:target", ":target::before", "a:visited", "a:link:hover"]) {
        assert.equal(redGlyphs(runner, "<r><a>1</a><b>2</b></r>", selector + ", b { color: red }"), "2", selector);
    }
});
