"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import styles from "./TailorCard.module.css";
import { useAppContext } from "@/app/providers";
import { applySuggestions, type Suggestion } from "@/features/editor/lib/tailor";

type Review = { suggestions: Suggestion[]; selected: string[] };

/** Ask the server for suggestions (the saved resume is used, so save first). */
export const requestTailoring = async (documentId: string): Promise<Suggestion[]> => {
    const res = await fetch("/api/tailor", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ documentId }) });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || "Couldn't get suggestions. Please try again.");
    return body.suggestions ?? [];
};

const ReviewDialog = ({ review, setReview, onApply, onClose }: {
    review: Review;
    setReview: (r: Review) => void;
    onApply: () => void;
    onClose: () => void;
}) => {
    const { suggestions, selected } = review;
    const toggle = (id: string) =>
        setReview({ ...review, selected: selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id] });
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);
    return createPortal(
        <div className={styles.backdrop} onClick={onClose}>
            <div className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="tailor-title" onClick={(e) => e.stopPropagation()}>
                <header className={styles.header}>
                    <div>
                        <h2 id="tailor-title" className={styles.dialogTitle}>Suggested changes</h2>
                        <p className={styles.dialogSub}>Choose the rewrites to keep. Nothing changes until you apply them.</p>
                    </div>
                    <div className={styles.bulk}>
                        <button className={styles.textButton} onClick={() => setReview({ ...review, selected: suggestions.map((s) => s.id) })}>Select all</button>
                        <button className={styles.textButton} onClick={() => setReview({ ...review, selected: [] })}>Select none</button>
                    </div>
                </header>
                <ul className={styles.list}>
                    {suggestions.map((s) => {
                        const on = selected.includes(s.id);
                        return (
                            <li key={s.id} className={`${styles.item} ${on ? styles.itemOn : ""}`}>
                                <label className={styles.itemLabel}>
                                    <input type="checkbox" checked={on} onChange={() => toggle(s.id)} aria-label={`Keep the change to ${s.label}`} />
                                    <span className={styles.where}>{s.label}</span>
                                    {s.reason && <span className={styles.reason}>{s.reason}</span>}
                                </label>
                                <div className={styles.compare}>
                                    <div className={styles.before}>
                                        <span className={styles.tag}>Current</span>
                                        <p>{s.before}</p>
                                    </div>
                                    <div className={styles.after}>
                                        <span className={styles.tag}>Suggested</span>
                                        <p>{s.after}</p>
                                    </div>
                                </div>
                            </li>
                        );
                    })}
                </ul>
                <footer className={styles.footer}>
                    <button className={styles.secondary} onClick={onClose}>Discard all</button>
                    <button className={styles.primary} onClick={onApply} disabled={!selected.length}>
                        {selected.length ? `Apply ${selected.length} change${selected.length === 1 ? "" : "s"}` : "Apply changes"}
                    </button>
                </footer>
            </div>
        </div>,
        window.document.body
    );
};

const TailorCard = ({ document }: { document: any }) => {
    const { documentArray, setDocumentArray, saveControls } = useAppContext();
    const [state, setState] = useState<"idle" | "loading" | "empty">("idle");
    const [error, setError] = useState("");
    const [review, setReview] = useState<Review | null>(null);
    const [applied, setApplied] = useState<{ count: number; previous: any } | null>(null);

    const suggest = async () => {
        setError(""); setApplied(null); setState("loading");
        try {
            await saveControls?.saveNow();
            const suggestions = await requestTailoring(document.id);
            if (!suggestions.length) { setState("empty"); return; }
            setReview({ suggestions, selected: suggestions.map((s) => s.id) });
            setState("idle");
        } catch (e) {
            setError(e instanceof Error ? e.message : "Couldn't get suggestions. Please try again.");
            setState("idle");
        }
    };

    const setInformation = (information: any) =>
        setDocumentArray(documentArray.map((d: any) => (d.id === document.id ? { ...d, information } : d)));

    const apply = () => {
        if (!review) return;
        const next = applySuggestions(document.information, review.suggestions, review.selected);
        const count = next === document.information ? 0 : review.selected.length;
        if (count) { setApplied({ count, previous: document.information }); setInformation(next); }
        else setError("Those parts of your resume changed since the suggestions were made. Ask again for fresh ones.");
        setReview(null);
    };

    return (
        <section className={styles.card}>
            <h3 className={styles.title}>Tailor with AI</h3>
            <p className={styles.muted}>Rewords your summary and bullets toward this posting, using only what your resume already says. You choose what to keep.</p>
            {state === "loading" ? (
                <p className={styles.loading} role="status"><span className={styles.spinner} aria-hidden="true" /> Reading the posting…</p>
            ) : (
                <button className={styles.primary} onClick={suggest}>Suggest changes</button>
            )}
            {state === "empty" && <p className={styles.note} role="status">Your resume already reads well for this posting. No changes suggested.</p>}
            {error && <p className={styles.error} role="alert">{error}</p>}
            {applied && (
                <p className={styles.note} role="status">
                    Applied {applied.count} change{applied.count === 1 ? "" : "s"}.{" "}
                    <button className={styles.textButtonLight} onClick={() => { setInformation(applied.previous); setApplied(null); }}>Undo</button>
                </p>
            )}
            {review && <ReviewDialog review={review} setReview={setReview} onApply={apply} onClose={() => setReview(null)} />}
        </section>
    );
};

export default TailorCard;
