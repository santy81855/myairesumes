"use client";
import styles from "./OverflowWarning.module.css";
import type { PageStyle } from "@/features/editor/lib/fitToPage";

type Change = { before: PageStyle; after: PageStyle };

type OverflowWarningProps = {
    linesOver: number;
    overflowing: boolean;
    fitting: boolean;
    lastFit: Change | null;
    onFit: () => void;
    onUndo: () => void;
    onDismissFit: () => void;
};

const LABELS: [keyof PageStyle, string][] = [
    ["baseSectionGap", "section spacing"],
    ["baseMarginSize", "margins"],
    ["baseFontSize", "font size"],
];

/** Describe a fit, e.g. "section spacing 6 → 4, font size 11 → 10". */
export const describeFit = ({ before, after }: Change) =>
    LABELS.filter(([key]) => before[key] !== after[key])
        .map(([key, label]) => `${label} ${before[key]} → ${after[key]}`)
        .join(", ");

const OverflowWarning = ({ linesOver, overflowing, fitting, lastFit, onFit, onUndo, onDismissFit }: OverflowWarningProps) => {
    if (lastFit && !overflowing) {
        return (
            <div className={`${styles.bar} ${styles.success}`} role="status">
                <p>
                    <strong>Fitted to the page.</strong> {describeFit(lastFit)}.
                </p>
                <div className={styles.actions}>
                    <button type="button" className={styles.secondary} onClick={onUndo}>Undo</button>
                    <button type="button" className={styles.close} aria-label="Dismiss" onClick={onDismissFit}>×</button>
                </div>
            </div>
        );
    }
    if (!overflowing) return null;
    return (
        <div className={`${styles.bar} ${styles.warning}`} role="alert">
            <p>
                <strong>This page is too full.</strong>{" "}
                {linesOver > 0
                    ? `About ${linesOver} line${linesOver === 1 ? "" : "s"} don't fit, so the PDF will squeeze or cut them.`
                    : "The PDF will squeeze its spacing to fit."}{" "}
                Fit it automatically, or move a section to another page.
            </p>
            <div className={styles.actions}>
                <button type="button" className={styles.primary} onClick={onFit} disabled={fitting} aria-busy={fitting}>
                    {fitting ? "Fitting…" : "Fit to page"}
                </button>
            </div>
        </div>
    );
};

export default OverflowWarning;
