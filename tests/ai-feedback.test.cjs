const assert = require("node:assert/strict");
const { test, beforeEach } = require("node:test");
const { load } = require("./helpers/load.cjs");
const { createFakePrisma } = require("./helpers/fake-prisma.cjs");

let prisma, sessionUserId;
beforeEach(() => {
    sessionUserId = "alice";
    prisma = createFakePrisma({ user: [{ id: "alice" }, { id: "bob" }] });
});
const actions = () => load("src/features/editor/actions/aiFeedback.ts", {
    "@/lib/prisma": { get prisma() { return prisma; } },
    "@/features/authentication/lib/auth": { validateRequest: async () => (sessionUserId ? { user: { id: sessionUserId } } : { user: null }) },
});
const vote = { promptId: "experienceBullet", operation: "generate", rating: 1, output: "Built a scheduler." };

test("a vote is stored for the signed-in user", async () => {
    const r = await actions().sendAIFeedback(vote);
    assert.equal(r.ok, true);
    const [row] = prisma.aIFeedback.rows;
    assert.deepEqual([row.userId, row.promptId, row.operation, row.rating, row.output], ["alice", "experienceBullet", "generate", 1, "Built a scheduler."]);
    assert.equal(r.id, row.id);
});

test("changing a vote updates it instead of adding another, and only for its owner", async () => {
    const a = actions();
    const { id } = await a.sendAIFeedback(vote);
    assert.equal((await a.sendAIFeedback({ ...vote, rating: -1, id })).ok, true);
    assert.equal(prisma.aIFeedback.rows.length, 1);
    assert.equal(prisma.aIFeedback.rows[0].rating, -1);
    sessionUserId = "bob";
    const other = await a.sendAIFeedback({ ...vote, rating: 1, id });
    assert.equal(prisma.aIFeedback.rows[0].rating, -1, "bob can't change alice's vote");
    assert.equal(prisma.aIFeedback.rows.length, 2, "bob's vote is stored as his own");
    assert.equal(other.ok, true);
});

test("invalid votes are rejected", async () => {
    const a = actions();
    for (const bad of [{ ...vote, rating: 5 }, { ...vote, promptId: "nope" }, { ...vote, operation: "x" }, null]) {
        assert.equal((await a.sendAIFeedback(bad)).ok, false);
    }
    sessionUserId = null;
    assert.equal((await a.sendAIFeedback(vote)).ok, false);
    assert.equal(prisma.aIFeedback.rows.length, 0);
});

test("long output is trimmed before storing", async () => {
    await actions().sendAIFeedback({ ...vote, output: "x".repeat(10_000) });
    assert.equal(prisma.aIFeedback.rows[0].output.length, 2000);
});

test("votes are rate-limited per user", async () => {
    const a = actions();
    let last;
    for (let i = 0; i < 80; i++) last = await a.sendAIFeedback(vote);
    assert.equal(last.ok, false);
    assert.ok(prisma.aIFeedback.rows.length <= 60);
});

test("before the table exists, voting fails quietly", async () => {
    prisma.aIFeedback.create = async () => { const e = new Error("The table `public.AIFeedback` does not exist"); e.code = "P2021"; throw e; };
    const r = await actions().sendAIFeedback(vote);
    assert.deepEqual(r, { ok: false, unavailable: true });
});
