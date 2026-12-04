// Leaving the editor with a save still on its way: the next page (usually the dashboard)
// can load before the save lands, and a back navigation may even reload the page, so the
// editor can't refresh it. The editor leaves a mark; the dashboard refreshes once it sees it.

const KEY = "pendingSaves";
/** After this long the save has landed (or failed) and the mark means nothing. */
const MAX_AGE_MS = 30_000;

type Marks = Record<string, number>;

const storage = (): Storage | undefined => {
    try {
        return typeof localStorage === "undefined" ? undefined : localStorage;
    } catch {
        return undefined;
    }
};

const read = (): Marks => {
    try {
        const value = JSON.parse(storage()?.getItem(KEY) || "{}");
        return value && typeof value === "object" && !Array.isArray(value) ? value : {};
    } catch {
        return {};
    }
};

const write = (marks: Marks) => {
    try {
        const s = storage();
        if (!s) return;
        if (Object.keys(marks).length) s.setItem(KEY, JSON.stringify(marks));
        else s.removeItem(KEY);
    } catch {}
};

export const markPendingSave = (id: string, now = Date.now()) => write({ ...read(), [id]: now });

export const clearPendingSave = (id: string) => {
    const marks = read();
    if (!(id in marks)) return;
    delete marks[id];
    write(marks);
};

/** Ids of documents left with a recent pending save; clears every mark. */
export const takeRecentPendingSaves = (now = Date.now()): string[] => {
    const marks = read();
    write({});
    return Object.entries(marks)
        .filter(([, at]) => typeof at === "number" && now - at < MAX_AGE_MS)
        .map(([id]) => id);
};
