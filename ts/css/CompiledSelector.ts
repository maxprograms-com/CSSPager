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

import type { AnPlusB } from "./Stylesheet.js";

export type Combinator = "descendant" | "child" | "adjacentSibling" | "generalSibling" | "column" | "reference";

export type NamespaceConstraint =
    | { kind: "any" }
    | { kind: "none" }
    | { kind: "uri"; uri: string };

export interface ReferenceAttribute {
    name: string;
    namespace: NamespaceConstraint;
}

export type AttributeOperator = "=" | "~=" | "|=" | "^=" | "$=" | "*=";

export interface AttributeMatcher {
    name: string;
    namespace: NamespaceConstraint;
    operator?: AttributeOperator;
    value?: string;
    caseInsensitive: boolean;
}

export type TypeMatcher =
    | { kind: "any"; namespace: NamespaceConstraint }
    | { kind: "localName"; name: string; namespace: NamespaceConstraint };

export type StructuralPseudoClass = "root" | "empty" | "first-child" | "last-child" | "only-child" | "first-of-type" | "last-of-type" | "only-of-type" | "scope" | "any-link";

export type Direction = "ltr" | "rtl";

export type NthKind = "child" | "last-child" | "of-type" | "last-of-type" | "col" | "last-col";

export interface NthMatcher {
    kind: NthKind;
    expression: AnPlusB;
    of?: ReadonlyArray<ReadonlyArray<CompiledSelectorStep>>;
}

export interface RelativeSelector {
    combinator: Combinator;
    reference?: ReferenceAttribute;
    steps: ReadonlyArray<CompiledSelectorStep>;
}

export interface CompoundSelector {
    type: TypeMatcher;
    explicitType: boolean;
    ids?: ReadonlyArray<string>;
    classes?: ReadonlyArray<string>;
    attributes?: ReadonlyArray<AttributeMatcher>;
    structural?: ReadonlyArray<StructuralPseudoClass>;
    negations?: ReadonlyArray<ReadonlyArray<CompiledSelectorStep>>;
    anyOf?: ReadonlyArray<ReadonlyArray<ReadonlyArray<CompiledSelectorStep>>>;
    has?: ReadonlyArray<ReadonlyArray<RelativeSelector>>;
    nth?: ReadonlyArray<NthMatcher>;
    lang?: ReadonlyArray<ReadonlyArray<string>>;
    dir?: ReadonlyArray<Direction>;
    localLinks?: ReadonlyArray<number>;
    fragment?: AnPlusB;
    never: boolean;
}

export interface CompiledSelectorStep {
    compound: CompoundSelector;
    combinator?: Combinator;
    reference?: ReferenceAttribute;
}

export interface CompiledSelector {
    steps: ReadonlyArray<CompiledSelectorStep>;
    pseudoElement?: string;
    inFragments?: boolean;
    specificity: readonly [number, number, number];
}
