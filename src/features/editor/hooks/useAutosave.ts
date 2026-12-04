"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createAutosaver, type SaveResult, type SaveStatus } from "@/features/editor/lib/autosave";
import { readSync, writeSync } from "@/features/editor/lib/documentSync";
import { clearPendingSave, markPendingSave } from "@/features/editor/lib/pendingSave";

export type SaveFunction = (document: { id: string; information: unknown }, baseUpdatedAt?: string) => Promise<any>;

/**
 * Saves `information` shortly after each change and reports the status.
 * `ready` is false until the editor has decided which version to show.
 */
export const useAutosave = ({
    id,
    information,
    ready,
    savedHash,
    baseUpdatedAt,
    save,
}: {
    id: string;
    information: unknown;
    ready: boolean;
    /** Hash of the saved version if known; otherwise the first version shown is the baseline. */
    savedHash?: string;
    baseUpdatedAt: string;
    save: SaveFunction;
}) => {
    const [status, setStatus] = useState<SaveStatus>({ state: "saved", savedAt: baseUpdatedAt });
    const statusRef = useRef<SaveStatus>(status);
    const saverRef = useRef<ReturnType<typeof createAutosaver> | null>(null);
    const saveRef = useRef(save);
    saveRef.current = save;
    const router = useRouter();
    const routerRef = useRef(router);
    routerRef.current = router;

    useEffect(() => {
        if (!ready) return;
        const saver = createAutosaver({
            savedHash,
            baseUpdatedAt,
            onStatus: (next) => { statusRef.current = next; setStatus(next); },
            onSaved: ({ updatedAt, hash }) => writeSync(id, { savedHash: hash, serverUpdatedAt: updatedAt }),
            // Keep any pending draft record; only the baseline changes.
            onBaseline: (hash) => writeSync(id, { ...readSync(id), savedHash: hash, serverUpdatedAt: baseUpdatedAt }),
            save: async (info, base): Promise<SaveResult> => {
                if (typeof navigator !== "undefined" && navigator.onLine === false) {
                    return { error: "You're offline. Changes will save when you reconnect." };
                }
                const response = await saveRef.current({ id, information: info }, base);
                if (response?.conflict) return { conflict: true, updatedAt: response.updatedAt };
                if (response?.error) return { error: response.error };
                return { updatedAt: response?.updatedAt ?? new Date().toISOString() };
            },
        });
        saverRef.current = saver;
        const onOnline = () => saver.flush();
        const onBeforeUnload = (event: BeforeUnloadEvent) => {
            if (!saver.hasUnsavedChanges()) return;
            markPendingSave(id);
            saver.flush().then(() => { if (!saver.hasPendingWork()) clearPendingSave(id); });
            event.preventDefault();
            event.returnValue = "";
        };
        window.addEventListener("online", onOnline);
        window.addEventListener("beforeunload", onBeforeUnload);
        return () => {
            window.removeEventListener("online", onOnline);
            window.removeEventListener("beforeunload", onBeforeUnload);
            // Leaving the editor: the next page (e.g. the dashboard) is already loading, so
            // refresh it once the last edit is saved, or it shows the version before it.
            // If this page is gone by then (a full reload), the mark tells the dashboard.
            const pending = saver.hasPendingWork();
            if (pending) markPendingSave(id);
            saver.flush().then(() => {
                if (!pending) return;
                if (!saver.hasPendingWork()) clearPendingSave(id);
                routerRef.current?.refresh?.();
            });
            saver.dispose();
            saverRef.current = null;
        };
        // Recreated only when the document or its starting point changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id, ready, savedHash, baseUpdatedAt]);

    useEffect(() => {
        if (ready && information !== undefined) saverRef.current?.schedule(information);
    }, [information, ready]);

    return {
        status,
        /** Save now; resolves with the outcome (saved, error, conflict...). */
        saveNow: async (): Promise<SaveStatus> => {
            await saverRef.current?.flush();
            return statusRef.current;
        },
        /** After a conflict: save this version over the other one. */
        keepMine: () => saverRef.current?.overwrite() ?? Promise.resolve(),
    };
};
