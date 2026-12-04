import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { validateRequest } from "@/features/authentication/lib/auth";

/** The signed-in user's id, or a redirect to sign-in. Never trust a user id sent by the client. */
export const requireUserId = async () => {
    const { user } = await validateRequest();
    if (!user) redirect("/sign-in");
    return user.id;
};

/** The signed-in user's database record, or a redirect to sign-in. */
export const requireDbUser = async () => {
    const id = await requireUserId();
    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) redirect("/sign-in");
    return user;
};

/** Remove fields that must never leave the server. */
export const publicUser = <T extends Record<string, any> | null>(user: T) => {
    if (!user) return user;
    const { hashedPassword, ...rest } = user;
    return rest as Omit<NonNullable<T>, "hashedPassword">;
};
