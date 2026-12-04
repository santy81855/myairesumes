import { validateRequest } from "@/features/authentication/lib/auth";
import * as data from "@/lib/data";

export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) => Response.json(body, { status });

export async function GET(request: Request) {
    const { user } = await validateRequest();
    if (!user) return json({ error: "Unauthorized" }, 401);
    const resumeId = new URL(request.url).searchParams.get("resumeId");
    if (!resumeId) return json({ error: "No resumeId provided" }, 400);
    const resume = await data.getResume(user.id, resumeId);
    return resume ? json(resume) : json({ error: "Resume not found" }, 404);
}
