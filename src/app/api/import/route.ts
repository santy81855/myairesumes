import OpenAI from "openai";
import { createHash } from "node:crypto";
import { aiLimitMessage, aiRateLimits, checkRateLimit } from "@/lib/rateLimit";
import { prisma } from "@/lib/prisma";
import { validateRequest } from "@/features/authentication/lib/auth";
import { AI_MODEL } from "@/features/editor/lib/aiPrompt";
import { normalizeImport } from "@/features/dashboard/lib/importResume";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_TEXT = 20_000;
const errorResponse = (message: string, status: number, headers?: HeadersInit) =>
    Response.json({ error: message }, { status, headers });

const SYSTEM = `You read a resume or a LinkedIn profile (plain text, possibly with broken line breaks) and return its contents as JSON.
Copy text exactly as written: never add, improve, summarize or guess anything. Leave a field empty ("" or []) when the text doesn't state it.
Dates: copy them as written (for example "Jan 2020", "2019", "Present").
Shape:
{"firstName":"","lastName":"","email":"","phone":"","website":"",
 "work":[{"company":"","position":"","startDate":"","endDate":"","summary":"","bullets":[""]}],
 "education":[{"schoolName":"","degreeType":"","degreeField":"","startDate":"","endDate":""}],
 "skills":[""],
 "projects":[{"title":"","link":"","summary":"","bullets":[""]}]}`;

/** Structure pasted or extracted resume text into profile items (not saved here). */
export async function POST(request: Request) {
    try {
        const { user } = await validateRequest();
        if (!user) return errorResponse("Unauthorized", 401);
        if (!process.env.OPEN_AI_API_KEY) return errorResponse("AI service is not configured", 503);
        const raw = await request.text();
        let body: any;
        try { body = JSON.parse(raw); } catch { return errorResponse("Invalid request", 400); }
        const text = typeof body?.text === "string" ? body.text.trim() : "";
        if (!text) return errorResponse("Add your resume text first.", 400);
        if (text.length > MAX_TEXT) return errorResponse("That's longer than a resume. Paste just the resume text (up to about 8 pages).", 413);

        const currentUser = await prisma.user.findUnique({ where: { id: user.id } });
        if (!currentUser) return errorResponse("Unauthorized", 401);
        const limits = aiRateLimits(user.id, currentUser.status);
        const rate = await checkRateLimit(limits);
        if (!rate.ok) return errorResponse(aiLimitMessage(rate, limits, currentUser.status), 429, { "Retry-After": String(rate.retryAfterSeconds) });

        const openai = new OpenAI({ apiKey: process.env.OPEN_AI_API_KEY });
        const response = await openai.chat.completions.create({
            model: AI_MODEL,
            messages: [
                { role: "system", content: SYSTEM },
                { role: "user", content: `Resume text:\n"""\n${text}\n"""` },
            ],
            temperature: 0,
            max_tokens: 4000,
            response_format: { type: "json_object" },
            user: createHash("sha256").update(user.id).digest("hex").slice(0, 32),
        });
        let parsed: unknown;
        try { parsed = JSON.parse(response.choices[0]?.message?.content ?? ""); } catch {
            return errorResponse("Couldn't read your resume. Please try again.", 502);
        }
        return Response.json({ import: normalizeImport(parsed, text) }, { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
        console.error("Error in /api/import POST handler:", error);
        return errorResponse("An error occurred while processing the request", 500);
    }
}
