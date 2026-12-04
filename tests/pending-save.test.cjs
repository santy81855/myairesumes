const assert = require("node:assert/strict");
const { test, beforeEach } = require("node:test");
const { load } = require("./helpers/load.cjs");

const store = new Map();
globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
};
const { markPendingSave, clearPendingSave, takeRecentPendingSaves } = load("src/features/editor/lib/pendingSave.ts");

beforeEach(() => store.clear());

test("a save left pending is reported once, then forgotten", () => {
    markPendingSave("doc1", 1000);
    assert.deepEqual(takeRecentPendingSaves(2000), ["doc1"]);
    assert.deepEqual(takeRecentPendingSaves(2100), [], "taken");
});

test("a save that finished is not reported", () => {
    markPendingSave("doc1", 1000);
    markPendingSave("doc2", 1000);
    clearPendingSave("doc1");
    assert.deepEqual(takeRecentPendingSaves(2000), ["doc2"]);
});

test("old marks are ignored (the save has long landed)", () => {
    markPendingSave("doc1", 1000);
    assert.deepEqual(takeRecentPendingSaves(1000 + 60_000), []);
});

test("broken or missing storage never throws", () => {
    store.set("pendingSaves", "{not json");
    assert.deepEqual(takeRecentPendingSaves(1000), []);
    const saved = globalThis.localStorage;
    globalThis.localStorage = undefined;
    try {
        assert.doesNotThrow(() => markPendingSave("doc1"));
        assert.deepEqual(takeRecentPendingSaves(), []);
    } finally { globalThis.localStorage = saved; }
});
