"use client";
import ScaledPage from "@/features/editor/components/scaled-page/ScaledPage";
import styles from "./DocumentCard.module.css";
import { formatDateMonthDayYear } from "@/lib/date";
import { motion, useReducedMotion } from "framer-motion";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "react-toastify";
import { duplicateDocument } from "@/features/editor/actions/versions";

type DocumentCardProps = {
    doc: any;
    type: string;
    templates: any;
};

const DocumentCard = ({ templates, doc, type }: DocumentCardProps) => {
    const [hover, setHover] = useState(false);
    const reduceMotion = useReducedMotion();
    const router = useRouter();
    const [duplicating, setDuplicating] = useState(false);

    const duplicate = async () => {
        setDuplicating(true);
        const result = await duplicateDocument(type, doc.id);
        setDuplicating(false);
        if (result.error) { toast.error(result.error); return; }
        toast.success(`Created “Copy of ${doc.information.documentName}” in ${type === "resume" ? "Resumes" : "Cover Letters"}.`);
        router.refresh();
    };

    const timeAgo = (timestamp: string) => {
        const currentDate = new Date();
        const targetDate = new Date(timestamp);
        const elapsedMs = currentDate.getTime() - targetDate.getTime();

        // Calculate elapsed time in minutes
        const elapsedMinutes = Math.round(elapsedMs / (1000 * 60));

        if (elapsedMinutes < 1) {
            return "just now";
        } else if (elapsedMinutes === 1) {
            return "1 minute ago";
        } else if (elapsedMinutes < 60) {
            return `${elapsedMinutes} minutes ago`;
        } else if (elapsedMinutes < 1440) {
            const hours = Math.floor(elapsedMinutes / 60);
            return `${hours} hour${hours !== 1 ? "s" : ""} ago`;
        } else {
            const days = Math.floor(elapsedMinutes / 1440);
            return `${days} day${days !== 1 ? "s" : ""} ago`;
        }
    };

    return (
        <section
            className={styles.resumeCard}
            key={doc.id}
            onMouseOverCapture={() => setHover(true)}
            onMouseLeave={() => setHover(false)}
        >
            <div className={styles.resumeContainer}>
                <motion.div
                    className={styles.resume}
                    initial={{ y: 0 }}
                    animate={{ y: hover && !reduceMotion ? "-3%" : 0 }}
                    transition={{ duration: reduceMotion ? 0 : 0.2 }}
                >
                    <ScaledPage>
                        {
                            templates[
                                doc.information.template as keyof typeof templates
                            ]?.previewComponent
                        }
                    </ScaledPage>
                </motion.div>
            </div>
            <div className={styles.resumeInfoContainer}>
                <div className={styles.resumeInfo}>
                    <div className={styles.textItem}>
                        <p className={styles.label}>Name</p>
                        <p className={styles.title}>
                            {doc.information.documentName}
                        </p>
                    </div>

                    <div className={styles.textItem}>
                        <p className={styles.label}>Description</p>
                        <p className={styles.description}>
                            {doc.information.description}
                        </p>
                    </div>
                </div>
            </div>
            <section className={styles.optionContainer}>
                <a
                    className={styles.option}
                    title={`Edit ${
                        type === "resume" ? "Resume" : "Cover Letter"
                    }`}
                    href={`/editor/${type}/${doc.id}`}
                >
                    Edit
                </a>
                <button
                    type="button"
                    className={styles.option}
                    title={`Duplicate this ${type === "resume" ? "resume" : "cover letter"}`}
                    onClick={duplicate}
                    disabled={duplicating}
                >
                    {duplicating ? "Duplicating…" : "Duplicate"}
                </button>
                <p
                    title={formatDateMonthDayYear(doc.updatedAt)}
                    className={styles.date}
                >
                    {timeAgo(doc.updatedAt)}
                </p>
            </section>
        </section>
    );
};

export default DocumentCard;
