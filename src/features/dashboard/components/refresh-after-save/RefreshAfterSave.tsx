"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { takeRecentPendingSaves } from "@/features/editor/lib/pendingSave";

/**
 * The editor may have been left with a save still on its way, so this page could show the
 * version before it. If so, refresh once the save has had time to land (and once more).
 */
export default function RefreshAfterSave({ delays = [1200, 4000] }: { delays?: number[] }) {
    const router = useRouter();
    useEffect(() => {
        if (!takeRecentPendingSaves().length) return;
        const timers = delays.map((delay) => setTimeout(() => router.refresh(), delay));
        return () => timers.forEach(clearTimeout);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return null;
}
