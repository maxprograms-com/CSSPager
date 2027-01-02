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

export interface TexGraphicBox {
    width: number;
    height: number;
    depth: number;
}

export interface TexGraphicTransformation {
    box: TexGraphicBox;
    matrix: readonly [number, number, number, number, number, number];
}

export interface TexGraphicResize {
    transformation: TexGraphicTransformation;
    problems: ReadonlyArray<string>;
}

export class TexGraphicGeometry {

    rotate(box: TexGraphicBox, angle: number, origin: readonly [number, number]): TexGraphicTransformation {
        const cosine: number = Math.cos(angle);
        const sine: number = Math.sin(angle);
        const l: number = -origin[0];
        const r: number = box.width - origin[0];
        const h: number = box.height - origin[1];
        const d: number = -box.depth - origin[1];
        const px: (x: number, y: number) => number = (x: number, y: number): number => cosine * x - sine * y;
        const py: (x: number, y: number) => number = (x: number, y: number): number => sine * x + cosine * y;
        let left: number;
        let right: number;
        let bottom: number;
        let top: number;
        if (sine > 0 && cosine > 0) {
            top = py(r, h);
            right = px(r, d);
            left = px(l, h);
            bottom = py(l, d);
        } else if (sine > 0) {
            top = py(r, d);
            right = px(l, d);
            left = px(r, h);
            bottom = py(l, h);
        } else if (cosine < 0) {
            top = py(l, d);
            right = px(l, h);
            left = px(r, d);
            bottom = py(r, h);
        } else {
            top = py(l, h);
            right = px(r, h);
            left = px(l, d);
            bottom = py(r, d);
        }
        return {
            box: { width: right - left, height: top + origin[1], depth: -bottom - origin[1] },
            matrix: [cosine, sine, -sine, cosine, -px(origin[0], origin[1]) - left, origin[1] - py(origin[0], origin[1])]
        };
    }

    scale(box: TexGraphicBox, horizontal: number, vertical: number): TexGraphicTransformation {
        const width: number = Math.abs(horizontal) * box.width;
        const height: number = vertical < 0 ? -vertical * box.depth : vertical * box.height;
        const depth: number = vertical < 0 ? -vertical * box.height : vertical * box.depth;
        return {
            box: { width, height, depth },
            matrix: [horizontal, 0, 0, vertical, horizontal < 0 ? width : 0, 0]
        };
    }

    resize(box: TexGraphicBox, width: number | undefined, height: number | undefined, totalHeight: boolean): TexGraphicResize {
        const problems: Array<string> = [];
        const ratio: (target: number, original: number) => number = (target: number, original: number): number => {
            if (original !== 0) {
                return target / original;
            }
            problems.push("Division by 0");
            return target === 0 ? 0 : 1;
        };
        let horizontal: number = 1;
        let vertical: number = 1;
        if (width !== undefined && height !== undefined) {
            horizontal = ratio(width, box.width);
            vertical = ratio(height, totalHeight ? box.height + box.depth : box.height);
        } else if (width !== undefined) {
            horizontal = ratio(width, box.width);
            vertical = horizontal;
        } else if (height !== undefined) {
            vertical = ratio(height, totalHeight ? box.height + box.depth : box.height);
            horizontal = vertical;
        }
        return { transformation: this.scale(box, horizontal, vertical), problems };
    }
}
