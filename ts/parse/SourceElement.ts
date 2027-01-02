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

import { XMLAttribute, XMLElement } from "typesxml";

export class SourceElement extends XMLElement {

    private parent?: SourceElement;
    private language?: string;
    private base?: string;

    constructor(name: string) {
        super(name);
    }

    getBase(): string | undefined {
        return this.base;
    }

    setBase(base?: string): void {
        if (base === undefined) {
            delete this.base;
        } else {
            this.base = base;
        }
    }

    getLanguage(): string | undefined {
        return this.language;
    }

    setLanguage(language?: string): void {
        if (language === undefined) {
            delete this.language;
        } else {
            this.language = language;
        }
    }

    getParent(): SourceElement | undefined {
        return this.parent;
    }

    private setParent(parent?: SourceElement): void {
        if (parent === undefined) {
            delete this.parent;
        } else {
            this.parent = parent;
        }
    }

    override addElement(node: XMLElement): void {
        if (node instanceof SourceElement) {
            node.setParent(this);
        }
        super.addElement(node);
    }

    override getChildren(): Array<SourceElement> {
        return super.getChildren() as Array<SourceElement>;
    }

    getLocalName(): string {
        const name: string = super.getName();
        if (name.indexOf(':') === -1) {
            return name;
        }
        const colon: number = name.indexOf(":");
        return name.substring(colon + 1);
    }

    getAttributeValue(name: string): string | undefined {
        const attribute: XMLAttribute | undefined = this.getAttribute(name);
        return attribute === undefined ? undefined : attribute.getValue();
    }
}
