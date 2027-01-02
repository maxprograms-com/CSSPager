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

import type { CssNode, Declaration as CssTreeDeclaration, Selector } from "css-tree";
import { parse } from "css-tree";
import type { CompiledSelector } from "../css/CompiledSelector.js";
import { DeclarationReader } from "../css/DeclarationReader.js";
import type { PropertyTable } from "../css/PropertyTable.js";
import { SelectorCompiler } from "../css/SelectorCompiler.js";
import type { Declaration, StyleRule } from "../css/Stylesheet.js";
import { SourceDOMBuilder } from "../parse/SourceDOMBuilder.js";

const BASE_URL: string = "about:blank";
const SVG_NAMESPACE: string = "http://www.w3.org/2000/svg";
const NAMESPACES: ReadonlyMap<string, string> = new Map<string, string>([["xml", SourceDOMBuilder.XML_NAMESPACE]]);

export class UserAgentRules {

    private readonly reader: DeclarationReader;
    private readonly compiler: SelectorCompiler = new SelectorCompiler();

    constructor(table: PropertyTable) {
        this.reader = new DeclarationReader(table);
    }

    styleRules(): Array<StyleRule> {
        // CSS Lists 3 §3.1.1: UAs must add the first rule to their default style sheet. XML 1.0 §2.10: xml:space="preserve"
        // asks that white space be preserved in the element and its content, and "default" brings the default processing back.
        const rules: Array<StyleRule> = [
            this.rule("::marker, ::before::marker, ::after::marker", "unicode-bidi: isolate; font-variant-numeric: tabular-nums; white-space: pre; text-transform: none", 0),
            this.rule("[xml|space=\"preserve\"]", "white-space-collapse: preserve", 1),
            this.rule("[xml|space=\"default\"]", "white-space-collapse: collapse", 2)
        ];
        // GCPM 3 §2.6: the call is by default "the value of the footnote counter, styled as a superscripted number"; §2.7: the
        // marker's "default style should include list-style-position: inside", and its default text ends with ". ".
        rules.push(this.rule("::footnote-call", "content: counter(footnote); font-variant-position: super", 3));
        rules.push(this.rule("::footnote-marker", "content: counter(footnote) \". \"; list-style-position: inside", 4));
        // CSS Inline 3 §7.4.1: "UAs must include in their default UA style sheet the following rules"; in XML the language an
        // element declares is its xml:lang, which stands for the HTML lang attribute of the rules.
        rules.push(this.rule("[xml|lang]:lang(zh, ja, ko, ii)", "initial-letter-align: ideographic", 5));
        rules.push(this.rule("[xml|lang]:lang(hi, mr, ne, pi, kok, brx, mai, sd, sa)", "initial-letter-align: hanging", 6));
        rules.push(this.rule("[xml|lang]:lang('*-Latn', '*-Cyrl')", "initial-letter-align: alphabetic", 7));
        rules.push(this.rule("[xml|lang]:lang('*-Hani', '*-Hant', '*-Hans')", "initial-letter-align: ideographic", 8));
        // CSS Positioned Layout 4 §3.4: overlay "cannot be set by authors or users".
        rules.push(this.rule("*, ::before, ::after, ::marker", "overlay: none !important", 9));
        // CSS Color Adjust 1 §3.2: the rules that keep SVG content from breaking in forced colors mode.
        const svg: ReadonlyMap<string, string> = new Map<string, string>([["svg", SVG_NAMESPACE]]);
        rules.push(this.rule("svg|svg", "forced-color-adjust: preserve-parent-color", 10, svg));
        rules.push(this.rule("svg|foreignObject", "forced-color-adjust: auto", 11, svg));
        return rules;
    }

    rule(selectors: string, declarations: string, order: number, namespaces: ReadonlyMap<string, string> = NAMESPACES): StyleRule {
        const compiled: Array<CompiledSelector> = [];
        const selectorList: CssNode = parse(selectors, { context: "selectorList" });
        if (selectorList.type !== "SelectorList") {
            throw new Error("The user agent selector list " + selectors + " is not valid");
        }
        for (const selector of selectorList.children.toArray()) {
            const result: CompiledSelector | undefined = selector.type === "Selector" ? this.compiler.compile(selector as Selector, namespaces) : undefined;
            if (result === undefined) {
                throw new Error("The user agent selector list " + selectors + " is not valid");
            }
            compiled.push(result);
        }
        const read: Array<Declaration> = [];
        const list: CssNode = parse(declarations, { context: "declarationList" });
        if (list.type === "DeclarationList") {
            for (const node of list.children) {
                const declared: Array<Declaration> | undefined = node.type === "Declaration"
                    ? this.reader.read(node as CssTreeDeclaration, BASE_URL, DeclarationReader.NO_NAMESPACES) : undefined;
                if (declared !== undefined) {
                    read.push(...declared);
                }
            }
        }
        return { kind: "style", selectors: compiled, declarations: read, containers: [], layer: 0, order };
    }
}
