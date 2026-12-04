"use client";
// Read the text of a PDF resume in the browser (the file never leaves the device;
// only the text is sent to be structured).

const MAX_PAGES = 8;

// Copied into public/ by scripts/copy-pdf-worker.mjs (webpack can't minify the worker).
// Tests serve it from their own path.
const workerSrc = () => (globalThis as any).__pdfWorkerSrc ?? "/pdf.worker.min.mjs";

type Item = { str: string; x: number; y: number };

/** Group text items into lines (same baseline), top to bottom, left to right. */
export const itemsToText = (pages: Item[][]) =>
    pages
        .map((items) => {
            const lines: { y: number; items: Item[] }[] = [];
            for (const item of items.filter((i) => i.str.trim())) {
                const line = lines.find((l) => Math.abs(l.y - item.y) < 3);
                if (line) line.items.push(item);
                else lines.push({ y: item.y, items: [item] });
            }
            return lines
                .sort((a, b) => b.y - a.y)
                .map((l) => l.items.sort((a, b) => a.x - b.x).map((i) => i.str.trim()).join(" "))
                .join("\n");
        })
        .join("\n\n")
        .trim();

export const extractPdfText = async (data: ArrayBuffer): Promise<string> => {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = workerSrc();
    const pdf = await pdfjs.getDocument({ data }).promise;
    const pages: Item[][] = [];
    for (let n = 1; n <= Math.min(pdf.numPages, MAX_PAGES); n++) {
        const content = await (await pdf.getPage(n)).getTextContent();
        pages.push(
            (content.items as any[])
                .filter((i) => typeof i.str === "string")
                .map((i) => ({ str: i.str, x: i.transform[4], y: i.transform[5] }))
        );
    }
    return itemsToText(pages);
};
