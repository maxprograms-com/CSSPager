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

export class FilterLight {

    readonly kind: "distant" | "point" | "spot";
    readonly azimuth: number;
    readonly elevation: number;
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly pointsAtX: number;
    readonly pointsAtY: number;
    readonly pointsAtZ: number;
    readonly exponent: number;
    readonly cone: number | undefined;
    private readonly axis: number[];

    constructor(kind: "distant" | "point" | "spot", azimuth: number, elevation: number, position: number[], pointsAt: number[], exponent: number, cone: number | undefined) {
        this.kind = kind;
        this.azimuth = azimuth;
        this.elevation = elevation;
        this.x = position[0];
        this.y = position[1];
        this.z = position[2];
        this.pointsAtX = pointsAt[0];
        this.pointsAtY = pointsAt[1];
        this.pointsAtZ = pointsAt[2];
        this.exponent = exponent;
        this.cone = cone;
        const sx: number = this.pointsAtX - this.x;
        const sy: number = this.pointsAtY - this.y;
        const sz: number = this.pointsAtZ - this.z;
        const length: number = Math.sqrt(sx * sx + sy * sy + sz * sz);
        this.axis = length > 0 ? [sx / length, sy / length, sz / length] : [0, 0, 0];
    }

    toward(x: number, y: number, z: number, out: number[]): void {
        if (this.kind === "distant") {
            const azimuth: number = this.azimuth * Math.PI / 180;
            const elevation: number = this.elevation * Math.PI / 180;
            out[0] = Math.cos(azimuth) * Math.cos(elevation);
            out[1] = Math.sin(azimuth) * Math.cos(elevation);
            out[2] = Math.sin(elevation);
            return;
        }
        const dx: number = this.x - x;
        const dy: number = this.y - y;
        const dz: number = this.z - z;
        const length: number = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (length === 0) {
            out[0] = 0;
            out[1] = 0;
            out[2] = 1;
            return;
        }
        out[0] = dx / length;
        out[1] = dy / length;
        out[2] = dz / length;
    }

    intensity(direction: number[]): number {
        if (this.kind !== "spot") {
            return 1;
        }
        const dot: number = -(direction[0] * this.axis[0] + direction[1] * this.axis[1] + direction[2] * this.axis[2]);
        if (dot <= 0) {
            return 0;
        }
        if (this.cone !== undefined && dot < Math.cos(Math.abs(this.cone) * Math.PI / 180)) {
            return 0;
        }
        return Math.pow(dot, this.exponent);
    }
}
