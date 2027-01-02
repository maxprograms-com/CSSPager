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

export class Fetch {

    static async run(url: string): Promise<void> {
        const response: Response = await fetch(url, { redirect: "follow" });
        if (!response.ok) {
            throw new Error("HTTP " + response.status + " " + response.statusText);
        }
        const bytes: Uint8Array = new Uint8Array(await response.arrayBuffer());
        process.stdout.write(Buffer.from(bytes).toString("base64"));
    }
}

const url: string | undefined = process.argv[2];
if (url === undefined) {
    process.exitCode = 1;
} else {
    Fetch.run(url).catch((error: unknown): void => {
        // fetch() rejects with only "fetch failed", and what went wrong is in its cause.
        const cause: unknown = error instanceof Error ? error.cause ?? error : error;
        process.stderr.write(cause instanceof Error ? cause.message : String(cause));
        process.exitCode = 1;
    });
}
