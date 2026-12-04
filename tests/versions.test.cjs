const assert = require("node:assert/strict");
const { test, beforeEach } = require("node:test");
const { load } = require("./helpers/load.cjs");
const { createFakePrisma } = require("./helpers/fake-prisma.cjs");

let prisma, sessionUserId;
const MIN = 60_000;
beforeEach(() => {
    sessionUserId = "alice";
    prisma = createFakePrisma({
        user: [
            { id: "alice", status: "pro", numberResumes: 1, numberCoverLetters: 1 },
            { id: "bob", status: "free", numberResumes: 1, numberCoverLetters: 0 },
        ],
        resume: [
            { id: "r1", userId: "alice", jobId: "j1", updatedAt: new Date("2026-12-01T00:00:00Z"), information: { documentName: "Main", template: "basic", summary: "v1" } },
            { id: "r-bob", userId: "bob", jobId: null, updatedAt: new Date("2026-12-01T00:00:00Z"), information: { documentName: "Bob", template: "basic", summary: "b" } },
        ],
        coverLetter: [{ id: "c1", userId: "alice", jobId: null, updatedAt: new Date("2026-12-01T00:00:00Z"), information: { documentName: "Letter", template: "basicL" } }],
    });
});
const stubs = () => ({
    "@/lib/prisma": { get prisma() { return prisma; } },
    "@/features/authentication/lib/auth": { validateRequest: async () => (sessionUserId ? { user: { id: sessionUserId } } : { user: null }) },
    "next/cache": { revalidateTag() {}, revalidatePath() {} },
    "next/navigation": { redirect(to) { throw new Error("redirect:" + to); } },
});
const lib = () => load("src/lib/versions.ts", stubs());
const actions = () => load("src/features/editor/actions/versions.ts", stubs());
const versions = () => prisma.documentVersion.rows;

// ---------- snapshot policy ----------
test("a snapshot is taken at most every 10 minutes, unless forced", async () => {
    const { recordVersion } = lib();
    const doc = { userId: "alice", documentId: "r1", type: "resume" };
    const t = Date.parse("2026-12-04T10:00:00Z");
    await recordVersion({ ...doc, information: { summary: "a" } }, { now: t });
    await recordVersion({ ...doc, information: { summary: "b" } }, { now: t + 5 * MIN });
    assert.equal(versions().length, 1);
    await recordVersion({ ...doc, information: { summary: "c" } }, { now: t + 11 * MIN });
    assert.equal(versions().length, 2);
    await recordVersion({ ...doc, information: { summary: "d" } }, { now: t + 12 * MIN, force: true });
    assert.equal(versions().length, 3);
});

test("a snapshot identical to the latest one is skipped, even when forced", async () => {
    const { recordVersion } = lib();
    const doc = { userId: "alice", documentId: "r1", type: "resume", information: { summary: "same" } };
    await recordVersion(doc, { now: 0 });
    await recordVersion(doc, { now: 60 * MIN, force: true });
    assert.equal(versions().length, 1);
});

test("only the newest 30 snapshots per document are kept", async () => {
    const { recordVersion, MAX_VERSIONS } = lib();
    for (let i = 0; i < MAX_VERSIONS + 5; i++) {
        await recordVersion({ userId: "alice", documentId: "r1", type: "resume", information: { n: i } }, { now: i * 11 * MIN });
    }
    await recordVersion({ userId: "alice", documentId: "c1", type: "coverLetter", information: { n: 0 } }, { now: 0 });
    assert.equal(versions().filter((v) => v.documentId === "r1").length, MAX_VERSIONS);
    assert.ok(!versions().some((v) => v.documentId === "r1" && v.information.n < 5), "the oldest are removed");
    assert.equal(versions().filter((v) => v.documentId === "c1").length, 1);
});

test("without the table, snapshots are skipped and saving still works", async () => {
    prisma.documentVersion.findMany = async () => { const e = new Error("The table `public.DocumentVersion` does not exist"); e.code = "P2021"; throw e; };
    const { recordVersion } = lib();
    assert.equal(await recordVersion({ userId: "alice", documentId: "r1", type: "resume", information: {} }), false);
    const editor = load("src/features/editor/actions/document.ts", stubs());
    const form = new FormData();
    form.set("document", JSON.stringify({ id: "r1", information: { documentName: "Main", template: "basic", summary: "v2" } }));
    const res = await editor.updateResume(form);
    assert.ok(res.updatedAt, JSON.stringify(res));
});

test("saving a resume snapshots the version it replaces", async () => {
    const editor = load("src/features/editor/actions/document.ts", stubs());
    const form = new FormData();
    form.set("document", JSON.stringify({ id: "r1", information: { documentName: "Main", template: "basic", summary: "v2" } }));
    await editor.updateResume(form);
    assert.equal(versions().length, 1);
    assert.equal(versions()[0].information.summary, "v1");
    assert.equal(versions()[0].documentId, "r1");
    assert.equal(versions()[0].userId, "alice");
});

// ---------- listing, viewing, restoring ----------
const seedVersions = () => {
    prisma.documentVersion.rows.push(
        { id: "v-old", userId: "alice", documentId: "r1", type: "resume", createdAt: new Date("2026-12-02T09:00:00Z"), information: { template: "nova", summary: "old" } },
        { id: "v-new", userId: "alice", documentId: "r1", type: "resume", createdAt: new Date("2026-12-03T09:00:00Z"), information: { template: "basic", summary: "newer" } },
        { id: "v-bob", userId: "bob", documentId: "r-bob", type: "resume", createdAt: new Date("2026-12-03T09:00:00Z"), information: {} },
    );
};

test("versions are listed newest first, only for the owner's document", async () => {
    seedVersions();
    const a = actions();
    const list = await a.listVersions("resume", "r1");
    assert.deepEqual(list.versions.map((v) => v.id), ["v-new", "v-old"]);
    assert.equal(list.versions[1].template, "nova");
    assert.equal(list.versions[0].information, undefined, "the list is light");
    assert.deepEqual((await a.listVersions("resume", "r-bob")).versions, []);
    sessionUserId = null;
    assert.equal((await a.listVersions("resume", "r1")).error, "Unauthorized");
});

test("a version's content is only readable by its owner", async () => {
    seedVersions();
    const a = actions();
    assert.equal((await a.getVersion("v-old")).information.summary, "old");
    assert.equal((await a.getVersion("v-bob")).error, "Version not found");
});

test("restoring keeps the current version in history, then replaces it", async () => {
    seedVersions();
    const a = actions();
    const res = await a.restoreVersion("v-old");
    assert.equal(res.ok, true);
    const r1 = prisma.resume.rows.find((r) => r.id === "r1");
    assert.equal(r1.information.summary, "old");
    assert.equal(r1.information.documentName, "Main", "the document keeps its name");
    const latest = versions().filter((v) => v.documentId === "r1").sort((x, y) => y.createdAt - x.createdAt)[0];
    assert.equal(latest.information.summary, "v1", "the replaced version is in history");
    assert.equal((await a.restoreVersion("v-bob")).error, "Version not found");
});

// ---------- duplicate ----------
test("duplicating copies the content under a new name, without the job link", async () => {
    const res = await actions().duplicateDocument("resume", "r1");
    assert.ok(res.id);
    const copy = prisma.resume.rows.find((r) => r.id === res.id);
    assert.equal(copy.userId, "alice");
    assert.equal(copy.jobId, undefined);
    assert.equal(copy.information.documentName, "Copy of Main");
    assert.equal(copy.information.summary, "v1");
    assert.equal(prisma.user.rows[0].numberResumes, 2);
    const letter = await actions().duplicateDocument("coverLetter", "c1");
    assert.ok(prisma.coverLetter.rows.find((r) => r.id === letter.id));
});

test("duplicating respects ownership and the free plan's limit", async () => {
    assert.equal((await actions().duplicateDocument("resume", "r-bob")).error, "Document not found");
    sessionUserId = "bob";
    const res = await actions().duplicateDocument("resume", "r-bob");
    assert.match(res.error, /upgrade/i);
    assert.equal(prisma.resume.rows.length, 2);
    assert.equal((await actions().duplicateDocument("nope", "r-bob")).error, "Document not found");
});
