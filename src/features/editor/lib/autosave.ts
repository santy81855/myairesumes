// Autosave logic, kept free of React so it can be unit-tested.

/** Stable hash of a document's information (key order does not matter). */
export const hashInformation = (value: unknown): string => {
    const stable = (v: any): string =>
        Array.isArray(v)
            ? `[${v.map(stable).join(",")}]`
            : v && typeof v === "object"
              ? `{${Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(",")}}`
              : JSON.stringify(v ?? null);
    const text = stable(value);
    let hash = 0x811c9dc5; // FNV-1a
    for (let i = 0; i < text.length; i++) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193);
    }
    return `${(hash >>> 0).toString(16)}:${text.length}`;
};

/** What this device last knew about a document's saved state. */
export type SyncRecord = { savedHash: string; serverUpdatedAt: string; draft?: unknown; draftEditedAt?: string };

/**
 * Which version to open: the saved (server) one, the local copy (unsaved edits made on
 * top of the current saved version), or a conflict (a local copy whose history is
 * unknown or based on an older saved version; the user decides).
 */
export const decideInitialDocument = ({
    server,
    local,
    sync,
}: {
    server: { information: unknown; updatedAt: string };
    local?: { information: unknown };
    sync?: SyncRecord;
}): "server" | "local" | "conflict" => {
    if (!local) return "server";
    if (hashInformation(local.information) === hashInformation(server.information)) return "server";
    if (sync && sync.serverUpdatedAt === server.updatedAt) return "local";
    return "conflict";
};

export type SaveResult = { updatedAt: string } | { conflict: true; updatedAt?: string } | { error: string };
export type SaveState = "saved" | "unsaved" | "saving" | "error" | "conflict";
export type SaveStatus = { state: SaveState; savedAt?: string; message?: string };

const RETRY_DELAYS = [5_000, 15_000, 60_000];

export const createAutosaver = ({
    save,
    onStatus,
    onSaved,
    onBaseline,
    savedHash,
    baseUpdatedAt,
    delayMs = 1500,
}: {
    save: (information: unknown, baseUpdatedAt: string) => Promise<SaveResult>;
    onStatus: (status: SaveStatus) => void;
    onSaved: (result: { information: unknown; updatedAt: string; hash: string }) => void;
    /** Called when the first scheduled version becomes the saved baseline. */
    onBaseline?: (hash: string) => void;
    /** Hash of the saved version; omit to use the first scheduled version. */
    savedHash?: string;
    baseUpdatedAt: string;
    delayMs?: number;
}) => {
    let latest: unknown;
    let latestHash = savedHash;
    let lastSavedHash: string | undefined = savedHash;
    let base = baseUpdatedAt;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let inFlight: Promise<void> | undefined;
    let failures = 0;
    let conflicted = false;
    let theirUpdatedAt: string | undefined;

    const status = (state: SaveState, extra: Partial<SaveStatus> = {}) => onStatus({ state, ...extra });
    const clear = () => { if (timer) clearTimeout(timer); timer = undefined; };

    const run = async (): Promise<void> => {
        clear();
        if (conflicted || latestHash === lastSavedHash) return;
        if (inFlight) { await inFlight; return run(); }
        const information = latest;
        const hash = latestHash as string; // set by schedule() before any save
        status("saving");
        inFlight = (async () => {
            try {
                const result = await save(information, base);
                if ("conflict" in result) {
                    conflicted = true;
                    theirUpdatedAt = result.updatedAt;
                    status("conflict", { message: "This document was changed somewhere else." });
                    return;
                }
                if ("error" in result) throw new Error(result.error);
                failures = 0;
                lastSavedHash = hash;
                base = result.updatedAt;
                onSaved({ information, updatedAt: result.updatedAt, hash });
                if (latestHash === lastSavedHash) status("saved", { savedAt: result.updatedAt });
                else status("unsaved");
            } catch (error) {
                const delay = RETRY_DELAYS[Math.min(failures, RETRY_DELAYS.length - 1)];
                failures++;
                status("error", { message: error instanceof Error ? error.message : "Couldn't save" });
                timer = setTimeout(run, delay);
            }
        })();
        await inFlight;
        inFlight = undefined;
        if (!conflicted && latestHash !== lastSavedHash && !timer) timer = setTimeout(run, delayMs);
    };

    return {
        /** Record the latest information; saves after `delayMs` without further edits. */
        schedule(information: unknown) {
            latest = information;
            latestHash = hashInformation(information);
            if (lastSavedHash === undefined) {
                lastSavedHash = latestHash;
                onBaseline?.(latestHash);
                status("saved", { savedAt: base });
                return;
            }
            if (conflicted) return;
            clear();
            if (latestHash === lastSavedHash) {
                if (!inFlight) status("saved");
                return;
            }
            status("unsaved");
            if (!inFlight) timer = setTimeout(run, delayMs);
        },
        /** Save now (e.g. the Save button or leaving the page). */
        flush: () => run(),
        /** Clear a conflict and save the local version over the other one. */
        overwrite(updatedAt = theirUpdatedAt) {
            conflicted = false;
            if (updatedAt) base = updatedAt;
            failures = 0;
            return run();
        },
        hasUnsavedChanges: () => latestHash !== lastSavedHash,
        /** Unsaved changes, or a save still on its way to the server. */
        hasPendingWork: () => latestHash !== lastSavedHash || inFlight !== undefined,
        dispose: clear,
    };
};
