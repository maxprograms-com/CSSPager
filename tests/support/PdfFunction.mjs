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

import { PdfStream } from "./PdfFile.mjs";
import { PdfKeyword, PdfLexer } from "./PdfLexer.mjs";

export class Calculator {
    // ISO 32000-2, 7.10.5: the operators of table 42.
    constructor(data) {
        const lexer = new PdfLexer(data, 0);
        if (lexer.next().value !== "{") {
            throw new Error("A calculator function starts with a brace");
        }
        this.program = this.procedure(lexer);
    }

    procedure(lexer) {
        const items = [];
        for (;;) {
            const token = lexer.next();
            if (!(token instanceof PdfKeyword)) {
                items.push(token);
            } else if (token.value === "{") {
                items.push(this.procedure(lexer));
            } else if (token.value === "}") {
                return items;
            } else if (token.value === "") {
                throw new Error("A calculator function ends with a brace");
            } else {
                items.push(token.value);
            }
        }
    }

    run(inputs) {
        const stack = [...inputs];
        this.execute(this.program, stack);
        return stack;
    }

    execute(items, stack) {
        for (const item of items) {
            if (typeof item !== "string") {
                stack.push(item);
            } else if (item === "if") {
                const [condition, action] = this.take(stack, 2, item);
                if (condition) {
                    this.execute(action, stack);
                }
            } else if (item === "ifelse") {
                const [condition, first, second] = this.take(stack, 3, item);
                this.execute(condition ? first : second, stack);
            } else if (!this.arrange(item, stack)) {
                this.compute(item, stack);
            }
        }
    }

    take(stack, count, operator) {
        if (stack.length < count) {
            throw new Error("Not enough operands for " + operator);
        }
        return stack.splice(stack.length - count, count);
    }

    arrange(operator, stack) {
        switch (operator) {
            case "pop":
                this.take(stack, 1, operator);
                return true;
            case "exch":
                stack.push(...this.take(stack, 2, operator).reverse());
                return true;
            case "dup":
                stack.push(stack[stack.length - 1]);
                return true;
            case "copy": {
                const [count] = this.take(stack, 1, operator);
                stack.push(...stack.slice(stack.length - count));
                return true;
            }
            case "index": {
                const [place] = this.take(stack, 1, operator);
                stack.push(stack[stack.length - 1 - place]);
                return true;
            }
            case "roll": {
                const [count, shift] = this.take(stack, 2, operator);
                const moved = this.take(stack, count, operator);
                const turn = count === 0 ? 0 : ((shift % count) + count) % count;
                stack.push(...moved.slice(count - turn), ...moved.slice(0, count - turn));
                return true;
            }
            default:
                return false;
        }
    }

    compute(operator, stack) {
        const angle = Math.PI / 180;
        const one = {
            abs: Math.abs, ceiling: Math.ceil, cos: (a) => Math.cos(a * angle), cvi: Math.trunc, cvr: (a) => a, floor: Math.floor, ln: Math.log,
            log: Math.log10, neg: (a) => -a, round: Math.round, sin: (a) => Math.sin(a * angle), sqrt: Math.sqrt, truncate: Math.trunc,
            not: (a) => (typeof a === "boolean" ? !a : ~a)
        };
        const logical = (a, booleans, numbers) => (typeof a === "boolean" ? booleans : numbers);
        const two = {
            add: (a, b) => a + b, sub: (a, b) => a - b, mul: (a, b) => a * b, div: (a, b) => a / b, idiv: (a, b) => Math.trunc(a / b),
            mod: (a, b) => a % b, exp: Math.pow, atan: (a, b) => (Math.atan2(a, b) / angle + 360) % 360,
            bitshift: (a, b) => (b >= 0 ? a << b : a >> -b), eq: (a, b) => a === b, ne: (a, b) => a !== b, ge: (a, b) => a >= b,
            gt: (a, b) => a > b, le: (a, b) => a <= b, lt: (a, b) => a < b, and: (a, b) => logical(a, a && b, a & b),
            or: (a, b) => logical(a, a || b, a | b), xor: (a, b) => logical(a, a !== b, a ^ b)
        };
        if (Object.hasOwn(one, operator)) {
            stack.push(one[operator](...this.take(stack, 1, operator)));
        } else if (Object.hasOwn(two, operator)) {
            stack.push(two[operator](...this.take(stack, 2, operator)));
        } else {
            throw new Error("A calculator function has no operator " + operator);
        }
    }
}

export class PdfFunction {
    constructor(file) {
        this.file = file;
    }

    evaluate(reference, inputs) {
        const file = this.file;
        const object = file.resolve(reference);
        if (Array.isArray(object)) {
            return object.flatMap((item) => this.evaluate(item, inputs));
        }
        const dict = object instanceof PdfStream ? object.dict : object;
        const get = (key) => file.resolve(dict.get(key));
        const list = (key) => {
            const value = get(key);
            return value === undefined ? undefined : value.map((item) => file.resolve(item));
        };
        const domain = list("Domain");
        const input = inputs.map((value, i) => Math.min(domain[2 * i + 1], Math.max(domain[2 * i], value)));
        const type = get("FunctionType");
        if (type === 2) {
            const c0 = list("C0") ?? [0];
            const c1 = list("C1") ?? [1];
            const n = get("N");
            return c0.map((value, i) => value + Math.pow(input[0], n) * (c1[i] - value));
        }
        if (type === 3) {
            const functions = get("Functions");
            const bounds = list("Bounds");
            const encode = list("Encode");
            let part = 0;
            while (part < bounds.length && input[0] >= bounds[part]) {
                part++;
            }
            const low = part === 0 ? domain[0] : bounds[part - 1];
            const high = part === bounds.length ? domain[1] : bounds[part];
            const from = encode[2 * part];
            const to = encode[2 * part + 1];
            const mapped = high === low ? from : from + ((input[0] - low) * (to - from)) / (high - low);
            return this.evaluate(functions[part], [mapped]);
        }
        if (type === 0) {
            return this.sampled(object, input, domain, list);
        }
        if (type === 4) {
            const range = list("Range");
            const outputs = new Calculator(object.data()).run(input);
            if (outputs.length !== range.length / 2 || outputs.some((value) => !Number.isFinite(value))) {
                throw new Error("A calculator function left " + JSON.stringify(outputs) + " for a range of " + range.length / 2 + " outputs");
            }
            return outputs.map((value, i) => Math.min(range[2 * i + 1], Math.max(range[2 * i], value)));
        }
        throw new Error("Unsupported PDF function type " + type);
    }

    sampled(stream, input, domain, list) {
        const range = list("Range");
        const size = list("Size");
        const bits = this.file.resolve(stream.dict.get("BitsPerSample"));
        const encode = list("Encode") ?? size.flatMap((value) => [0, value - 1]);
        const decode = list("Decode") ?? range;
        const data = stream.data();
        const outputs = range.length / 2;
        const sample = (index) => {
            let value = 0;
            let bit = index * bits;
            for (let i = 0; i < bits; i++, bit++) {
                value = value * 2 + ((data[bit >> 3] >> (7 - (bit & 7))) & 1);
            }
            return value;
        };
        const places = input.map((value, i) => {
            const span = domain[2 * i + 1] - domain[2 * i];
            const place = encode[2 * i] + ((value - domain[2 * i]) * (encode[2 * i + 1] - encode[2 * i])) / span;
            return Math.min(size[i] - 1, Math.max(0, place));
        });
        const result = [];
        for (let output = 0; output < outputs; output++) {
            let total = 0;
            for (let corner = 0; corner < 1 << places.length; corner++) {
                let weight = 1;
                let index = 0;
                let stride = 1;
                for (let i = 0; i < places.length; i++) {
                    const low = Math.floor(places[i]);
                    const fraction = places[i] - low;
                    const upper = (corner >> i) & 1;
                    weight *= upper === 1 ? fraction : 1 - fraction;
                    index += Math.min(size[i] - 1, low + upper) * stride;
                    stride *= size[i];
                }
                if (weight > 0) {
                    total += weight * sample(index * outputs + output);
                }
            }
            const maximum = Math.pow(2, bits) - 1;
            result.push(decode[2 * output] + (total * (decode[2 * output + 1] - decode[2 * output])) / maximum);
        }
        return result;
    }
}
