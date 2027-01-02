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

import type { ContentHandler, Grammar, XMLAttribute } from "typesxml";

export class XmlRootHandler implements ContentHandler {

    name?: string;
    attributes?: Array<XMLAttribute>;
    private grammar?: Grammar;

    localName(): string | undefined {
        return this.name?.substring(this.name.indexOf(":") + 1);
    }

    namespace(): string | undefined {
        const colon: number = this.name === undefined ? -1 : this.name.indexOf(":");
        const declaration: string = colon < 0 ? "xmlns" : "xmlns:" + (this.name as string).substring(0, colon);
        return this.attributes?.find((attribute: XMLAttribute) => attribute.getName() === declaration)?.getValue();
    }

    initialize(): void {
        delete this.name;
        delete this.attributes;
    }

    setCatalog(): void {
        // do nothing
    }

    startDocument(): void {
        // do nothing
    }

    endDocument(): void {
        // do nothing
    }

    xmlDeclaration(): void {
        // do nothing
    }

    startElement(name: string, atts: XMLAttribute[]): void {
        this.name = name;
        this.attributes = atts;
        throw new Error("The document element " + name + " has been read");
    }

    endElement(): void {
        // do nothing
    }

    internalSubset(): void {
        // do nothing
    }

    characters(): void {
        // do nothing
    }

    ignorableWhitespace(): void {
        // do nothing
    }

    comment(): void {
        // do nothing
    }

    processingInstruction(): void {
        // do nothing
    }

    startCDATA(): void {
        // do nothing
    }

    endCDATA(): void {
        // do nothing
    }

    startDTD(): void {
        // do nothing
    }

    endDTD(): void {
        // do nothing
    }

    skippedEntity(): void {
        // do nothing
    }

    getGrammar(): Grammar | undefined {
        return this.grammar;
    }

    setGrammar(grammar: Grammar | undefined): void {
        if (grammar === undefined) {
            delete this.grammar;
        } else {
            this.grammar = grammar;
        }
    }

    getCurrentText(): string {
        return "";
    }
}
