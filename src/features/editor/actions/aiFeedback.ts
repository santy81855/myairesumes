"use server";
import { prisma } from "@/lib/prisma";
import { validateRequest } from "@/features/authentication/lib/auth";
import { aiPromptIds } from "@/features/editor/lib/ai";
import { aiFeedbackRateLimits, checkRateLimit } from "@/lib/rateLimit";

type Vote = { id?: string; promptId: string; operation: string; rating: number; output: string };
type Result = { ok: true; id: string } | { ok: false; unavailable?: true };

const isMissingTable = (error: any) => error?.code === "P2021" || /does not exist/i.test(String(error?.message));

/** Record a thumbs up (1) or down (-1) on an AI generation; changing a vote passes its id. */
export const sendAIFeedback = async (vote: Vote): Promise<Result> => {
    try {
        const { user } = await validateRequest();
        if (!user) return { ok: false };
        if (
            !vote ||
            !(aiPromptIds as readonly string[]).includes(vote.promptId) ||
            !["generate", "enhance"].includes(vote.operation) ||
            ![1, -1].includes(vote.rating)
        ) return { ok: false };
        if (!(await checkRateLimit(aiFeedbackRateLimits(user.id))).ok) return { ok: false };

        const data = {
            userId: user.id,
            promptId: vote.promptId,
            operation: vote.operation,
            rating: vote.rating,
            output: typeof vote.output === "string" ? vote.output.slice(0, 2000) : "",
        };
        const existing = typeof vote.id === "string"
            ? await prisma.aIFeedback.findFirst({ where: { id: vote.id, userId: user.id } })
            : null;
        const row = existing
            ? await prisma.aIFeedback.update({ where: { id: existing.id }, data: { rating: data.rating } })
            : await prisma.aIFeedback.create({ data });
        return { ok: true, id: row.id };
    } catch (error) {
        // The table arrives with the next `prisma db push`; until then votes are dropped.
        if (isMissingTable(error)) return { ok: false, unavailable: true };
        console.error("sendAIFeedback failed:", error);
        return { ok: false };
    }
};
