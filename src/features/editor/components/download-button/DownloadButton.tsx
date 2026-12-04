"use client";
import { useState, type ReactElement, type ReactNode } from "react";
import { toast } from "react-toastify";
import styles from "./DownloadButton.module.css";

type DownloadButtonProps = {
    fileName: string;
    /** Builds the react-pdf <Document> at click time, so it is always the latest version. */
    getDocument: () => ReactElement;
    className?: string;
    icon?: ReactNode;
};

/**
 * Generates the PDF only when clicked. PDFDownloadLink re-rendered the whole PDF
 * after every edit, which made typing in the editor slow.
 */
const DownloadButton = ({ fileName, getDocument, className, icon }: DownloadButtonProps) => {
    const [isGenerating, setIsGenerating] = useState(false);

    const handleClick = async () => {
        if (isGenerating) return;
        setIsGenerating(true);
        try {
            const { pdf } = await import("@react-pdf/renderer");
            const blob = await pdf(getDocument() as any).toBlob();
            const url = URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = url;
            link.download = fileName;
            document.body.appendChild(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 10_000);
        } catch (error) {
            console.error("PDF generation failed", error);
            toast.error("Couldn't create the PDF. Please try again.");
        } finally {
            setIsGenerating(false);
        }
    };

    return (
        <button
            type="button"
            className={`${className ?? ""} ${isGenerating ? styles.busy : ""}`}
            title={isGenerating ? "Preparing your PDF" : "Download as PDF"}
            onClick={handleClick}
            disabled={isGenerating}
            aria-busy={isGenerating}
        >
            {isGenerating ? <span className={styles.spinner} aria-hidden="true" /> : icon}
            <p>{isGenerating ? "Preparing…" : "Download"}</p>
        </button>
    );
};

export default DownloadButton;
