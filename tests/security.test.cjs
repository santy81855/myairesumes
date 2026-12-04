const assert = require("node:assert/strict");
const { test, beforeEach } = require("node:test");
const fs = require("node:fs");
const { load } = require("./helpers/load.cjs");
const { createFakePrisma } = require("./helpers/fake-prisma.cjs");

// Two users; "alice" is signed in for every test unless a test signs out.
let prisma;
let sessionUserId;
const resetDb = () => {
    prisma = createFakePrisma({
        user: [
            { id: "alice", email: "a@x.com", status: "free", hashedPassword: "secret-hash", numberResumes: 1,
              numberJobs: 1, numImageUploads: 0, imageUrl: "", basicInfo: { skills: [], work: [] } },
            { id: "bob", email: "b@x.com", status: "pro", hashedPassword: "bob-hash", numberResumes: 1,
              numberJobs: 1, numImageUploads: 0, imageUrl: "", basicInfo: { skills: [{ skill: "Go" }], work: [] } },
        ],
        resume: [
            { id: "r-alice", userId: "alice", jobId: null, updatedAt: new Date("2026-12-01T00:00:00Z"), information: { template: "basic", title: "A" } },
            { id: "r-bob", userId: "bob", jobId: "j-bob", updatedAt: new Date("2026-12-01T00:00:00Z"), information: { template: "nova", title: "B" } },
        ],
        coverLetter: [{ id: "c-bob", userId: "bob", jobId: null, updatedAt: new Date("2026-12-01T00:00:00Z"), information: { template: "basic" } }],
        job: [{ id: "j-bob", userId: "bob", companyName: "Acme", jobName: "Dev", information: {} }],
        subscription: [{ userId: "bob", stripeSubscriptionId: "sub_1", status: "active" }],
    });
};

class Redirect extends Error { constructor(to) { super(`redirect:${to}`); this.to = to; } }
const stubs = () => ({
    "@/lib/prisma": { get prisma() { return prisma; } },
    "@/features/authentication/lib/auth": {
        validateRequest: async () => (sessionUserId ? { user: { id: sessionUserId }, session: { id: "s" } } : { user: null, session: null }),
    },
    "next/cache": { revalidateTag() {}, revalidatePath() {}, unstable_noStore() {} },
    "next/navigation": { redirect(to) { throw new Redirect(to); } },
    "next/headers": { headers: () => new Map([["x-forwarded-for", "203.0.113.9"]]), cookies: () => ({ get() {} }) },
});

beforeEach(() => { resetDb(); sessionUserId = "alice"; });

const get = (route, url) => load(`src/app/api/${route}/route.ts`, stubs()).GET(new Request(`https://site.test${url}`));

// ---------- API routes ----------
test("data routes reject requests without a session", async () => {
    sessionUserId = null;
    for (const [route, url] of [["user", "/api/user?userId=alice"], ["resumes", "/api/resumes?userId=alice"],
        ["resume", "/api/resume?resumeId=r-alice&userId=alice"], ["jobs", "/api/jobs?userId=alice"],
        ["cover-letters", "/api/cover-letters?userId=alice"], ["subscription", "/api/subscription?userId=alice"],
        ["cover-letter", "/api/cover-letter?coverLetterId=c-bob&userId=bob"]]) {
        const res = await get(route, url);
        assert.equal(res.status, 401, route);
    }
});

test("data routes ignore the userId query parameter and use the session user", async () => {
    const resumes = await (await get("resumes", "/api/resumes?userId=bob")).json();
    assert.deepEqual(resumes.map((r) => r.id), ["r-alice"]);
    assert.equal((await get("resume", "/api/resume?resumeId=r-bob&userId=bob")).status, 404);
    assert.equal((await get("cover-letter", "/api/cover-letter?coverLetterId=c-bob&userId=bob")).status, 404);
    assert.deepEqual(await (await get("jobs", "/api/jobs?userId=bob")).json(), []);
    assert.equal((await get("subscription", "/api/subscription?userId=bob")).status, 404);
});

test("the user route never returns the password hash", async () => {
    const body = await (await get("user", "/api/user?userId=alice")).json();
    assert.equal(body.id, "alice");
    assert.equal("hashedPassword" in body, false);
});

test("the unauthenticated email-sending route is removed", () => {
    assert.equal(fs.existsSync("src/app/api/send/route.ts"), false);
});

test("server data helpers only return the owner's records and strip secrets", async () => {
    const data = load("src/lib/data.ts", stubs());
    assert.equal(await data.getResume("alice", "r-bob"), null);
    assert.equal((await data.getResume("bob", "r-bob")).id, "r-bob");
    assert.equal(await data.getCoverLetter("alice", "c-bob"), null);
    assert.equal("hashedPassword" in (await data.getUser("alice")), false);
});

// ---------- editor actions ----------
const editor = () => load("src/features/editor/actions/document.ts", stubs());
const form = (document) => ({ get: (key) => (key === "document" ? JSON.stringify(document) : null) });

test("updateResume cannot overwrite another user's resume", async () => {
    const result = await editor().updateResume(form({ id: "r-bob", information: { template: "basic", title: "pwned" } }));
    assert.ok(result.error);
    assert.equal(prisma.resume.rows.find((r) => r.id === "r-bob").information.title, "B");
});

test("updateCoverLetter cannot overwrite another user's cover letter", async () => {
    const result = await editor().updateCoverLetter(form({ id: "c-bob", information: { template: "x" } }));
    assert.ok(result.error);
    assert.equal(prisma.coverLetter.rows[0].information.template, "basic");
});

test("deleteResume and deleteCoverLetter cannot delete another user's documents", async () => {
    const actions = editor();
    assert.ok((await actions.deleteResume("r-bob")).error);
    assert.ok((await actions.deleteCoverLetter("c-bob")).error);
    assert.equal(prisma.resume.rows.length, 2);
    assert.equal(prisma.coverLetter.rows.length, 1);
    assert.equal(prisma.user.rows.find((u) => u.id === "alice").numberResumes, 1, "count not decremented");
});

test("updateJob, deleteJob and isLastJobDocument refuse other users' jobs", async () => {
    const actions = editor();
    await assert.rejects(actions.updateJob("j-bob", { companyName: "Hacked" }));
    assert.equal(prisma.job.rows[0].companyName, "Acme");
    await assert.rejects(actions.deleteJob("j-bob"));
    assert.equal(prisma.job.rows.length, 1);
    assert.equal(await actions.isLastJobDocument("r-bob", "resume"), null);
});

test("updateJob only accepts editable job fields", async () => {
    prisma.job.rows.push({ id: "j-alice", userId: "alice", companyName: "Old", jobName: "Dev", information: {} });
    await editor().updateJob("j-alice", { companyName: "New", userId: "bob" });
    const job = prisma.job.rows.find((j) => j.id === "j-alice");
    assert.equal(job.companyName, "New");
    assert.equal(job.userId, "alice");
});

test("free users cannot switch a resume to a premium template on the server", async () => {
    const actions = editor();
    const premium = await actions.updateResume(form({ id: "r-alice", information: { template: "nova", title: "A" } }));
    assert.match(premium.error, /premium/i);
    assert.equal(prisma.resume.rows[0].information.template, "basic");
    const free = await actions.updateResume(form({ id: "r-alice", information: { template: "sharp", title: "A2" } }));
    assert.ok(free.success);
    assert.equal(prisma.resume.rows[0].information.template, "sharp");
});

test("a free user keeps a premium template the resume already had (e.g. after downgrading)", async () => {
    prisma.resume.rows[0].information.template = "nova";
    const result = await editor().updateResume(form({ id: "r-alice", information: { template: "nova", title: "edit" } }));
    assert.ok(result.success);
});

// ---------- profile actions ----------
test("profile actions use the signed-in user, not the user object sent by the client", async () => {
    const dashboard = load("src/features/dashboard/actions/dashboard.ts", stubs());
    const forged = { id: "bob", basicInfo: { skills: [], work: [] } };
    const skillForm = { get: (key) => ({ skill: "Rust" })[key] ?? null };
    await dashboard.addUserSkillInfo(forged, skillForm).catch((e) => { if (!(e instanceof Redirect)) throw e; });
    assert.deepEqual(prisma.user.rows.find((u) => u.id === "bob").basicInfo.skills, [{ skill: "Go" }]);
    const aliceSkills = prisma.user.rows.find((u) => u.id === "alice").basicInfo.skills;
    assert.equal(aliceSkills.length, 1);
});

test("profile actions require a session", async () => {
    sessionUserId = null;
    const dashboard = load("src/features/dashboard/actions/dashboard.ts", stubs());
    await assert.rejects(dashboard.addUserSkillInfo({ id: "alice" }, { get: () => "x" }), /redirect:\/sign-in/);
    assert.deepEqual(prisma.user.rows.find((u) => u.id === "alice").basicInfo.skills, []);
});

test("the profile picture URL must be the user's own upload", async () => {
    const dashboard = load("src/features/dashboard/actions/dashboard.ts", stubs());
    const nameForm = { get: (key) => ({ firstName: "A", lastName: "L" })[key] ?? null };
    const bad = await dashboard.updateUserNameInfo({ id: "alice" }, "https://evil.example/x.png", nameForm, true);
    assert.ok(bad.error);
    const ok = await dashboard.updateUserNameInfo({ id: "alice" }, "https://r2.myresumehero.com/alice-1", nameForm, true);
    assert.ok(ok.success);
    const alice = prisma.user.rows.find((u) => u.id === "alice");
    assert.equal(alice.imageUrl, "https://r2.myresumehero.com/alice-1");
    assert.equal(alice.numImageUploads, 1);
});

// ---------- uploads and email ----------
test("signed upload URLs require a session and the user's own key", async () => {
    const r2Stub = { r2: {} };
    const s3 = { PutObjectCommand: class { constructor(i) { this.input = i; } }, DeleteObjectCommand: class { constructor(i) { this.input = i; } } };
    const signer = { getSignedUrl: async (_c, cmd) => `https://signed/${cmd.input.Key}` };
    const r2 = () => load("src/actions/r2.ts", { ...stubs(), "@/lib/r2": r2Stub, "@aws-sdk/client-s3": s3, "@aws-sdk/s3-request-presigner": signer });
    assert.equal(await r2().createSignedUrl("bob-1", "image/png"), null);
    assert.equal(await r2().createSignedUrl("alice-1", "text/html"), null);
    assert.equal(await r2().createSignedUrl("alice-1", "image/png"), "https://signed/alice-1");
    await assert.rejects(r2().deleteObject("bob-0"));
    sessionUserId = null;
    assert.equal(await r2().createSignedUrl("alice-1", "image/png"), null);
});

test("the email server action only sends contact messages to the team", () => {
    const source = fs.readFileSync("src/actions/email.ts", "utf8");
    assert.match(source, /export async function sendContactMessage/);
    assert.doesNotMatch(source, /export async function send\(/);
});

// ---------- rate limiting ----------
const rateLimit = () => load("src/lib/rateLimit.ts", stubs());

test("rate limiter allows up to the limit, then blocks with a retry time", async () => {
    const { checkRateLimit } = rateLimit();
    const limits = [{ key: "k", limit: 3, windowMs: 60_000 }];
    const t0 = 1_700_000_000_000;
    for (let i = 0; i < 3; i++) assert.equal((await checkRateLimit(limits, t0 + i * 1000)).ok, true);
    const blocked = await checkRateLimit(limits, t0 + 5000);
    assert.equal(blocked.ok, false);
    assert.equal(blocked.retryAfterSeconds, 55);
    assert.equal((await checkRateLimit(limits, t0 + 60_001)).ok, true, "oldest hit left the window");
});

test("rate limiter checks every limit and records a hit only when all pass", async () => {
    const { checkRateLimit } = rateLimit();
    const t0 = 1_700_000_000_000;
    const limits = [{ key: "minute", limit: 5, windowMs: 60_000 }, { key: "day", limit: 2, windowMs: 86_400_000 }];
    await checkRateLimit(limits, t0);
    await checkRateLimit(limits, t0 + 1);
    const blocked = await checkRateLimit(limits, t0 + 2);
    assert.equal(blocked.ok, false);
    assert.equal(blocked.key, "day");
    assert.equal(prisma.rateLimitHit.rows.filter((r) => r.key === "minute").length, 2);
});

test("rate limiter keeps working in memory when the table does not exist yet", async () => {
    prisma.rateLimitHit.count = async () => { const e = new Error("table missing"); e.code = "P2021"; throw e; };
    const { checkRateLimit } = rateLimit();
    const limits = [{ key: "mem", limit: 1, windowMs: 60_000 }];
    assert.equal((await checkRateLimit(limits, 1000)).ok, true);
    assert.equal((await checkRateLimit(limits, 2000)).ok, false);
});

// ---------- AI route ----------
const completion = () => {
    globalThis.__openaiCalls = 0;
    const openai = class { constructor() { this.chat = { completions: { create: async () => {
        globalThis.__openaiCalls++;
        return (async function* () { yield { choices: [{ delta: { content: "ok" } }] }; })();
    } } }; } };
    process.env.OPEN_AI_API_KEY = "test";
    return load("src/app/api/completion/route.ts", { ...stubs(), openai: { __esModule: true, default: openai } });
};
const aiBody = { documentId: "r-alice", promptId: "skills", operation: "generate", desiredWords: 1, existingItems: [] };
const post = (route, body) => route.POST(new Request("https://site.test/api/completion", {
    method: "POST", headers: { "content-type": "application/json" }, body: typeof body === "string" ? body : JSON.stringify(body),
}));

test("AI route rate-limits bursts per user with a 429 and a friendly message", async () => {
    const route = completion();
    let last;
    for (let i = 0; i < 20; i++) { last = await post(route, aiBody); if (last.status === 429) break; }
    assert.equal(last.status, 429);
    assert.ok(Number(last.headers.get("Retry-After")) > 0);
    const body = await last.json();
    assert.match(body.error, /try again in/i);
    assert.ok(globalThis.__openaiCalls >= 5 && globalThis.__openaiCalls < 20);
});

test("AI route enforces a daily quota, smaller for free users", async () => {
    const { aiRateLimits } = load("src/lib/rateLimit.ts", stubs());
    const daily = (status) => aiRateLimits("u", status).find((l) => l.windowMs === 86_400_000).limit;
    assert.ok(daily("free") < daily("pro"));
    assert.ok(daily("free") > 0);
});

test("AI route rejects oversized request bodies before calling OpenAI", async () => {
    const route = completion();
    const res = await post(route, { ...aiBody, currentText: "x".repeat(100_000) });
    assert.equal(res.status, 413);
    assert.equal(globalThis.__openaiCalls, 0);
});

test("AI route rejects malformed JSON with 400", async () => {
    const res = await post(completion(), "{not json");
    assert.equal(res.status, 400);
});

test("AI route returns remaining daily uses in a header", async () => {
    const res = await post(completion(), aiBody);
    assert.equal(res.status, 200);
    assert.match(res.headers.get("X-AI-Remaining") ?? "", /^\d+$/);
});

// ---------- auth rate limits ----------
const auth = () => {
    globalThis.__emailsSent = 0;
    return load("src/features/authentication/actions/auth.ts", {
        ...stubs(),
        "@/features/authentication/lib/auth": {
            validateRequest: async () => (sessionUserId ? { user: { id: sessionUserId, email: "a@x.com" } } : { user: null }),
            lucia: { createSession: async () => ({ id: "s" }), createSessionCookie: () => ({ name: "n", value: "v", attributes: {} }) },
        },
        "next/headers": { headers: () => new Map([["x-forwarded-for", "203.0.113.9"]]), cookies: () => ({ set() {}, get() {} }) },
        "@/lib/stripe": { stripe: {} },
        bcrypt: { __esModule: true, default: { compare: async () => false, genSalt: async () => "s", hash: async () => "h" } },
        oslo: { isWithinExpirationDate: () => true },
        "@/features/authentication": {
            generatePasswordResetToken: async () => "tok", validatePasswordResetToken: async () => null,
            generateEmailVerificationToken: async () => "tok", generateEmailVerificationCode: async () => "123456",
            sendPasswordResetLink: async () => { globalThis.__emailsSent++; return { success: true }; },
            sendEmailVerificationLink: async () => { globalThis.__emailsSent++; return { success: true }; },
            sendEmailVerificationCode: async () => { globalThis.__emailsSent++; return { success: true }; },
        },
    });
};
const formData = (values) => ({ get: (key) => values[key] ?? null });

test("sign-in attempts for one email are limited", async () => {
    prisma.user.rows[0].accountType = "password";
    const actions = auth();
    const results = [];
    for (let i = 0; i < 12; i++) results.push(await actions.signin(formData({ email: "a@x.com", password: "wrong" })));
    assert.match(results[11].error, /too many/i);
    assert.match(results[0].error, /incorrect/i);
});

test("password reset emails are limited per address", async () => {
    const actions = auth();
    for (let i = 0; i < 8; i++) await actions.sendPasswordResetEmail(formData({ email: "a@x.com" }));
    assert.ok(globalThis.__emailsSent <= 5, `sent ${globalThis.__emailsSent}`);
    assert.ok(globalThis.__emailsSent >= 1);
});

test("verification code guesses are limited per user", async () => {
    const actions = auth();
    let last;
    for (let i = 0; i < 12; i++) last = await actions.validateEmailVerificationCode("000000");
    assert.match(last.error, /too many/i);
});

test("sign-ups are limited per IP address", async () => {
    const actions = auth();
    let last;
    for (let i = 0; i < 7; i++) {
        last = await actions.signup(formData({ email: `new${i}@x.com`, firstName: "N", lastName: "U", password: "longpassword1" })).catch((e) => ({ thrown: String(e) }));
    }
    assert.match(String(last.error ?? last.thrown), /too many/i);
});

test("every page is served with security headers", async () => {
    const config = require("../next.config.js");
    const [rule] = await config.headers();
    assert.equal(rule.source, "/:path*");
    const names = Object.fromEntries(rule.headers.map((h) => [h.key.toLowerCase(), h.value]));
    assert.equal(names["x-frame-options"], "SAMEORIGIN");
    assert.equal(names["x-content-type-options"], "nosniff");
    assert.match(names["strict-transport-security"], /max-age=\d+/);
    assert.ok(names["referrer-policy"]);
    assert.ok(names["permissions-policy"]);
});

// ---------- autosave support ----------
const T0 = new Date("2026-12-01T10:00:00.000Z");
const saveForm = (document, baseUpdatedAt) => ({
    get: (key) => (key === "document" ? JSON.stringify(document) : key === "baseUpdatedAt" ? baseUpdatedAt ?? null : null),
});

test("saving returns the new updatedAt", async () => {
    prisma.resume.rows[0].updatedAt = T0;
    const result = await editor().updateResume(saveForm({ id: "r-alice", information: { template: "basic", title: "A2" } }, T0.toISOString()));
    assert.ok(result.success);
    assert.ok(new Date(result.updatedAt) > T0);
});

test("a save based on an outdated version is refused as a conflict", async () => {
    prisma.resume.rows[0].updatedAt = T0;
    const stale = "2026-11-01T00:00:00.000Z";
    const result = await editor().updateResume(saveForm({ id: "r-alice", information: { template: "basic", title: "stale" } }, stale));
    assert.equal(result.conflict, true);
    assert.equal(prisma.resume.rows[0].information.title, "A");
    const forced = await editor().updateResume(saveForm({ id: "r-alice", information: { template: "basic", title: "forced" } }));
    assert.ok(forced.success, "saving without a base version (manual overwrite) still works");
});
