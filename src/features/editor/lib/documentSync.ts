import type { SyncRecord } from "@/features/editor/lib/autosave";

const KEY = "documentSync";

const readAll = (): Record<string, SyncRecord> => {
    try {
        return JSON.parse(window.localStorage.getItem(KEY) || "{}");
    } catch {
        return {};
    }
};

/** What this device knows about a document's last save. */
export const readSync = (id: string): SyncRecord | undefined => readAll()[id];

export const writeSync = (id: string, record: SyncRecord | undefined) => {
    try {
        const all = readAll();
        if (record) all[id] = record;
        else delete all[id];
        window.localStorage.setItem(KEY, JSON.stringify(all));
    } catch {
        // Storage full or blocked: autosave still works, only draft recovery is lost.
    }
};
