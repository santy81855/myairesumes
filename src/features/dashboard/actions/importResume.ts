"use server";
import { prisma } from "@/lib/prisma";
import { revalidatePath, revalidateTag } from "next/cache";
import { validateRequest } from "@/features/authentication/lib/auth";
import { mergeIntoProfile, normalizeImport, type ResumeImport } from "@/features/dashboard/lib/importResume";

/** Add the chosen imported items to the signed-in user's profile. */
export const importToProfile = async (selection: ResumeImport, options: { contact: boolean }) => {
    const { user } = await validateRequest();
    if (!user) return { ok: false as const, error: "Unauthorized" };
    try {
        const current = await prisma.user.findUnique({ where: { id: user.id } });
        if (!current) return { ok: false as const, error: "Unauthorized" };
        // The client's selection is re-checked for shape and size (grounding happened on import).
        const clean = normalizeImport(selection);
        const basicInfo = mergeIntoProfile(current.basicInfo, clean, { contact: options?.contact === true });
        await prisma.user.update({ where: { id: user.id }, data: { basicInfo } });
        revalidateTag("currentUser");
        revalidatePath("/dashboard");
        return { ok: true as const };
    } catch (error) {
        console.error("importToProfile failed:", error);
        return { ok: false as const, error: "Couldn't add these to your profile. Please try again." };
    }
};
