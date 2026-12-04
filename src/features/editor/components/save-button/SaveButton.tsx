"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "react-toastify";
import { useAppContext } from "@/app/providers";
import type { SaveStatus } from "@/features/editor/lib/autosave";

type Props = {
    icon: ReactNode;
    className?: string;
    /** Used before autosave is ready: save directly. */
    fallbackSave?: () => Promise<{ error?: string } | undefined>;
};

/** Save now, and always say what happened: Saving…, Saved, or why it didn't. */
export default function SaveButton({ icon, className, fallbackSave }: Props) {
    const { saveControls } = useAppContext();
    const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
    const busy = useRef(false);
    const timer = useRef<ReturnType<typeof setTimeout>>();
    useEffect(() => () => clearTimeout(timer.current), []);

    const save = async () => {
        if (busy.current) return;
        busy.current = true;
        clearTimeout(timer.current);
        setState("saving");
        let result: SaveStatus | void;
        try {
            if (saveControls) result = await saveControls.saveNow();
            else {
                const response = await fallbackSave?.();
                result = response?.error ? { state: "error", message: response.error } : { state: "saved" };
            }
        } catch (error) {
            result = { state: "error", message: error instanceof Error ? error.message : undefined };
        }
        busy.current = false;
        if (!result || result.state === "saved" || result.state === "unsaved") {
            setState("saved");
            timer.current = setTimeout(() => setState("idle"), 2000);
            return;
        }
        setState("idle");
        if (result.state === "conflict") {
            toast.error(`${result.message ?? "This document was changed somewhere else."} Choose which version to keep in the banner above the page.`);
        } else {
            toast.error(`Couldn't save: ${result.message ?? "please try again."}`);
        }
    };

    return (
        <button
            type="button"
            className={className}
            onClick={save}
            disabled={state === "saving"}
            aria-live="polite"
        >
            {icon}
            <p>{state === "saving" ? "Saving…" : state === "saved" ? "Saved" : "Save"}</p>
        </button>
    );
}
