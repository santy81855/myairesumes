"use client";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import styles from "./HistoryDialog.module.css";
import ScaledPage from "@/features/editor/components/scaled-page/ScaledPage";
import { getAllResumeTemplates, getAllCoverLetterTemplates } from "@/features/editor/lib/document";
import { getVersion, listVersions, restoreVersion, type VersionSummary } from "@/features/editor/actions/versions";
import { useAppContext } from "@/app/providers";

/** "Today", "Yesterday", or a short date, in the viewer's time zone. */
export const dayLabel = (iso: string, now = new Date()) => {
    const d = new Date(iso);
    const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = Math.round((day(now) - day(d)) / 86_400_000);
    if (diff === 0) return "Today";
    if (diff === 1) return "Yesterday";
    return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}) });
};
const time = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

type Props = { type: string; document: any; onClose: () => void };

const HistoryDialog = ({ type, document, onClose }: Props) => {
    const { saveControls } = useAppContext();
    const [versions, setVersions] = useState<VersionSummary[] | null>(null);
    const [notice, setNotice] = useState("");
    const [selected, setSelected] = useState<string | null>(null);
    const [previews, setPreviews] = useState<Record<string, any>>({});
    const [confirming, setConfirming] = useState(false);
    const [restoring, setRestoring] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        listVersions(type, document.id).then((r) => {
            setVersions(r.versions);
            if (r.unavailable) setNotice("Version history is being set up and will start recording soon.");
            else if (r.error) setNotice(r.error);
            if (r.versions[0]) setSelected(r.versions[0].id);
        });
    }, [type, document.id]);

    useEffect(() => {
        if (!selected || previews[selected]) return;
        getVersion(selected).then((r) => r.information && setPreviews((p) => ({ ...p, [selected]: r.information })));
    }, [selected, previews]);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !restoring) onClose(); };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose, restoring]);

    const preview = useMemo(() => {
        const information = selected && previews[selected];
        if (!information) return null;
        const doc = { ...document, currentPage: 1, information: { ...information, currentPage: 1 } };
        const templates: any = type === "resume" ? getAllResumeTemplates(doc, false) : getAllCoverLetterTemplates(doc, false);
        return templates[information.template]?.previewComponent ?? null;
    }, [selected, previews, document, type]);

    const groups = useMemo(() => {
        const out: { label: string; items: VersionSummary[] }[] = [];
        for (const v of versions ?? []) {
            const label = dayLabel(v.createdAt);
            if (out.at(-1)?.label === label) out.at(-1)!.items.push(v);
            else out.push({ label, items: [v] });
        }
        return out;
    }, [versions]);

    const restore = async () => {
        if (!selected) return;
        setRestoring(true); setError("");
        await saveControls?.saveNow();
        const r = await restoreVersion(selected);
        if (r.ok) { saveControls?.loadLatest(); return; }
        setError(r.error ?? "Couldn't restore that version.");
        setRestoring(false); setConfirming(false);
    };

    return createPortal(
        <div className={styles.backdrop} onClick={() => !restoring && onClose()}>
            <div className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="history-title" onClick={(e) => e.stopPropagation()}>
                <header className={styles.header}>
                    <div>
                        <h2 id="history-title" className={styles.title}>Version history</h2>
                        <p className={styles.sub}>Saved automatically as you edit, about every 10 minutes. The newest 30 are kept.</p>
                    </div>
                    <button className={styles.close} onClick={onClose} aria-label="Close" disabled={restoring}>×</button>
                </header>
                {versions === null ? (
                    <p className={styles.empty} role="status">Loading history…</p>
                ) : versions.length === 0 ? (
                    <p className={styles.empty} role="status">{notice || "No earlier versions yet. Keep editing; versions are saved as you go."}</p>
                ) : (
                    <div className={styles.body}>
                        <nav className={styles.list} aria-label="Versions">
                            {groups.map((g) => (
                                <section key={g.label}>
                                    <h3 className={styles.day}>{g.label}</h3>
                                    <ul>
                                        {g.items.map((v) => (
                                            <li key={v.id}>
                                                <button
                                                    className={`${styles.item} ${v.id === selected ? styles.itemOn : ""}`}
                                                    aria-current={v.id === selected}
                                                    onClick={() => { setSelected(v.id); setConfirming(false); setError(""); }}
                                                >
                                                    <span>{time(v.createdAt)}</span>
                                                    {v.template && <span className={styles.template}>{v.template}</span>}
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                </section>
                            ))}
                        </nav>
                        <section className={styles.previewPane}>
                            <div className={styles.preview} data-testid="version-preview">
                                {preview ? <div className={styles.pageFrame}><ScaledPage>{preview}</ScaledPage></div> : <p className={styles.empty}>Loading preview…</p>}
                            </div>
                            <footer className={styles.footer}>
                                {error && <p className={styles.error} role="alert">{error}</p>}
                                {confirming ? (
                                    <div className={styles.confirm}>
                                        <p>Replace your current version with this one? Your current version stays in history.</p>
                                        <button className={styles.secondary} onClick={() => setConfirming(false)} disabled={restoring}>Cancel</button>
                                        <button className={styles.primary} onClick={restore} disabled={restoring}>{restoring ? "Restoring…" : "Restore"}</button>
                                    </div>
                                ) : (
                                    <button className={styles.primary} onClick={() => setConfirming(true)} disabled={!preview}>Restore this version</button>
                                )}
                            </footer>
                        </section>
                    </div>
                )}
            </div>
        </div>,
        window.document.body
    );
};

export default HistoryDialog;
