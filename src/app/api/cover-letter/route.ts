import { validateRequest } from "@/features/authentication/lib/auth";
import * as data from "@/lib/data";

export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) => Response.json(body, { status });

export async function GET(request: Request) {
    const { user } = await validateRequest();
    if (!user) return json({ error: "Unauthorized" }, 401);
    const coverLetterId = new URL(request.url).searchParams.get("coverLetterId");
    if (!coverLetterId) return json({ error: "No coverLetterId provided" }, 400);
    const coverLetter = await data.getCoverLetter(user.id, coverLetterId);
    return coverLetter ? json(coverLetter) : json({ error: "Cover letter not found" }, 404);
}
