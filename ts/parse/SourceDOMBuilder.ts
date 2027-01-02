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

import { DOMBuilder, XMLAttribute } from "typesxml";
import { SourceElement } from "./SourceElement.js";

export class SourceDOMBuilder extends DOMBuilder {

    static readonly XML_NAMESPACE: string = "http://www.w3.org/XML/1998/namespace";

    private readonly prefixes: Map<string, string> = new Map<string, string>([
        ["xml", SourceDOMBuilder.XML_NAMESPACE]
    ]);

    private readonly scopes: Array<readonly [SourceElement, XMLAttribute]> = [];
    private rootNamespace?: string;
    private location: string = "";

    getPrefixes(): ReadonlyMap<string, string> {
        return this.prefixes;
    }

    setLocation(location: string): void {
        this.location = location;
    }

    override startElement(name: string, atts: Array<XMLAttribute>): void {
        const element: SourceElement = new SourceElement(name);
        const parent: SourceElement | undefined = this.stack.length === 0 ? undefined : this.stack[this.stack.length - 1] as SourceElement;
        let language: string | undefined = parent?.getLanguage();
        let base: string | undefined = parent?.getBase();
        let declared: XMLAttribute | undefined;
        for (const att of atts) {
            element.setAttribute(att);
            const attribute: string = att.getName();
            if (attribute === "xmlns") {
                declared = att;
            } else if (attribute.startsWith("xmlns:")) {
                this.bind(attribute.substring(6), att.getValue());
            } else if (attribute === "xml:lang") {
                language = att.getValue();
            } else if (attribute === "xml:base") {
                // XML Base §4.2: without an xml:base above, the base is the location of the file being parsed.
                base = this.baseOf(att.getValue(), base ?? this.location);
            }
        }
        // XML 1.0 §2.12: xml:lang applies "to all attributes and content of the element where it is specified, unless
        // overridden with an instance of xml:lang on another element within that content".
        element.setLanguage(language);
        element.setBase(base);
        if (declared !== undefined) {
            this.scopes.push([element, declared]);
            if (parent === undefined) {
                this.rootNamespace = declared.getValue();
            }
        } else if (this.scopes.length > 0) {
            // An element answers for its namespace from its own attribute, or else from the root's, which needs no copies.
            const scope: XMLAttribute = this.scopes[this.scopes.length - 1][1];
            if (scope.getValue() !== this.rootNamespace) {
                element.setAttribute(scope);
            }
        }
        if (parent === undefined) {
            this.document?.setRoot(element);
        } else {
            parent.addElement(element);
        }
        this.stack.push(element);
    }

    override endElement(name: string): void {
        if (this.scopes.length > 0 && this.scopes[this.scopes.length - 1][0] === this.stack[this.stack.length - 1]) {
            this.scopes.pop();
        }
        super.endElement(name);
    }

    private bind(prefix: string, uri: string): void {
        const known: string | undefined = this.prefixes.get(prefix);
        if (known !== undefined && known !== uri) {
            throw new Error("The prefix " + prefix + " is bound to " + known + " and to " + uri + ": redefining a namespace URI is not supported");
        }
        this.prefixes.set(prefix, uri);
    }

    private baseOf(declared: string, inherited: string): string {
        if (!URL.canParse(inherited)) {
            return declared;
        }
        return URL.canParse(declared, inherited) ? new URL(declared, inherited).href : declared;
    }

    override startCDATA(): void {
        // CDATA sections are character data: their content reaches characters() and joins the text around it.
    }

    override endCDATA(): void {
        // do nothing
    }
}
