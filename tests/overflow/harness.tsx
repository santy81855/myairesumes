import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import ScaledPage from "@/features/editor/components/scaled-page/ScaledPage";
import { getAllResumeTemplates, getAllCoverLetterTemplates } from "@/features/editor/lib/document";
import { detectPageOverflow } from "@/features/editor/lib/overflow";
import { fitToPage } from "@/features/editor/lib/fitToPage";
import "@/app/globals.css";
import { DndProvider } from "react-dnd";
import { HTML5Backend } from "react-dnd-html5-backend";
import { ResumeContext } from "@/app/providers";
import { fixture } from "../pdf-fidelity/fixture";
import { pdf } from "@react-pdf/renderer";
import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import { registerPdfFonts } from "@/features/editor/lib/fonts";

GlobalWorkerOptions.workerSrc = "/worker.mjs";

const root = createRoot(document.getElementById("root")!);
const w = window as any;
const render = async (doc: any, letter: boolean, template: string) => {
    const registry = letter ? getAllCoverLetterTemplates : getAllResumeTemplates;
    const variants = registry(doc, false) as any;
    flushSync(() => root.render(<ResumeContext><DndProvider backend={HTML5Backend}><div style={{ width: 800 }}><ScaledPage>{variants[template].editorComponent}</ScaledPage></div></DndProvider></ResumeContext>));
    await document.fonts.ready;
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
};
const pageElement = () => document.querySelector("[data-scaled-page]") as HTMLElement;
w.detect = async (template: string, font: string, letter: boolean, overflow: boolean, style?: any) => {
    const doc = fixture(template, font, letter, overflow);
    if (style) doc.information.style = style;
    doc.currentPage = doc.information.currentPage = 1;
    await render(doc, letter, template);
    return detectPageOverflow(pageElement());
};
// Ground truth from the PDF: lines dropped (fewer than the editor shows) or past the page edge.
w.pdfOverflows = async (template: string, font: string, letter: boolean, overflow: boolean, style?: any) => {
    registerPdfFonts();
    const doc = fixture(template, font, letter, overflow);
    if (style) doc.information.style = style;
    const registry = letter ? getAllCoverLetterTemplates : getAllResumeTemplates;
    const blob = await pdf((registry(doc, false) as any)[template].downloadComponent).toBlob();
    const parsed = await getDocument({ data: await blob.arrayBuffer(), standardFontDataUrl: "/standard_fonts/" }).promise;
    const page = await parsed.getPage(1);
    const height = page.getViewport({ scale: 1 }).height;
    const items = (await page.getTextContent()).items.filter((i: any) => i.str.trim());
    // Count letters and digits: layout-independent (rows, bullets, spacing differ).
    const letters = (s: string) => (s.match(/[\p{L}\p{N}]/gu) ?? []).length;
    const pdfChars = letters(items.filter((i: any) => i.transform[5] >= 0 && i.transform[5] <= height).map((i: any) => i.str).join(""));
    const pastEdge = items.some((i: any) => i.transform[5] < 0 || i.transform[5] > height);
    // Squeezed text boxes make lines collide: different baselines closer than most of a line.
    const boxes = items.map((i: any) => ({ x: i.transform[4], w: i.width, y: i.transform[5], h: i.height }));
    const overlapping = boxes.some((a: any, n: number) => boxes.some((b: any, m: number) => m > n &&
        Math.abs(a.y - b.y) > 0.5 && Math.abs(a.y - b.y) < 0.8 * Math.min(a.h, b.h) &&
        a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1));
    await parsed.destroy();
    await w.detect(template, font, letter, overflow, style);
    const editorChars = letters(pageElement().textContent ?? "");
    // Natural size: lay the page out with shrinking disabled; content past the page edge
    // means the layout only fits by squeezing.
    const noShrink = document.createElement("style");
    noShrink.textContent = "[data-scaled-page] * { flex-shrink: 0 !important; }";
    document.head.appendChild(noShrink);
    await new Promise(requestAnimationFrame);
    const pageBox = (pageElement().querySelector("page") as HTMLElement).getBoundingClientRect();
    let naturalBottom = 0;
    for (const t of Array.from(pageElement().querySelectorAll("text"))) {
        const range = document.createRange();
        range.selectNodeContents(t);
        for (const r of Array.from(range.getClientRects())) if (r.width >= 0.5) naturalBottom = Math.max(naturalBottom, r.bottom);
    }
    noShrink.remove();
    const tooTall = naturalBottom > pageBox.bottom + 1;
    return { overflows: pastEdge || overlapping || pdfChars < editorChars || tooTall, lost: pastEdge || pdfChars < editorChars, pdfLines: pdfChars, editorLines: editorChars };
};
w.fit = async (template: string, font: string, letter: boolean) => {
    const doc = fixture(template, font, letter, true);
    doc.currentPage = doc.information.currentPage = 1;
    const result = await fitToPage(doc.information.style, async (style) => {
        await render({ ...doc, information: { ...doc.information, style } }, letter, template);
        return detectPageOverflow(pageElement()).overflowing;
    });
    return { ...result, start: doc.information.style };
};
