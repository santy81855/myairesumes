import { validateRequest } from "@/features/authentication/lib/auth";
import * as data from "@/lib/data";

export const dynamic = "force-dynamic";

const json = (body: unknown, status = 200) => Response.json(body, { status });

export async function GET() {
    const { user } = await validateRequest();
    if (!user) return json({ error: "Unauthorized" }, 401);
    const subscription = await data.getSubscription(user.id);
    return subscription ? json(subscription) : json({ error: "No subscription found for this user" }, 404);
}
