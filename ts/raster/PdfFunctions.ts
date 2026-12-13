/*******************************************************************************
 * Copyright (c) 2026 Maxprograms. All rights reserved.
 *
 * Licensed under the Business Source License 1.1 (the "License");
 * you may not use this file except in compliance with the License.
 *
 * Change Date: 2030-11-01
 * Change License: Mozilla Public License, v. 2.0
 *
 * Additional Use Grant:
 * You may make production use of the Licensed Work for personal use,
 * educational use, and academic research. "Personal use" means use by an
 * individual for their own purposes, and not on behalf of an employer, client
 * or other organization. You may also make production use of the Licensed Work
 * for trial purposes for a period of up to 30 days.
 *
 * You may obtain a copy of the License at https://spdx.org/licenses/BUSL-1.1.html
 * or in the LICENSE file provided in the root of this repository.
 *******************************************************************************/

import type { PdfObjectReader, PdfValue } from "./PdfObjectReader.js";

type Instruction = number | boolean | string | Array<Instruction>;

export class PdfFunctions {

    private readonly reader: PdfObjectReader;
    private readonly programs: Map<number, Array<Instruction>> = new Map<number, Array<Instruction>>();
    private readonly tables: Map<number, Buffer> = new Map<number, Buffer>();

    constructor(reader: PdfObjectReader) {
        this.reader = reader;
    }

    evaluate(value: PdfValue, inputs: ReadonlyArray<number>): Array<number> {
        // ISO 32000-2 §7.10: inputs are clipped to the Domain and outputs to the Range.
        const dictionary: Map<string, PdfValue> = this.reader.dictionary(value);
        const domain: ReadonlyArray<number> = this.reader.numbers(dictionary.get("/Domain"));
        const clipped: Array<number> = inputs.map((input: number, index: number): number => Math.min(domain[2 * index + 1], Math.max(domain[2 * index], input)));
        const type: number = dictionary.get("/FunctionType") as number;
        let result: Array<number>;
        if (type === 2) {
            const from: ReadonlyArray<number> = this.reader.numbers(dictionary.get("/C0"), [0]);
            const to: ReadonlyArray<number> = this.reader.numbers(dictionary.get("/C1"), [1]);
            const power: number = Math.pow(clipped[0], dictionary.get("/N") as number);
            result = from.map((low: number, index: number): number => low + power * (to[index] - low));
        } else if (type === 3) {
            result = this.stitched(dictionary, domain, clipped[0]);
        } else if (type === 0) {
            // A function of type 0 or 4 is a stream, which is always an indirect object.
            result = this.sampled((value as { object: number }).object, dictionary, domain, clipped);
        } else {
            result = this.calculated((value as { object: number }).object, clipped);
        }
        const range: ReadonlyArray<number> = this.reader.numbers(dictionary.get("/Range"));
        return range.length === 0 ? result : result.map((output: number, index: number): number => Math.min(range[2 * index + 1], Math.max(range[2 * index], output)));
    }

    private stitched(dictionary: Map<string, PdfValue>, domain: ReadonlyArray<number>, input: number): Array<number> {
        const functions: Array<PdfValue> = this.reader.resolve(dictionary.get("/Functions")) as Array<PdfValue>;
        const bounds: ReadonlyArray<number> = this.reader.numbers(dictionary.get("/Bounds"));
        const encode: ReadonlyArray<number> = this.reader.numbers(dictionary.get("/Encode"));
        let piece: number = 0;
        while (piece < bounds.length && input >= bounds[piece]) {
            piece++;
        }
        const low: number = piece === 0 ? domain[0] : bounds[piece - 1];
        const high: number = piece === bounds.length ? domain[1] : bounds[piece];
        const encoded: number = high > low ? encode[2 * piece] + (input - low) * (encode[2 * piece + 1] - encode[2 * piece]) / (high - low) : encode[2 * piece];
        return this.evaluate(functions[piece], [encoded]);
    }

    private sampled(object: number, dictionary: Map<string, PdfValue>, domain: ReadonlyArray<number>, inputs: ReadonlyArray<number>): Array<number> {
        // §7.10.2: multilinear interpolation between the samples around the input, the first input varying fastest.
        let data: Buffer | undefined = this.tables.get(object);
        if (data === undefined) {
            data = this.reader.decoded(object);
            this.tables.set(object, data);
        }
        const size: ReadonlyArray<number> = this.reader.numbers(dictionary.get("/Size"));
        const range: ReadonlyArray<number> = this.reader.numbers(dictionary.get("/Range"));
        const wide: boolean = dictionary.get("/BitsPerSample") === 16;
        const outputs: number = range.length / 2;
        const positions: Array<number> = inputs.map((input: number, index: number): number =>
            (input - domain[2 * index]) / (domain[2 * index + 1] - domain[2 * index]) * (size[index] - 1));
        const result: Array<number> = new Array<number>(outputs).fill(0);
        for (let corner: number = 0; corner < 1 << inputs.length; corner++) {
            let weight: number = 1;
            let offset: number = 0;
            let stride: number = 1;
            for (let index: number = 0; index < inputs.length; index++) {
                const base: number = Math.floor(positions[index]);
                const upper: boolean = (corner >> index & 1) === 1;
                const fraction: number = positions[index] - base;
                weight *= upper ? fraction : 1 - fraction;
                offset += Math.min(size[index] - 1, base + (upper ? 1 : 0)) * stride;
                stride *= size[index];
            }
            if (weight === 0) {
                continue;
            }
            for (let output: number = 0; output < outputs; output++) {
                const at: number = offset * outputs + output;
                const sample: number = wide ? data.readUInt16BE(at * 2) / 65535 : data[at] / 255;
                result[output] += weight * (range[2 * output] + sample * (range[2 * output + 1] - range[2 * output]));
            }
        }
        return result;
    }

    private calculated(object: number, inputs: ReadonlyArray<number>): Array<number> {
        let program: Array<Instruction> | undefined = this.programs.get(object);
        if (program === undefined) {
            const tokens: Array<PdfValue> = this.reader.tokens(this.reader.decoded(object).toString("latin1"));
            program = this.procedure(tokens, 1)[0];
            this.programs.set(object, program);
        }
        const stack: Array<Instruction> = [...inputs];
        this.run(program, stack);
        return stack as Array<number>;
    }

    private procedure(tokens: ReadonlyArray<PdfValue>, start: number): readonly [Array<Instruction>, number] {
        const result: Array<Instruction> = [];
        let index: number = start;
        while (index < tokens.length && tokens[index] !== "}") {
            if (tokens[index] === "{") {
                const [inner, end]: readonly [Array<Instruction>, number] = this.procedure(tokens, index + 1);
                result.push(inner);
                index = end + 1;
            } else {
                result.push(tokens[index] as Instruction);
                index++;
            }
        }
        return [result, index];
    }

    private run(program: Array<Instruction>, stack: Array<Instruction>): void {
        for (const instruction of program) {
            if (typeof instruction !== "string") {
                stack.push(instruction);
                continue;
            }
            this.operator(instruction, stack);
        }
    }

    private operator(name: string, stack: Array<Instruction>): void {
        // ISO 32000-2 §7.10.5, Table 42: the operators of a calculator function, with the angles of PostScript in degrees.
        const pop: () => number = (): number => stack.pop() as number;
        const binary: (apply: (first: number, second: number) => Instruction) => void = (apply: (first: number, second: number) => Instruction): void => {
            const second: number = pop();
            stack.push(apply(pop(), second));
        };
        switch (name) {
            case "add": binary((a: number, b: number): number => a + b); break;
            case "sub": binary((a: number, b: number): number => a - b); break;
            case "mul": binary((a: number, b: number): number => a * b); break;
            case "div": binary((a: number, b: number): number => a / b); break;
            case "idiv": binary((a: number, b: number): number => Math.trunc(a / b)); break;
            case "mod": binary((a: number, b: number): number => a % b); break;
            case "exp": binary((a: number, b: number): number => Math.pow(a, b)); break;
            case "atan": binary((a: number, b: number): number => (Math.atan2(a, b) * 180 / Math.PI + 360) % 360); break;
            case "abs": stack.push(Math.abs(pop())); break;
            case "neg": stack.push(-pop()); break;
            case "ceiling": stack.push(Math.ceil(pop())); break;
            case "floor": stack.push(Math.floor(pop())); break;
            case "round": stack.push(Math.floor(pop() + 0.5)); break;
            case "truncate": case "cvi": stack.push(Math.trunc(pop())); break;
            case "cvr": break;
            case "sqrt": stack.push(Math.sqrt(pop())); break;
            case "sin": stack.push(Math.sin(pop() * Math.PI / 180)); break;
            case "cos": stack.push(Math.cos(pop() * Math.PI / 180)); break;
            case "ln": stack.push(Math.log(pop())); break;
            case "log": stack.push(Math.log10(pop())); break;
            case "eq": binary((a: number, b: number): boolean => a === b); break;
            case "ne": binary((a: number, b: number): boolean => a !== b); break;
            case "gt": binary((a: number, b: number): boolean => a > b); break;
            case "ge": binary((a: number, b: number): boolean => a >= b); break;
            case "lt": binary((a: number, b: number): boolean => a < b); break;
            case "le": binary((a: number, b: number): boolean => a <= b); break;
            case "bitshift": binary((a: number, b: number): number => b >= 0 ? a << b : a >>> -b); break;
            case "and": case "or": case "xor": this.logical(name, stack); break;
            case "not": {
                const value: Instruction = stack.pop() as Instruction;
                stack.push(typeof value === "boolean" ? !value : ~(value as number));
                break;
            }
            case "if": {
                const body: Array<Instruction> = stack.pop() as Array<Instruction>;
                if (stack.pop() === true) {
                    this.run(body, stack);
                }
                break;
            }
            case "ifelse": {
                const other: Array<Instruction> = stack.pop() as Array<Instruction>;
                const body: Array<Instruction> = stack.pop() as Array<Instruction>;
                this.run(stack.pop() === true ? body : other, stack);
                break;
            }
            default: this.shuffle(name, stack);
        }
    }

    private logical(name: string, stack: Array<Instruction>): void {
        const second: Instruction = stack.pop() as Instruction;
        const first: Instruction = stack.pop() as Instruction;
        const a: number = Number(first);
        const b: number = Number(second);
        const result: number = name === "and" ? a & b : (name === "or" ? a | b : a ^ b);
        stack.push(typeof first === "boolean" ? result !== 0 : result);
    }

    private shuffle(name: string, stack: Array<Instruction>): void {
        if (name === "pop") {
            stack.pop();
        } else if (name === "dup") {
            stack.push(stack[stack.length - 1]);
        } else if (name === "exch") {
            const top: Instruction = stack.pop() as Instruction;
            const under: Instruction = stack.pop() as Instruction;
            stack.push(top, under);
        } else if (name === "copy") {
            const count: number = stack.pop() as number;
            stack.push(...stack.slice(stack.length - count));
        } else if (name === "index") {
            const depth: number = stack.pop() as number;
            stack.push(stack[stack.length - 1 - depth]);
        } else if (name === "roll") {
            const shift: number = stack.pop() as number;
            const count: number = stack.pop() as number;
            if (count > 0) {
                const moved: Array<Instruction> = stack.splice(stack.length - count, count);
                const turn: number = ((shift % count) + count) % count;
                stack.push(...moved.slice(count - turn), ...moved.slice(0, count - turn));
            }
        } else {
            throw new Error("The calculator function has the operator " + name);
        }
    }
}
