import OpenAI from "openai";
import { createHash } from "node:crypto";
import { aiLimitMessage, aiRateLimits, checkRateLimit } from "@/lib/rateLimit";
import { prisma } from "@/lib/prisma";
import { validateRequest } from "@/features/authentication/lib/auth";
import { AI_MODEL } from "@/features/editor/lib/aiPrompt";
import { buildTailorMessages, parseTailorSuggestions } from "@/features/editor/lib/tailor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const errorResponse = (message: string, status: number, headers?: HeadersInit) =>
    Response.json({ error: message }, { status, headers });

/**
 * Suggest rewrites of the saved resume's summary and bullets for its job description.
 * Reads the resume from the database (the editor saves first), never from the request.
 */
export async function POST(request: Request) {
    try {
        const { user } = await validateRequest();
        if (!user) return errorResponse("Unauthorized", 401);
        if (!process.env.OPEN_AI_API_KEY) {
            console.error("OPEN_AI_API_KEY is not set");
            return errorResponse("AI service is not configured", 503);
        }
        const raw = await request.text();
        if (raw.length > 2_000) return errorResponse("Invalid request", 400);
        let body: any;
        try { body = JSON.parse(raw); } catch { return errorResponse("Invalid request", 400); }
        if (typeof body?.documentId !== "string") return errorResponse("A document is required", 400);

        const [resume, currentUser] = await Promise.all([
            prisma.resume.findFirst({ where: { id: body.documentId, userId: user.id } }),
            prisma.user.findUnique({ where: { id: user.id } }),
        ]);
        if (!resume || !currentUser) return errorResponse("Document not found", 404);
        const information = resume.information as Record<string, any>;
        if (typeof information?.jobDescription !== "string" || !information.jobDescription.trim()) {
            return errorResponse("Add a job description first.", 400);
        }

        const limits = aiRateLimits(user.id, currentUser.status);
        const rate = await checkRateLimit(limits);
        if (!rate.ok) {
            return errorResponse(aiLimitMessage(rate, limits, currentUser.status), 429, { "Retry-After": String(rate.retryAfterSeconds) });
        }

        const openai = new OpenAI({ apiKey: process.env.OPEN_AI_API_KEY });
        const response = await openai.chat.completions.create({
            model: AI_MODEL,
            messages: buildTailorMessages(information),
            temperature: 0.3,
            max_tokens: 1800,
            response_format: { type: "json_object" },
            user: createHash("sha256").update(user.id).digest("hex").slice(0, 32),
        });
        let suggestions;
        try {
            suggestions = parseTailorSuggestions(response.choices[0]?.message?.content ?? "", information);
        } catch (error) {
            return errorResponse(error instanceof Error ? error.message : "Couldn't read the AI's reply", 502);
        }
        return Response.json(
            { suggestions },
            { headers: { "Cache-Control": "no-store", "X-AI-Remaining": String(rate.remaining[limits[1].key]) } }
        );
    } catch (error) {
        console.error("Error in /api/tailor POST handler:", error);
        return errorResponse("An error occurred while processing the request", 500);
    }
}
