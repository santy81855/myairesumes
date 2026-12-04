"use client";
import styles from "./DraftBanner.module.css";

type DraftBannerProps = { onRestore: () => void; onDiscard: () => void };

/** Offered when this device has unsaved edits from an earlier session. */
const DraftBanner = ({ onRestore, onDiscard }: DraftBannerProps) => (
    <div className={styles.banner} role="status">
        <p className={styles.text}>
            <strong>Unsaved changes found.</strong> This device has edits from an earlier session that were
            never saved. You&apos;re seeing the saved version.
        </p>
        <div className={styles.actions}>
            <button type="button" className={styles.secondary} onClick={onDiscard}>
                Discard them
            </button>
            <button type="button" className={styles.primary} onClick={onRestore}>
                Restore my changes
            </button>
        </div>
    </div>
);

export default DraftBanner;
