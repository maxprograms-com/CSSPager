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

const DEPTH = 125;
const ISOLATES = ["LRI", "RLI", "FSI"];
const REMOVED = ["LRE", "RLE", "LRO", "RLO", "PDF", "BN"];
const NEUTRAL = ["B", "S", "WS", "ON", "PDI", ...ISOLATES];

export class BidiRules {
    // The rules of UAX #9 as they are written, without N0, for a paragraph given as a list of bidirectional types.
    constructor(types, paragraph) {
        this.original = types;
        this.types = [...types];
        this.paragraph = paragraph;
        this.levels = types.map(() => paragraph);
        this.live = types.map((unused, i) => i).filter((i) => !REMOVED.includes(types[i]));
        this.matches = new Map(types.map((type, i) => [i, this.match(i)]).filter(([i, end]) => ISOLATES.includes(types[i]) && end < types.length));
        this.explicit();
        // The sequences and their ends depend on the explicit levels alone, before any of them changes.
        const sequences = this.sequences().map((items) => ({ items, ends: this.ends(items) }));
        for (const { items, ends } of sequences) {
            this.weak(items, ends);
            this.neutral(items, ends);
        }
        this.live.forEach((i) => {
            const type = this.types[i];
            this.levels[i] += this.levels[i] % 2 === 0 ? (type === "R" ? 1 : type === "L" ? 0 : 2) : type === "R" ? 0 : 1;
        });
    }

    match(start) {
        // BD9
        let count = 1;
        for (let i = start + 1; i < this.original.length; i++) {
            count += ISOLATES.includes(this.original[i]) ? 1 : this.original[i] === "PDI" ? -1 : 0;
            if (count === 0) {
                return i;
            }
        }
        return this.original.length;
    }

    firstStrong(start, end) {
        // P2 and P3
        for (let i = start; i < end; i++) {
            if (["L", "R", "AL"].includes(this.original[i])) {
                return this.original[i] === "L" ? 0 : 1;
            }
            if (ISOLATES.includes(this.original[i])) {
                i = this.match(i);
            }
        }
        return 0;
    }

    explicit() {
        // X1 to X8
        const stack = [{ level: this.paragraph, override: undefined, isolate: false }];
        let [isolates, embeddings, valid] = [0, 0, 0];
        this.original.forEach((type, i) => {
            const top = stack[stack.length - 1];
            const up = (rtl) => (rtl ? (top.level + 1) | 1 : (top.level + 2) & ~1);
            const place = (entry) => {
                this.levels[i] = entry.level;
                this.types[i] = entry.override ?? type;
            };
            if (["LRE", "RLE", "LRO", "RLO"].includes(type)) {
                const level = up(type[0] === "R");
                if (level <= DEPTH && isolates === 0 && embeddings === 0) {
                    stack.push({ level, override: type[2] === "O" ? type[0] : undefined, isolate: false });
                } else if (isolates === 0) {
                    embeddings++;
                }
            } else if (ISOLATES.includes(type)) {
                place(top);
                const level = up(type === "RLI" || (type === "FSI" && this.firstStrong(i + 1, this.match(i)) === 1));
                if (level <= DEPTH && isolates === 0 && embeddings === 0) {
                    valid++;
                    stack.push({ level, override: undefined, isolate: true });
                } else {
                    isolates++;
                }
            } else if (type === "PDI") {
                if (isolates > 0) {
                    isolates--;
                } else if (valid > 0) {
                    embeddings = 0;
                    while (!stack[stack.length - 1].isolate) {
                        stack.pop();
                    }
                    stack.pop();
                    valid--;
                }
                place(stack[stack.length - 1]);
            } else if (type === "PDF") {
                if (isolates === 0 && embeddings > 0) {
                    embeddings--;
                } else if (isolates === 0 && !top.isolate && stack.length > 1) {
                    stack.pop();
                }
            } else if (type !== "BN") {
                place(top);
            }
        });
    }

    sequences() {
        // BD13
        const runs = [];
        this.live.forEach((i, at) => {
            if (at === 0 || this.levels[i] !== this.levels[this.live[at - 1]]) {
                runs.push([]);
            }
            runs[runs.length - 1].push(i);
        });
        const closed = new Set(this.matches.values());
        return runs.filter((run) => !closed.has(run[0])).map((run) => {
            const sequence = [...run];
            for (let end = this.matches.get(sequence[sequence.length - 1]); end !== undefined; end = this.matches.get(sequence[sequence.length - 1])) {
                sequence.push(...runs.find((item) => item[0] === end));
            }
            return sequence;
        });
    }

    ends(sequence) {
        // X10
        const [first, last] = [sequence[0], sequence[sequence.length - 1]];
        const before = this.live[this.live.indexOf(first) - 1];
        const after = ISOLATES.includes(this.original[last]) ? undefined : this.live[this.live.indexOf(last) + 1];
        const side = (own, other) => (Math.max(this.levels[own], other === undefined ? this.paragraph : this.levels[other]) % 2 === 1 ? "R" : "L");
        return [side(first, before), side(last, after)];
    }

    weak(sequence, [sos]) {
        // W1 to W7, each one over the whole sequence
        const get = (at) => this.types[sequence[at]];
        const each = (type, action) => sequence.forEach((i, at) => {
            if (this.types[i] === type) {
                this.types[i] = action(at) ?? type;
            }
        });
        const strong = (at) => {
            for (let i = at - 1; i >= 0; i--) {
                if (["L", "R", "AL"].includes(get(i))) {
                    return get(i);
                }
            }
            return sos;
        };
        each("NSM", (at) => (at === 0 ? sos : ["PDI", ...ISOLATES].includes(get(at - 1)) ? "ON" : get(at - 1)));
        each("EN", (at) => (strong(at) === "AL" ? "AN" : "EN"));
        each("AL", () => "R");
        each("ES", (at) => (get(at - 1) === "EN" && get(at + 1) === "EN" ? "EN" : undefined));
        each("CS", (at) => (get(at - 1) === get(at + 1) && ["EN", "AN"].includes(get(at - 1)) ? get(at - 1) : undefined));
        each("ET", (at) => {
            let end = at;
            while (get(end) === "ET") {
                end++;
            }
            return get(at - 1) === "EN" || get(end) === "EN" ? "EN" : undefined;
        });
        ["ES", "ET", "CS"].forEach((type) => each(type, () => "ON"));
        each("EN", (at) => (strong(at) === "L" ? "L" : "EN"));
    }

    neutral(sequence, [sos, eos]) {
        // N1 and N2
        const side = (at, end) => (at < 0 || at >= sequence.length ? end : this.types[sequence[at]] === "L" ? "L" : "R");
        for (let at = 0; at < sequence.length; at++) {
            let end = at;
            while (end < sequence.length && NEUTRAL.includes(this.types[sequence[end]])) {
                end++;
            }
            if (end > at) {
                const [before, after] = [side(at - 1, sos), side(end, eos)];
                const direction = before === after ? before : this.levels[sequence[at]] % 2 === 1 ? "R" : "L";
                sequence.slice(at, end).forEach((i) => {
                    this.types[i] = direction;
                });
                at = end;
            }
        }
    }

    order() {
        // L1 and L2 for one line: the positions of the characters that are not removed, from left to right.
        let trailing = true;
        for (const i of [...this.live].reverse()) {
            const type = this.original[i];
            trailing = type === "S" || (trailing && NEUTRAL.includes(type) && type !== "ON");
            if (trailing) {
                this.levels[i] = this.paragraph;
            }
        }
        const line = [...this.live];
        for (let level = Math.max(...line.map((i) => this.levels[i]), 0); level > 0; level--) {
            for (let at = 0; at < line.length; at++) {
                let end = at;
                while (end < line.length && this.levels[line[end]] >= level) {
                    end++;
                }
                if (end > at) {
                    line.splice(at, end - at, ...line.slice(at, end).reverse());
                    at = end;
                }
            }
        }
        return line;
    }
}
