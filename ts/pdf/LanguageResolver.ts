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

import { PropertyTable } from "../css/PropertyTable.js";
import type { CssValue } from "../css/values/CssValue.js";
import type { SourceElement } from "../parse/SourceElement.js";
import type { Cascade } from "./Cascade.js";
import type { ComputedStyle } from "./ComputedStyle.js";
import { StyleComputer } from "./StyleComputer.js";

export class LanguageResolver {

    private readonly cascade: Cascade;
    private readonly computer: StyleComputer;
    private readonly styles: WeakMap<SourceElement, ComputedStyle> = new WeakMap<SourceElement, ComputedStyle>();
    private readonly languages: WeakMap<SourceElement, string | null> = new WeakMap<SourceElement, string | null>();

    constructor(cascade: Cascade, computer: StyleComputer) {
        this.cascade = cascade;
        this.computer = computer;
    }

    languageOf(element: SourceElement): string | undefined {
        let language: string | null | undefined = this.languages.get(element);
        if (language === undefined) {
            language = this.resolve(element);
            this.languages.set(element, language);
        }
        return language ?? undefined;
    }

    private resolve(element: SourceElement): string | null {
        // attr() gives an empty string for a missing attribute, which must not erase the language.
        const value: CssValue | undefined = this.style(element).values[PropertyTable.LANGUAGE];
        if (value !== undefined && value.kind === "string" && value.value.length > 0) {
            return value.value;
        }
        if (element.getAttributeValue("xml:lang") !== undefined) {
            return element.getLanguage() ?? null;
        }
        const parent: SourceElement | undefined = element.getParent();
        return parent === undefined ? null : this.languageOf(parent) ?? null;
    }

    private style(element: SourceElement): ComputedStyle {
        let style: ComputedStyle | undefined = this.styles.get(element);
        if (style === undefined) {
            const parent: SourceElement | undefined = element.getParent();
            style = this.computer.compute(StyleComputer.input(this.cascade.languageDeclarations(element), { width: 0, height: 0 }, StyleComputer.NO_CONTAINERS,
                parent === undefined ? undefined : this.style(parent), undefined, element));
            this.styles.set(element, style);
        }
        return style;
    }
}
