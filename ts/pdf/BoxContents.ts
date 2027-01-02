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

import type { PageSetup } from "../PdfGenerator.js";
import type { BoxBuilder } from "./BoxBuilder.js";
import type { BoxNode, ElementBox, InlineItem, InlineSequence, TextSequence } from "./BoxTree.js";
import type { AppliedFallback } from "./ComputedStyle.js";
import type { CounterSymbol } from "./CounterStyles.js";
import type { CrossReferences } from "./CrossReferences.js";
import type { FirstLetterBoxes } from "./FirstLetterBoxes.js";
import type { InlineTextBuilder } from "./InlineTextBuilder.js";
import type { WhiteSpaceProcessor } from "./WhiteSpaceProcessor.js";

export class BoxContents {

    prepare(whiteSpace: WhiteSpaceProcessor, letters: FirstLetterBoxes, text: InlineTextBuilder, box: ElementBox): void {
        const sequences: Array<InlineSequence> = whiteSpace.process(box);
        letters.apply(box, sequences);
        text.prepare(sequences);
    }

    containerContents(builder: BoxBuilder, whiteSpace: WhiteSpaceProcessor, letters: FirstLetterBoxes, text: InlineTextBuilder, box: ElementBox,
        inlineSize: number, blockSize?: number): boolean {
        // CSS Conditional 5 §5.1: the contents of a size query container are built when layout knows its size, and then go
        // through the same white space processing, first letters and text preparation as the rest of the box tree.
        if (!builder.containerContents(box, inlineSize, blockSize)) {
            return false;
        }
        this.prepare(whiteSpace, letters, text, box);
        return true;
    }

    anchoredContents(builder: BoxBuilder, whiteSpace: WhiteSpaceProcessor, letters: FirstLetterBoxes, text: InlineTextBuilder, box: ElementBox,
        applied?: AppliedFallback): boolean {
        if (!builder.anchoredContents(box, applied)) {
            return false;
        }
        this.prepare(whiteSpace, letters, text, box);
        return true;
    }

    settle(setup: PageSetup): void {
        // A target-text() of an element that holds another cross-reference, a page number included, changes when that one is
        // filled, so the texts are filled until they stop changing; a chain is no longer than the number of targets.
        const references: CrossReferences = setup.references;
        let rounds: number = setup.builder.targets.size + 1;
        this.refill(setup);
        while (references.collect(setup.boxes)) {
            this.refill(setup);
            rounds--;
            if (rounds === 0) {
                const message: string = "The texts of the cross-references refer to each other in a cycle, so some of them do not settle";
                if (!references.diagnostics.includes(message)) {
                    references.diagnostics.push(message);
                }
                return;
            }
        }
    }

    refill(setup: PageSetup): void {
        const changed: Map<InlineSequence, Array<readonly [TextSequence, string]>> = new Map<InlineSequence, Array<readonly [TextSequence, string]>>();
        type StructuredChange = readonly [TextSequence, Array<BoxNode>, Array<CounterSymbol>];
        const structured: Map<InlineSequence, Array<StructuredChange>> = new Map<InlineSequence, Array<StructuredChange>>();
        const targets: Map<TextSequence, string> = setup.builder.targets;
        for (const [node, shown] of targets) {
            const value: string = setup.builder.targetText(node);
            const sequence: InlineSequence | undefined = setup.whiteSpace.sequenceOf(node);
            if (sequence === undefined) {
                continue;
            }
            const oldSymbols: Array<CounterSymbol> | undefined = setup.builder.targetSymbols.get(node);
            if (oldSymbols === undefined) {
                if (value === shown) {
                    continue;
                }
                targets.set(node, value);
                const nodes: Array<readonly [TextSequence, string]> | undefined = changed.get(sequence);
                if (nodes === undefined) {
                    changed.set(sequence, [[node, value]]);
                } else {
                    nodes.push([node, value]);
                }
            } else {
                const newSymbols: Array<CounterSymbol> = setup.builder.targetSymbolsOf(node);
                const symbolsChanged: boolean = !setup.builder.sameTargetSymbols(oldSymbols, newSymbols);
                if (value === shown && !symbolsChanged) {
                    continue;
                }
                targets.set(node, value);
                if (symbolsChanged) {
                    const freshNodes: Array<BoxNode> = setup.builder.targetNodesOf(node, newSymbols);
                    const nodes: Array<StructuredChange> | undefined = structured.get(sequence);
                    if (nodes === undefined) {
                        structured.set(sequence, [[node, freshNodes, newSymbols]]);
                    } else {
                        nodes.push([node, freshNodes, newSymbols]);
                    }
                }
            }
        }
        const affected: Set<InlineSequence> = new Set<InlineSequence>([...changed.keys(), ...structured.keys()]);
        for (const sequence of affected) {
            setup.letters.undo(sequence);
            for (const [node, value] of changed.get(sequence) ?? []) {
                node.text = value;
            }
            for (const [anchor, freshNodes, newSymbols] of structured.get(sequence) ?? []) {
                const container: ElementBox = setup.builder.targetContainers.get(anchor) as ElementBox;
                const oldNodes: Array<BoxNode> = container.children.slice(1);
                const sequenceIndex: number = sequence.items.findIndex(
                    (item: InlineItem): boolean => item.kind === "text" && item.node === anchor
                );
                const freshItems: Array<InlineItem> = freshNodes.map((node: BoxNode): InlineItem =>
                    node.kind === "text" ? { kind: "text", node } : { kind: "object", node });
                container.children.splice(1, oldNodes.length, ...freshNodes);
                sequence.items.splice(sequenceIndex + 1, oldNodes.length, ...freshItems);
                for (const node of freshNodes) {
                    if (node.kind !== "box" || !node.replaced) {
                        continue;
                    }
                    this.prepare(setup.whiteSpace, setup.letters, setup.text, node);
                }
                setup.builder.targetSymbols.set(anchor, [...newSymbols]);
            }
            setup.whiteSpace.again(sequence);
            setup.text.prepare([sequence, ...setup.letters.again(sequence)]);
        }
        if (changed.size > 0 || structured.size > 0) {
            setup.layout.tables.forget();
            setup.builder.resetStrings();
        }
    }
}
