"use client";
import { useMemo, useState } from "react";
import styles from "./JobMenu.module.css";
import MenuContainer from "../menu-container/MenuContainer";
import { jobIcon } from "@/components/icons/iconSVG";
import { useAppContext } from "@/app/providers";
import { matchJob } from "@/features/editor/lib/jobMatch";

/** Score band: label and colour class. */
export const scoreBand = (score: number) =>
    score >= 70 ? { label: "Strong match", tone: "strong" } : score >= 40 ? { label: "Fair match", tone: "fair" } : { label: "Low match", tone: "low" };

const ScoreRing = ({ score }: { score: number }) => {
    const r = 34, c = 2 * Math.PI * r;
    const band = scoreBand(score);
    return (
        <div className={`${styles.ring} ${styles[band.tone]}`} role="img" aria-label={`Match score ${score} out of 100, ${band.label}`}>
            <svg viewBox="0 0 80 80" width="80" height="80" aria-hidden="true">
                <circle cx="40" cy="40" r={r} className={styles.ringTrack} />
                <circle cx="40" cy="40" r={r} className={styles.ringValue} strokeDasharray={`${(score / 100) * c} ${c}`} transform="rotate(-90 40 40)" />
            </svg>
            <span className={styles.ringNumber} data-testid="match-score">{score}</span>
        </div>
    );
};

const JobMenu = ({ document, children }: { document: any; children?: React.ReactNode }) => {
    const { documentArray, setDocumentArray } = useAppContext();
    const description: string = document.information.jobDescription ?? "";
    const [editing, setEditing] = useState(!description.trim());
    const [draft, setDraft] = useState(description);
    const result = useMemo(() => matchJob(description, document.information), [description, document.information]);

    const saveDescription = () => {
        const jobDescription = draft.trim();
        setDocumentArray(
            documentArray.map((d: any) => (d.id === document.id ? { ...d, information: { ...d.information, jobDescription } } : d))
        );
        setEditing(!jobDescription);
    };

    return (
        <MenuContainer>
            <section className={styles.titleContainer}>
                {jobIcon}
                <h2 className={styles.title}>Job match</h2>
            </section>
            {document.information.jobTitle && !/^example/i.test(document.information.jobTitle) && (
                <p className={styles.subtitle}>For {document.information.jobTitle}</p>
            )}

            {editing ? (
                <section className={styles.card}>
                    <label htmlFor="job-description" className={styles.label}>Job description</label>
                    <textarea
                        id="job-description"
                        className={styles.textarea}
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        placeholder="Paste the job posting here to see how well your resume matches it."
                        rows={8}
                    />
                    <div className={styles.actions}>
                        {description.trim() && (
                            <button className={styles.secondary} onClick={() => { setDraft(description); setEditing(false); }}>Cancel</button>
                        )}
                        <button className={styles.primary} onClick={saveDescription} disabled={!draft.trim()}>Check match</button>
                    </div>
                </section>
            ) : (
                result.score !== null && (
                    <>
                        <section className={styles.card}>
                            <div className={styles.scoreRow}>
                                <ScoreRing score={result.score} />
                                <div>
                                    <p className={styles.band} data-testid="match-band">{scoreBand(result.score).label}</p>
                                    <p className={styles.muted}>
                                        Your resume mentions {result.matched.length} of the posting&apos;s {result.total} key terms.
                                    </p>
                                    <button className={styles.link} onClick={() => { setDraft(description); setEditing(true); }}>Edit job description</button>
                                </div>
                            </div>
                        </section>
                        {children}
                        {result.missing.length > 0 && (
                            <section className={styles.card}>
                                <h3 className={styles.label}>Missing ({result.missing.length})</h3>
                                <p className={styles.muted}>Add these where they honestly describe your experience.</p>
                                <ul className={styles.chips} data-testid="missing">
                                    {result.missing.map((term) => <li key={term} className={`${styles.chip} ${styles.chipMissing}`}>{term}</li>)}
                                </ul>
                            </section>
                        )}
                        {result.matched.length > 0 && (
                            <section className={styles.card}>
                                <h3 className={styles.label}>Found ({result.matched.length})</h3>
                                <ul className={styles.chips} data-testid="matched">
                                    {result.matched.map((term) => <li key={term} className={`${styles.chip} ${styles.chipFound}`}>{term}</li>)}
                                </ul>
                            </section>
                        )}
                    </>
                )
            )}
        </MenuContainer>
    );
};

export default JobMenu;
