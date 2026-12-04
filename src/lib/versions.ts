// Version history: snapshots of a document's information, taken when it is saved.
import { prisma } from "@/lib/prisma";
import { hashInformation } from "@/features/editor/lib/autosave";

export const MAX_VERSIONS = 30;
/** Autosave saves every few seconds; history keeps one snapshot per this interval. */
export const VERSION_INTERVAL_MS = 10 * 60_000;

export type DocumentType = "resume" | "coverLetter";
type Snapshot = { userId: string; documentId: string; type: DocumentType; information: unknown };

const isMissingTable = (error: any) => error?.code === "P2021" || /does not exist/i.test(String(error?.message));

export const versionsOf = async (documentId: string, userId: string) =>
    (await prisma.documentVersion.findMany({ where: { documentId, userId } }))
        .sort((a: any, b: any) => +new Date(b.createdAt) - +new Date(a.createdAt));

/**
 * Store `information` as a version unless the latest one is recent (or `force`) or the
 * same. Never throws: history must not stop a save. Returns whether a version was stored.
 */
export const recordVersion = async (snapshot: Snapshot, { force = false, now = Date.now() } = {}) => {
    try {
        const existing = await versionsOf(snapshot.documentId, snapshot.userId);
        const latest = existing[0];
        if (latest && hashInformation(latest.information) === hashInformation(snapshot.information)) return false;
        if (latest && !force && now - +new Date(latest.createdAt) < VERSION_INTERVAL_MS) return false;
        await prisma.documentVersion.create({
            data: { ...snapshot, information: snapshot.information as any, createdAt: new Date(now) },
        });
        const stale = existing.slice(MAX_VERSIONS - 1).map((v: any) => v.id);
        if (stale.length) await prisma.documentVersion.deleteMany({ where: { id: { in: stale } } });
        return true;
    } catch (error) {
        // The table arrives with the next `prisma db push`.
        if (!isMissingTable(error)) console.error("recordVersion failed:", error);
        return false;
    }
};
