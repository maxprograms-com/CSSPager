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

export class Matrix {
    static identity() {
        return [1, 0, 0, 1, 0, 0];
    }

    static multiply(m, n) {
        return [
            m[0] * n[0] + m[1] * n[2],
            m[0] * n[1] + m[1] * n[3],
            m[2] * n[0] + m[3] * n[2],
            m[2] * n[1] + m[3] * n[3],
            m[4] * n[0] + m[5] * n[2] + n[4],
            m[4] * n[1] + m[5] * n[3] + n[5]
        ];
    }

    static apply(m, x, y) {
        return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
    }

    static scale(m) {
        return Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
    }

    static invert(m) {
        const det = m[0] * m[3] - m[1] * m[2];
        return [m[3] / det, -m[1] / det, -m[2] / det, m[0] / det, (m[2] * m[5] - m[3] * m[4]) / det, (m[1] * m[4] - m[0] * m[5]) / det];
    }
}

export class Box {
    constructor(x0, y0, x1, y1) {
        this.x0 = x0;
        this.y0 = y0;
        this.x1 = x1;
        this.y1 = y1;
    }

    static empty() {
        return new Box(Infinity, Infinity, -Infinity, -Infinity);
    }

    static everything() {
        return new Box(-Infinity, -Infinity, Infinity, Infinity);
    }

    static ofPoints(points) {
        const box = Box.empty();
        for (const [x, y] of points) {
            box.add(x, y);
        }
        return box;
    }

    add(x, y) {
        this.x0 = Math.min(this.x0, x);
        this.y0 = Math.min(this.y0, y);
        this.x1 = Math.max(this.x1, x);
        this.y1 = Math.max(this.y1, y);
    }

    union(other) {
        return new Box(Math.min(this.x0, other.x0), Math.min(this.y0, other.y0), Math.max(this.x1, other.x1), Math.max(this.y1, other.y1));
    }

    intersect(other) {
        return new Box(Math.max(this.x0, other.x0), Math.max(this.y0, other.y0), Math.min(this.x1, other.x1), Math.min(this.y1, other.y1));
    }

    isEmpty() {
        return !(this.x1 > this.x0 && this.y1 > this.y0);
    }

    get x() {
        return this.x0;
    }

    get y() {
        return this.y0;
    }

    get width() {
        return this.x1 - this.x0;
    }

    get height() {
        return this.y1 - this.y0;
    }
}
