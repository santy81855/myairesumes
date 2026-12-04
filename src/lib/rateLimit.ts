// Sliding-window rate limiting backed by Postgres (RateLimitHit), so limits hold across
// serverless instances. If the table has not been created yet, it falls back to memory
// for that instance instead of failing open or blocking everyone.
import { prisma } from "@/lib/prisma";

export type RateLimit = { key: string; limit: number; windowMs: number };
export type RateLimitResult =
    | { ok: true; remaining: Record<string, number> }
    | { ok: false; key: string; limit: number; retryAfterSeconds: number };

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

const memory = new Map<string, number[]>();
let useMemory = false;

const isMissingTable = (error: any) => error?.code === "P2021" || /does not exist/i.test(String(error?.message));

const store = {
    async recent(key: string, since: number): Promise<number[]> {
        if (useMemory) return (memory.get(key) ?? []).filter((t) => t >= since);
        const rows = await prisma.rateLimitHit.findMany({
            where: { key, createdAt: { gte: new Date(since) } },
            select: { createdAt: true },
        });
        return rows.map((row) => new Date(row.createdAt).getTime());
    },
    async count(key: string, since: number): Promise<number> {
        if (useMemory) return (memory.get(key) ?? []).filter((t) => t >= since).length;
        return prisma.rateLimitHit.count({ where: { key, createdAt: { gte: new Date(since) } } });
    },
    async record(key: string, now: number) {
        if (useMemory) {
            memory.set(key, [...(memory.get(key) ?? []).filter((t) => t >= now - DAY * 2), now]);
            return;
        }
        await prisma.rateLimitHit.create({ data: { key, createdAt: new Date(now) } });
        if (Math.random() < 0.01) {
            await prisma.rateLimitHit.deleteMany({ where: { createdAt: { lt: new Date(now - DAY * 2) } } });
        }
    },
};

async function check(limits: RateLimit[], now: number): Promise<RateLimitResult> {
    const remaining: Record<string, number> = {};
    for (const { key, limit, windowMs } of limits) {
        const used = await store.count(key, now - windowMs);
        if (used >= limit) {
            const hits = await store.recent(key, now - windowMs);
            const oldest = Math.min(...hits, now);
            return { ok: false, key, limit, retryAfterSeconds: Math.max(1, Math.ceil((oldest + windowMs - now) / 1000)) };
        }
        remaining[key] = limit - used - 1;
    }
    for (const { key } of limits) await store.record(key, now);
    return { ok: true, remaining };
}

/** Count one request against every limit; nothing is recorded if any limit is exhausted. */
export async function checkRateLimit(limits: RateLimit[], now = Date.now()): Promise<RateLimitResult> {
    try {
        return await check(limits, now);
    } catch (error) {
        if (useMemory || !isMissingTable(error)) throw error;
        console.error("RateLimitHit table is missing; using in-memory rate limits. Run `prisma db push`.");
        useMemory = true;
        return check(limits, now);
    }
}

/** Limits for AI writing: a short burst limit and a daily quota that depends on the plan. */
/** Thumbs up/down on AI output: generous, but bounded. */
export const aiFeedbackRateLimits = (userId: string): RateLimit[] => [{ key: `ai-feedback:${userId}`, limit: 60, windowMs: HOUR }];

export const aiRateLimits = (userId: string, status: string | null | undefined): RateLimit[] => [
    { key: `ai:minute:${userId}`, limit: 8, windowMs: MINUTE },
    { key: `ai:day:${userId}`, limit: status === "free" ? 30 : 300, windowMs: DAY },
];

export const authRateLimits = {
    signIn: (ip: string, email: string): RateLimit[] => [
        { key: `signin:ip:${ip}`, limit: 30, windowMs: 15 * MINUTE },
        { key: `signin:email:${email.toLowerCase()}`, limit: 10, windowMs: 15 * MINUTE },
    ],
    signUp: (ip: string): RateLimit[] => [{ key: `signup:ip:${ip}`, limit: 5, windowMs: HOUR }],
    email: (ip: string, email: string): RateLimit[] => [
        { key: `email:ip:${ip}`, limit: 10, windowMs: HOUR },
        { key: `email:to:${email.toLowerCase()}`, limit: 5, windowMs: HOUR },
    ],
    contact: (ip: string): RateLimit[] => [{ key: `contact:ip:${ip}`, limit: 3, windowMs: HOUR }],
};

/** Human wording for a wait, e.g. "42 seconds", "3 minutes", "5 hours". */
export const formatWait = (seconds: number) => {
    if (seconds < 60) return `${seconds} second${seconds === 1 ? "" : "s"}`;
    const minutes = Math.ceil(seconds / 60);
    if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"}`;
    const hours = Math.ceil(minutes / 60);
    return `${hours} hour${hours === 1 ? "" : "s"}`;
};

/** The caller's IP address from proxy headers (Vercel sets x-forwarded-for). */
export const clientIp = (headers: { get(name: string): string | null | undefined }) =>
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip") || "unknown";

/** The message for an AI request over its limit (burst or daily quota). */
export const aiLimitMessage = (rate: { key: string; limit: number; retryAfterSeconds: number }, limits: { key: string }[], status: string | null | undefined) => {
    const wait = formatWait(rate.retryAfterSeconds);
    return rate.key === limits[1].key
        ? `You've used all ${rate.limit} AI generations for today. Try again in ${wait}${status === "free" ? ", or upgrade to Pro for more" : ""}.`
        : `You're using AI writing very quickly. Try again in ${wait}.`;
};
