"use client";
import { useEffect, useState } from "react";
import { useAppContext } from "@/app/providers";
import styles from "./LastSavedDisplay.module.css";

type LastSavedDisplayProps = {
    document: any;
};

export const timeAgo = (timestamp: string | Date | undefined, now = Date.now()) => {
    if (!timestamp) return "";
    const elapsedMinutes = Math.round((now - new Date(timestamp).getTime()) / 60_000);
    if (elapsedMinutes < 1) return "just now";
    if (elapsedMinutes < 60) return `${elapsedMinutes} minute${elapsedMinutes === 1 ? "" : "s"} ago`;
    if (elapsedMinutes < 1440) {
        const hours = Math.floor(elapsedMinutes / 60);
        return `${hours} hour${hours === 1 ? "" : "s"} ago`;
    }
    const days = Math.floor(elapsedMinutes / 1440);
    return `${days} day${days === 1 ? "" : "s"} ago`;
};

/** Live save status under the document, with actions when saving needs attention. */
export const LastSavedDisplay = ({ document }: LastSavedDisplayProps) => {
    const { saveControls } = useAppContext();
    const [, setTick] = useState(0);
    useEffect(() => {
        const timer = setInterval(() => setTick((t) => t + 1), 30_000);
        return () => clearInterval(timer);
    }, []);

    const status = saveControls?.status ?? { state: "saved" as const, savedAt: document?.updatedAt };
    const content = (() => {
        switch (status.state) {
            case "saving":
                return <span className={styles.muted}><span className={styles.dot} data-state="saving" />Saving…</span>;
            case "unsaved":
                return <span className={styles.muted}><span className={styles.dot} data-state="unsaved" />Unsaved changes</span>;
            case "error":
                return (
                    <span className={styles.warning}>
                        <span className={styles.dot} data-state="error" />
                        {status.message || "Couldn't save."} Retrying automatically.
                        <button type="button" className={styles.link} onClick={() => saveControls?.saveNow()}>
                            Retry now
                        </button>
                    </span>
                );
            case "conflict":
                return (
                    <span className={styles.warning}>
                        <span className={styles.dot} data-state="error" />
                        This document was changed in another tab or device.
                        <button type="button" className={styles.link} onClick={() => saveControls?.loadLatest()}>
                            Load latest
                        </button>
                        <button type="button" className={styles.link} onClick={() => saveControls?.keepMine()}>
                            Keep my version
                        </button>
                    </span>
                );
            default:
                return (
                    <span className={styles.muted}>
                        <span className={styles.dot} data-state="saved" />
                        All changes saved{status.savedAt ? ` · ${timeAgo(status.savedAt)}` : ""}
                    </span>
                );
        }
    })();

    return (
        <div className={styles.container} aria-live="polite">
            <div className={styles.text}>{content}</div>
        </div>
    );
};

export default LastSavedDisplay;
