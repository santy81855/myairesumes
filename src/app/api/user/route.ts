import { validateRequest } from "@/features/authentication/lib/auth";
import * as data from "@/lib/data";

export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) => Response.json(body, { status });

// The userId query parameter is ignored: the signed-in user is the only user this returns.
export async function GET() {
    const { user } = await validateRequest();
    if (!user) return json({ error: "Unauthorized" }, 401);
    const record = await data.getUser(user.id);
    return record ? json(record) : json({ error: "No user found." }, 404);
}
