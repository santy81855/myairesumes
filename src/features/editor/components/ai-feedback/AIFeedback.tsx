"use client";
import { useState } from "react";
import styles from "./AIFeedback.module.css";
import { sendAIFeedback } from "@/features/editor/actions/aiFeedback";

export type Generation = { promptId: string; operation: "generate" | "enhance"; output: string };

const Thumb = ({ down }: { down?: boolean }) => (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" style={down ? { transform: "rotate(180deg)" } : undefined}>
        <path d="M7 10v11H3V10h4Zm2 11V10l4.6-7.2a1.6 1.6 0 0 1 2.9 1.2L15.6 9H20a2 2 0 0 1 2 2.3l-1.4 8A2 2 0 0 1 18.6 21H9Z" fill="currentColor" />
    </svg>
);

/** "Was this helpful?" with thumbs up/down for the last AI generation. */
const AIFeedback = ({ generation }: { generation: Generation }) => {
    const [rating, setRating] = useState<1 | -1 | null>(null);
    const [id, setId] = useState<string | undefined>();

    const vote = async (value: 1 | -1) => {
        if (value === rating) return;
        setRating(value);
        const result = await sendAIFeedback({ ...generation, rating: value, id });
        if (result.ok) setId(result.id);
    };

    return (
        <div className={styles.feedback} role="group" aria-label="Rate this AI text">
            <span className={styles.prompt}>{rating ? "Thanks for the feedback" : "Was this helpful?"}</span>
            <button type="button" className={`${styles.thumb} ${rating === 1 ? styles.up : ""}`} aria-pressed={rating === 1} aria-label="Helpful" title="Helpful" onClick={() => vote(1)}>
                <Thumb />
            </button>
            <button type="button" className={`${styles.thumb} ${rating === -1 ? styles.down : ""}`} aria-pressed={rating === -1} aria-label="Not helpful" title="Not helpful" onClick={() => vote(-1)}>
                <Thumb down />
            </button>
        </div>
    );
};

export default AIFeedback;
