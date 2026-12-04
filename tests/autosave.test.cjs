const assert = require("node:assert/strict");
const { test, mock } = require("node:test");
const { load } = require("./helpers/load.cjs");

const { hashInformation, decideInitialDocument, createAutosaver } = load("src/features/editor/lib/autosave.ts");

const server = { information: { title: "A", template: "basic" }, updatedAt: "2026-12-01T10:00:00.000Z" };

test("hashInformation ignores key order and detects changes", () => {
    assert.equal(hashInformation({ a: 1, b: [1, { c: 2, d: 3 }] }), hashInformation({ b: [1, { d: 3, c: 2 }], a: 1 }));
    assert.notEqual(hashInformation({ a: 1 }), hashInformation({ a: 2 }));
});

test("with no local copy, or an identical one, the saved version is used", () => {
    assert.equal(decideInitialDocument({ server }), "server");
    assert.equal(decideInitialDocument({ server, local: { information: { template: "basic", title: "A" } } }), "server");
});

test("unsaved edits made on top of the current saved version are kept", () => {
    const sync = { savedHash: hashInformation(server.information), serverUpdatedAt: server.updatedAt };
    assert.equal(decideInitialDocument({ server, local: { information: { title: "B", template: "basic" } }, sync }), "local");
});

test("a local copy based on an older saved version, or with no history, is a conflict", () => {
    const local = { information: { title: "Old edit", template: "sharp" } };
    assert.equal(decideInitialDocument({ server, local }), "conflict", "legacy copy without history");
    const sync = { savedHash: "x", serverUpdatedAt: "2026-11-01T00:00:00.000Z" };
    assert.equal(decideInitialDocument({ server, local, sync }), "conflict", "server changed since");
});

const setup = (save) => {
    mock.timers.enable({ apis: ["setTimeout"] });
    const statuses = [];
    const saver = createAutosaver({
        save, delayMs: 1500, savedHash: hashInformation(server.information), baseUpdatedAt: server.updatedAt,
        onStatus: (status) => statuses.push(status.state),
        onSaved: () => {},
    });
    return { saver, statuses };
};
const tick = async (ms) => { mock.timers.tick(ms); for (let i = 0; i < 10; i++) await Promise.resolve(); };

test("edits are debounced into one save of the latest version", async (t) => {
    t.after(() => mock.timers.reset());
    const calls = [];
    const { saver, statuses } = setup(async (info, base) => { calls.push({ info, base }); return { updatedAt: "2026-12-01T10:05:00.000Z" }; });
    saver.schedule({ title: "B" });
    await tick(500);
    saver.schedule({ title: "BC" });
    await tick(1000);
    assert.equal(calls.length, 0, "still typing");
    await tick(600);
    assert.deepEqual(calls, [{ info: { title: "BC" }, base: server.updatedAt }]);
    assert.deepEqual(statuses, ["unsaved", "unsaved", "saving", "saved"]);
});

test("returning to the saved content needs no save", async (t) => {
    t.after(() => mock.timers.reset());
    let calls = 0;
    const { saver, statuses } = setup(async () => { calls++; return { updatedAt: "x" }; });
    saver.schedule({ title: "B", template: "basic" });
    saver.schedule({ ...server.information });
    await tick(2000);
    assert.equal(calls, 0);
    assert.equal(statuses.at(-1), "saved");
});

test("edits made while saving are saved next, with the new base version", async (t) => {
    t.after(() => mock.timers.reset());
    const calls = [];
    let finish;
    const { saver } = setup((info, base) => { calls.push({ info, base }); return new Promise((r) => { finish = r; }); });
    saver.schedule({ title: "B" });
    await tick(1500);
    saver.schedule({ title: "B2" });
    finish({ updatedAt: "v2" });
    await tick(0); // let the first save settle; the follow-up save is then debounced
    await tick(1500);
    assert.deepEqual(calls.map((c) => [c.info.title, c.base]), [["B", server.updatedAt], ["B2", "v2"]]);
});

test("a failed save shows an error and retries with backoff", async (t) => {
    t.after(() => mock.timers.reset());
    let attempts = 0;
    const { saver, statuses } = setup(async () => { attempts++; if (attempts < 3) throw new Error("network"); return { updatedAt: "v2" }; });
    saver.schedule({ title: "B" });
    await tick(1500);
    assert.equal(statuses.at(-1), "error");
    await tick(5000);
    assert.equal(attempts, 2);
    await tick(15000);
    assert.equal(attempts, 3);
    assert.equal(statuses.at(-1), "saved");
});

test("a conflict stops autosaving until resolved", async (t) => {
    t.after(() => mock.timers.reset());
    let attempts = 0;
    const { saver, statuses } = setup(async () => { attempts++; return { conflict: true }; });
    saver.schedule({ title: "B" });
    await tick(1500);
    assert.equal(statuses.at(-1), "conflict");
    saver.schedule({ title: "BC" });
    await tick(60000);
    assert.equal(attempts, 1);
});

test("flush saves immediately and resolves when done", async (t) => {
    t.after(() => mock.timers.reset());
    let calls = 0;
    const { saver } = setup(async () => { calls++; return { updatedAt: "v2" }; });
    saver.schedule({ title: "B" });
    await saver.flush();
    assert.equal(calls, 1);
    assert.equal(saver.hasUnsavedChanges(), false);
});

test("pending work covers unsaved edits and a save still in flight", async (t) => {
    t.after(() => mock.timers.reset());
    let finish;
    const { saver } = setup(() => new Promise((resolve) => { finish = () => resolve({ updatedAt: "v2" }); }));
    assert.equal(saver.hasPendingWork(), false);
    saver.schedule({ title: "B" });
    assert.equal(saver.hasPendingWork(), true, "unsaved edit");
    const done = saver.flush();
    await Promise.resolve();
    assert.equal(saver.hasUnsavedChanges(), true);
    finish();
    await done;
    assert.equal(saver.hasPendingWork(), false, "saved");
});

test("keeping my version after a conflict saves over the newer version", async (t) => {
    t.after(() => mock.timers.reset());
    const calls = [];
    const { saver, statuses } = setup(async (info, base) => {
        calls.push(base);
        return calls.length === 1 ? { conflict: true, updatedAt: "theirs" } : { updatedAt: "mine" };
    });
    saver.schedule({ title: "B" });
    await tick(1500);
    await saver.overwrite();
    assert.deepEqual(calls, [server.updatedAt, "theirs"]);
    assert.equal(statuses.at(-1), "saved");
});

test("without a known saved hash, the first version shown becomes the baseline (opening saves nothing)", async (t) => {
    t.after(() => mock.timers.reset());
    mock.timers.enable({ apis: ["setTimeout"] });
    let calls = 0;
    const baselines = [];
    const saver = createAutosaver({
        save: async () => { calls++; return { updatedAt: "v2" }; },
        onStatus: () => {}, onSaved: () => {}, onBaseline: (hash) => baselines.push(hash),
        baseUpdatedAt: server.updatedAt,
    });
    saver.schedule({ normalized: true });
    await tick(2000);
    assert.equal(calls, 0);
    assert.equal(baselines.length, 1);
    saver.schedule({ normalized: true, edited: true });
    await tick(2000);
    assert.equal(calls, 1);
});
