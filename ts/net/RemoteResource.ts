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

import type { SpawnSyncReturns } from "node:child_process";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const TIMEOUT_MS: number = 30000;
const MAX_BUFFER: number = 256 * 1024 * 1024;

export class RemoteResource {

    private failed?: readonly [string, string];

    failure(url: string): string {
        return this.failed !== undefined && this.failed[0] === url && this.failed[1].length > 0 ? ": " + this.failed[1] : "";
    }

    retrieveBytes(url: string): Buffer | undefined {
        // Node has no synchronous HTTP request, so the fetch runs in a child process that writes the bytes as base64.
        const fetchScript: string = fileURLToPath(new URL("./Fetch.js", import.meta.url));
        const result: SpawnSyncReturns<string> = spawnSync(process.execPath, [fetchScript, url], {
            encoding: "utf8",
            maxBuffer: MAX_BUFFER,
            timeout: TIMEOUT_MS
        });
        if (result.error !== undefined || result.status !== 0) {
            this.failed = [url, result.error?.message ?? result.stderr.trim()];
            return undefined;
        }
        return Buffer.from(result.stdout.trim(), "base64");
    }
}
