const assert = require("node:assert/strict");
const { test, beforeEach } = require("node:test");
const { load } = require("./helpers/load.cjs");
const { createFakePrisma } = require("./helpers/fake-prisma.cjs");
const { normalizeImport, mergeIntoProfile, normalizeDate, countItems } = load("src/features/dashboard/lib/importResume.ts");

const source = `Jane Doe
jane@example.com | (555) 010-2030 | janedoe.dev
Software Engineer, Acme Corp, Jan 2020 - Present
- Built a patient scheduling system used by three clinics
- Led migration of billing services to TypeScript
Intern, Beta LLC, June 2018 - Aug 2019
State University, Bachelor of Science in Computer Science, 2014 - 2018
Skills: React, TypeScript, PostgreSQL
Projects: Clinic Finder (github.com/jane/clinic) - Search tool for nearby clinics`;

const reply = {
    firstName: "Jane", lastName: "Doe", email: "jane@example.com", phone: "(555) 010-2030", website: "janedoe.dev",
    work: [
        { company: "Acme Corp", position: "Software Engineer", startDate: "Jan 2020", endDate: "Present", summary: "",
          bullets: ["Built a patient scheduling system used by three clinics", "Led migration of billing services to TypeScript", "Increased revenue by 300% through blockchain synergies"] },
        { company: "Beta LLC", position: "Intern", startDate: "June 2018", endDate: "Aug 2019", bullets: [] },
        { company: "", position: "", bullets: [] },
    ],
    education: [{ schoolName: "State University", degreeType: "Bachelor of Science", degreeField: "Computer Science", startDate: "2014", endDate: "2018" }],
    skills: ["React", "TypeScript", "PostgreSQL", "React", ""],
    projects: [{ title: "Clinic Finder", link: "github.com/jane/clinic", summary: "Search tool for nearby clinics", bullets: [] }],
};

test("dates are normalized for the profile's date fields", () => {
    assert.equal(normalizeDate("Jan 2020"), "2020-01-01");
    assert.equal(normalizeDate("June 2018"), "2018-06-01");
    assert.equal(normalizeDate("2018-07"), "2018-07-01");
    assert.equal(normalizeDate("03/2021"), "2021-03-01");
    assert.equal(normalizeDate("2014"), "2014-01-01");
    assert.equal(normalizeDate("Present"), "Present");
    assert.equal(normalizeDate("current"), "Present");
    assert.equal(normalizeDate("someday"), "");
});

test("the AI's reply becomes clean profile items", () => {
    const r = normalizeImport(reply, source);
    assert.deepEqual([r.contact.firstName, r.contact.lastName, r.contact.email], ["Jane", "Doe", "jane@example.com"]);
    assert.equal(r.work.length, 2, "empty items are dropped");
    assert.deepEqual(r.work[0], {
        company: "Acme Corp", position: "Software Engineer", startDate: "2020-01-01", endDate: "Present", currentEmployer: true, summary: "",
        bullets: ["Built a patient scheduling system used by three clinics", "Led migration of billing services to TypeScript"],
    });
    assert.equal(r.education[0].endDate, "2018-01-01");
    assert.equal(r.education[0].currentEnrollment, false);
    assert.deepEqual(r.skills, ["React", "TypeScript", "PostgreSQL"]);
    assert.equal(r.projects[0].title, "Clinic Finder");
    assert.equal(countItems(r), 2 + 1 + 3 + 1);
});

test("text the source doesn't contain is dropped, so nothing is invented", () => {
    assert.ok(!normalizeImport(reply, source).work[0].bullets.some((b) => /blockchain/.test(b)), "an invented bullet is dropped");
    const r = normalizeImport({ ...reply, skills: ["React", "Kubernetes"], work: [{ ...reply.work[0], company: "Google" }] }, source);
    assert.deepEqual(r.skills, ["React"]);
    assert.equal(r.work.length, 0, "a company the source never names is dropped");
    assert.equal(normalizeImport({ email: "not-in-source@x.com" }, source).contact.email, "");
});

test("garbage replies give an empty import", () => {
    const empty = normalizeImport(null, source);
    assert.equal(countItems(empty), 0);
    assert.equal(countItems(normalizeImport({ work: "lots", skills: [1, {}] }, source)), 0);
});

test("lists are capped", () => {
    const many = { skills: Array.from({ length: 100 }, (_, i) => "React"), work: Array.from({ length: 40 }, () => reply.work[0]) };
    const r = normalizeImport(many, source);
    assert.ok(r.work.length <= 15);
    assert.ok(r.work[0].bullets.length <= 10);
});

test("merging adds new items, skips duplicates, and keeps ids sequential", () => {
    const basicInfo = {
        firstName: "J", lastName: "D", email: "old@x.com",
        work: [{ id: 1, company: "acme corp", position: "software engineer", bullets: [] }],
        education: [], skills: [{ id: 1, skill: "react" }], projects: [],
    };
    const r = normalizeImport(reply, source);
    const merged = mergeIntoProfile(basicInfo, { ...r, contact: { ...r.contact } }, { contact: false });
    assert.equal(merged.work.length, 2, "Acme is already there");
    assert.deepEqual(merged.work.map((w) => w.id), [1, 2]);
    assert.deepEqual(merged.skills.map((s) => s.skill), ["react", "TypeScript", "PostgreSQL"]);
    assert.deepEqual(merged.skills.map((s) => s.id), [1, 2, 3]);
    assert.equal(merged.education.length, 1);
    assert.equal(merged.projects[0].id, 1);
    assert.equal(merged.email, "old@x.com", "contact details are kept unless chosen");
    assert.equal(basicInfo.work.length, 1, "the original is not changed");
    assert.equal(mergeIntoProfile(basicInfo, r, { contact: true }).email, "jane@example.com");
    assert.equal(mergeIntoProfile({}, r, { contact: false }).work.length, 2, "an empty profile works too");
});

// ---------- route ----------
let prisma, sessionUserId, openaiReply, calls;
beforeEach(() => {
    sessionUserId = "alice";
    calls = 0;
    openaiReply = JSON.stringify(reply);
    prisma = createFakePrisma({ user: [{ id: "alice", status: "free", basicInfo: { work: [], education: [], skills: [], projects: [] } }] });
});
const route = () => {
    process.env.OPEN_AI_API_KEY = "test";
    const openai = class { constructor() { this.chat = { completions: { create: async (args) => { calls++; globalThis.__importArgs = args; return { choices: [{ message: { content: openaiReply } }] }; } } }; } };
    return load("src/app/api/import/route.ts", {
        "@/lib/prisma": { get prisma() { return prisma; } },
        "@/features/authentication/lib/auth": { validateRequest: async () => (sessionUserId ? { user: { id: sessionUserId } } : { user: null }) },
        openai: { __esModule: true, default: openai },
    });
};
const post = (r, body) => r.POST(new Request("https://site.test/api/import", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }));

test("import route: sign-in required, text required, size capped", async () => {
    const r = route();
    sessionUserId = null;
    assert.equal((await post(r, { text: source })).status, 401);
    sessionUserId = "alice";
    assert.equal((await post(r, { text: "  " })).status, 400);
    assert.equal((await post(r, { text: "x".repeat(40_000) })).status, 413);
    assert.equal((await post(r, "{bad")).status, 400);
    assert.equal(calls, 0);
});

test("import route returns grounded profile items", async () => {
    const res = await post(route(), { text: source });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.import.work.length, 2);
    assert.ok(!JSON.stringify(body).includes("blockchain"));
    assert.equal(globalThis.__importArgs.response_format.type, "json_object");
    assert.match(globalThis.__importArgs.messages[1].content, /patient scheduling/);
});

test("import route shares the AI limits and reports bad replies", async () => {
    openaiReply = "nope";
    assert.equal((await post(route(), { text: source })).status, 502);
    openaiReply = JSON.stringify(reply);
    const r = route();
    let last;
    for (let i = 0; i < 20; i++) { last = await post(r, { text: source }); if (last.status === 429) break; }
    assert.equal(last.status, 429);
});

// ---------- saving ----------
test("importing into the profile merges for the signed-in user only", async () => {
    const actions = load("src/features/dashboard/actions/importResume.ts", {
        "@/lib/prisma": { get prisma() { return prisma; } },
        "@/features/authentication/lib/auth": { validateRequest: async () => (sessionUserId ? { user: { id: sessionUserId } } : { user: null }) },
        "next/cache": { revalidateTag() {}, revalidatePath() {} },
        "next/navigation": { redirect(to) { throw new Error("redirect:" + to); } },
    });
    const r = normalizeImport(reply, source);
    const res = await actions.importToProfile(r, { contact: true });
    assert.equal(res.ok, true);
    const info = prisma.user.rows[0].basicInfo;
    assert.equal(info.work.length, 2);
    assert.equal(info.email, "jane@example.com");
    // Shapes are re-checked on the server; junk is ignored.
    await actions.importToProfile({ work: [{ company: 5 }], skills: ["<script>"], education: "x" }, { contact: false });
    assert.equal(prisma.user.rows[0].basicInfo.work.length, 2);
    sessionUserId = null;
    assert.equal((await actions.importToProfile(r, { contact: false })).ok, false);
});
