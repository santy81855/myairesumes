const assert = require("node:assert/strict");
const { test, beforeEach } = require("node:test");
const { load } = require("./helpers/load.cjs");
const { createFakePrisma } = require("./helpers/fake-prisma.cjs");
const { parseTailorSuggestions, applySuggestions, buildTailorMessages } = load("src/features/editor/lib/tailor.ts");

const information = {
    summary: "Engineer who builds web tools.",
    jobDescription: "We need React, TypeScript and accessibility experience.",
    jobTitle: "Frontend Engineer",
    experienceArray: [
        { company: "Acme", position: "Developer", bullets: ["Built web apps for 3 clinics", "Fixed bugs"] },
        { company: "Beta", position: "Intern", bullets: ["Wrote tests"] },
    ],
    skillArray: ["React"],
};

const reply = (o) => JSON.stringify(o);

test("valid suggestions are kept with their before and after text", () => {
    const s = parseTailorSuggestions(reply({
        summary: { text: "Frontend engineer who builds accessible web tools in React.", reason: "Names the posting's focus." },
        bullets: [{ experience: 0, bullet: 0, text: "Built React web apps for 3 clinics", reason: "Mentions React." }],
    }), information);
    assert.equal(s.length, 2);
    assert.deepEqual(s.map((x) => x.kind), ["summary", "bullet"]);
    assert.equal(s[1].before, "Built web apps for 3 clinics");
    assert.equal(s[1].after, "Built React web apps for 3 clinics");
    assert.equal(s[1].label, "Acme · Developer");
    assert.equal(new Set(s.map((x) => x.id)).size, 2);
});

test("suggestions pointing nowhere, unchanged, empty or far too long are dropped", () => {
    const s = parseTailorSuggestions(reply({
        bullets: [
            { experience: 5, bullet: 0, text: "x" },
            { experience: 0, bullet: 9, text: "x" },
            { experience: 0, bullet: 1, text: "Fixed bugs" },
            { experience: 1, bullet: 0, text: "   " },
            { experience: 1, bullet: 0, text: "Wrote tests ".repeat(40) },
            { experience: "0", bullet: 1, text: "Fixed UI bugs in React" },
        ],
    }), information);
    assert.deepEqual(s.map((x) => x.after), ["Fixed UI bugs in React"]);
});

test("suggestions that invent numbers are dropped", () => {
    const s = parseTailorSuggestions(reply({
        summary: { text: "Engineer with 10 years of experience building web tools." },
        bullets: [
            { experience: 0, bullet: 1, text: "Fixed 40% more bugs" },
            { experience: 0, bullet: 0, text: "Built React web apps for 3 clinics" },
        ],
    }), information);
    assert.deepEqual(s.map((x) => x.after), ["Built React web apps for 3 clinics"]);
});

test("a reply that isn't JSON is an error, an empty one is no suggestions", () => {
    assert.throws(() => parseTailorSuggestions("Sure! Here are", information), /couldn't read/i);
    assert.deepEqual(parseTailorSuggestions("{}", information), []);
});

test("only accepted suggestions are applied, and the original is not changed", () => {
    const s = parseTailorSuggestions(reply({
        summary: { text: "Frontend engineer who builds web tools in React." },
        bullets: [
            { experience: 0, bullet: 1, text: "Fixed React UI bugs" },
            { experience: 1, bullet: 0, text: "Wrote TypeScript tests" },
        ],
    }), information);
    const next = applySuggestions(information, s, [s[1].id, s[2].id]);
    assert.equal(next.summary, information.summary);
    assert.deepEqual(next.experienceArray[0].bullets, ["Built web apps for 3 clinics", "Fixed React UI bugs"]);
    assert.deepEqual(next.experienceArray[1].bullets, ["Wrote TypeScript tests"]);
    assert.deepEqual(information.experienceArray[0].bullets, ["Built web apps for 3 clinics", "Fixed bugs"]);
    assert.equal(applySuggestions(information, s, []), information);
});

test("a suggestion is skipped if its text changed since it was made", () => {
    const s = parseTailorSuggestions(reply({ bullets: [{ experience: 0, bullet: 1, text: "Fixed React UI bugs" }] }), information);
    const edited = { ...information, experienceArray: [{ ...information.experienceArray[0], bullets: ["Built web apps for 3 clinics", "Fixed many bugs"] }, information.experienceArray[1]] };
    assert.deepEqual(applySuggestions(edited, s, [s[0].id]).experienceArray[0].bullets[1], "Fixed many bugs");
});

test("the prompt carries the posting, numbered bullets and the honesty rules", () => {
    const [system, user] = buildTailorMessages(information);
    assert.equal(system.role, "system");
    assert.match(system.content, /never add/i);
    assert.match(system.content, /json/i);
    assert.match(user.content, /React, TypeScript and accessibility/);
    assert.match(user.content, /"experience":0/);
    assert.match(user.content, /Fixed bugs/);
});

// ---------- route ----------
let prisma, sessionUserId, openaiCalls, openaiReply;
beforeEach(() => {
    sessionUserId = "alice";
    openaiCalls = [];
    openaiReply = reply({ bullets: [{ experience: 0, bullet: 1, text: "Fixed React UI bugs" }] });
    prisma = createFakePrisma({
        user: [{ id: "alice", status: "free" }, { id: "bob", status: "pro" }],
        resume: [
            { id: "r-alice", userId: "alice", updatedAt: new Date(), information },
            { id: "r-empty", userId: "alice", updatedAt: new Date(), information: { ...information, jobDescription: " " } },
            { id: "r-bob", userId: "bob", updatedAt: new Date(), information },
        ],
    });
});
const route = () => {
    process.env.OPEN_AI_API_KEY = "test";
    const openai = class { constructor() { this.chat = { completions: { create: async (args) => {
        openaiCalls.push(args);
        return { choices: [{ message: { content: openaiReply } }] };
    } } }; } };
    return load("src/app/api/tailor/route.ts", {
        "@/lib/prisma": { get prisma() { return prisma; } },
        "@/features/authentication/lib/auth": { validateRequest: async () => (sessionUserId ? { user: { id: sessionUserId } } : { user: null }) },
        openai: { __esModule: true, default: openai },
    });
};
const post = (r, body) => r.POST(new Request("https://site.test/api/tailor", { method: "POST", body: JSON.stringify(body) }));

test("tailor route: sign-in, ownership and a job description are required", async () => {
    const r = route();
    sessionUserId = null;
    assert.equal((await post(r, { documentId: "r-alice" })).status, 401);
    sessionUserId = "alice";
    assert.equal((await post(r, { documentId: "r-bob" })).status, 404);
    const empty = await post(r, { documentId: "r-empty" });
    assert.equal(empty.status, 400);
    assert.match((await empty.json()).error, /job description/i);
    assert.equal(openaiCalls.length, 0);
});

test("tailor route returns validated suggestions as JSON", async () => {
    const res = await post(route(), { documentId: "r-alice" });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.suggestions.length, 1);
    assert.equal(body.suggestions[0].after, "Fixed React UI bugs");
    assert.match(res.headers.get("X-AI-Remaining") ?? "", /^\d+$/);
    assert.equal(openaiCalls[0].response_format.type, "json_object");
    assert.match(openaiCalls[0].user, /^[0-9a-f]{32}$/);
});

test("tailor route shares the AI rate limit", async () => {
    const r = route();
    let last;
    for (let i = 0; i < 20; i++) { last = await post(r, { documentId: "r-alice" }); if (last.status === 429) break; }
    assert.equal(last.status, 429);
    assert.match((await last.json()).error, /try again in/i);
});

test("tailor route reports an unreadable AI reply without crashing", async () => {
    openaiReply = "not json";
    const res = await post(route(), { documentId: "r-alice" });
    assert.equal(res.status, 502);
});
