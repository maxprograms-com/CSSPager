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

export class NamedValues<T> {

    private readonly entries: Map<string, T> = new Map<string, T>();
    private readonly page: Map<string, Array<T>> = new Map<string, Array<T>>();
    private readonly atStart: Set<string> = new Set<string>();

    copy(): NamedValues<T> {
        const copy: NamedValues<T> = new NamedValues<T>();
        for (const [name, value] of this.entries) {
            copy.entries.set(name, value);
        }
        for (const [name, values] of this.page) {
            copy.page.set(name, [...values]);
        }
        for (const name of this.atStart) {
            copy.atStart.add(name);
        }
        return copy;
    }

    nextPage(): void {
        // CSS Content 3 §2.7.2: "The entry value for a page is the assignment in effect at the end of the previous page."
        for (const [name, values] of this.page) {
            this.entries.set(name, values[values.length - 1]);
        }
        this.page.clear();
        this.atStart.clear();
    }

    assign(name: string, value: T, first: boolean): void {
        let values: Array<T> | undefined = this.page.get(name);
        if (values === undefined) {
            values = [];
            this.page.set(name, values);
            if (first) {
                this.atStart.add(name);
            }
        }
        values.push(value);
    }

    value(name: string, which: string): T | undefined {
        const assigned: Array<T> | undefined = this.page.get(name);
        const entry: T | undefined = this.entries.get(name);
        switch (which) {
            case "start":
                return assigned !== undefined && this.atStart.has(name) ? assigned[0] : entry;
            case "last":
                return assigned === undefined ? entry : assigned[assigned.length - 1];
            case "first-except":
                return assigned === undefined ? entry : undefined;
            default:
                return assigned === undefined ? entry : assigned[0];
        }
    }
}
