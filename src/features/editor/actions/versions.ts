"use server";
import { prisma } from "@/lib/prisma";
import { revalidatePath, revalidateTag } from "next/cache";
import { validateRequest } from "@/features/authentication/lib/auth";
import { recordVersion, versionsOf, type DocumentType } from "@/lib/versions";

const isMissingTable = (error: any) => error?.code === "P2021" || /does not exist/i.test(String(error?.message));
const typeOf = (type: unknown): DocumentType | null =>
    type === "resume" ? "resume" : type === "coverLetter" || type === "cover-letter" ? "coverLetter" : null;
const table = (type: DocumentType): any => (type === "resume" ? prisma.resume : prisma.coverLetter);

export type VersionSummary = { id: string; createdAt: string; template?: string };

/** The document's saved versions, newest first (without their content). */
export const listVersions = async (type: string, documentId: string): Promise<{ versions: VersionSummary[]; unavailable?: true; error?: string }> => {
    const { user } = await validateRequest();
    if (!user) return { versions: [], error: "Unauthorized" };
    try {
        const t = typeOf(type);
        if (!t || typeof documentId !== "string") return { versions: [] };
        const rows = (await versionsOf(documentId, user.id)).filter((v: any) => v.type === t);
        return {
            versions: rows.map((v: any) => ({ id: v.id, createdAt: new Date(v.createdAt).toISOString(), template: v.information?.template })),
        };
    } catch (error) {
        if (isMissingTable(error)) return { versions: [], unavailable: true };
        console.error("listVersions failed:", error);
        return { versions: [], error: "Couldn't load the history. Please try again." };
    }
};

const ownedVersion = async (id: unknown, userId: string) =>
    typeof id === "string" ? prisma.documentVersion.findFirst({ where: { id, userId } }) : null;

/** One version's content, for previewing it. */
export const getVersion = async (id: string): Promise<{ information?: any; error?: string }> => {
    const { user } = await validateRequest();
    if (!user) return { error: "Unauthorized" };
    try {
        const version = await ownedVersion(id, user.id);
        return version ? { information: version.information } : { error: "Version not found" };
    } catch {
        return { error: "Version not found" };
    }
};

/** Make a version current again; the version it replaces stays in history. */
export const restoreVersion = async (id: string): Promise<{ ok?: true; error?: string }> => {
    const { user } = await validateRequest();
    if (!user) return { error: "Unauthorized" };
    try {
        const version: any = await ownedVersion(id, user.id);
        if (!version) return { error: "Version not found" };
        const type = typeOf(version.type)!;
        const current = await table(type).findFirst({ where: { id: version.documentId, userId: user.id } });
        if (!current) return { error: "Version not found" };
        await recordVersion({ userId: user.id, documentId: current.id, type, information: current.information }, { force: true });
        // The document keeps its current name; everything else comes from the version.
        const information = { ...version.information, documentName: (current.information as any)?.documentName ?? version.information?.documentName };
        await table(type).update({ where: { id: current.id }, data: { information } });
        revalidateTag(type === "resume" ? "currentResume" : "currentCoverLetter");
        return { ok: true };
    } catch (error) {
        console.error("restoreVersion failed:", error);
        return { error: "Couldn't restore that version. Please try again." };
    }
};

/** Copy a resume or cover letter (not its job link). Free plans keep their one-document limit. */
export const duplicateDocument = async (type: string, id: string): Promise<{ id?: string; error?: string }> => {
    const { user } = await validateRequest();
    if (!user) return { error: "Unauthorized" };
    const t = typeOf(type);
    if (!t) return { error: "Document not found" };
    try {
        const source = await table(t).findFirst({ where: { id, userId: user.id } });
        if (!source) return { error: "Document not found" };
        const owner = await prisma.user.findUnique({ where: { id: user.id } });
        const count = await table(t).count({ where: { userId: user.id } });
        if (owner?.status === "free" && count >= 1) {
            return { error: `The free plan includes one ${t === "resume" ? "resume" : "cover letter"}. Upgrade to Pro to duplicate it.` };
        }
        const information = { ...(source.information as any) };
        information.documentName = `Copy of ${information.documentName || (t === "resume" ? "resume" : "cover letter")}`.slice(0, 120);
        const copy = await table(t).create({ data: { userId: user.id, information } });
        await prisma.user.update({
            where: { id: user.id },
            data: t === "resume" ? { numberResumes: { increment: 1 } } : { numberCoverLetters: { increment: 1 } },
        });
        revalidateTag("currentUser");
        revalidatePath("/dashboard");
        return { id: copy.id };
    } catch (error) {
        console.error("duplicateDocument failed:", error);
        return { error: "Couldn't duplicate it. Please try again." };
    }
};
