import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { pdf } from "@react-pdf/renderer";
import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import DocumentContainer from "@/features/editor/components/document-container/DocumentContainer";
import { getAllResumeTemplates, getAllCoverLetterTemplates } from "@/features/editor/lib/document";
import "@/app/globals.css";
import { registerPdfFonts } from "@/features/editor/lib/fonts";
import { fixture } from "./fixture";
import { domLines, lines } from "./measure";

GlobalWorkerOptions.workerSrc = "/worker.mjs";
const root = createRoot(document.querySelector("#root")!);
let parsed: Awaited<ReturnType<typeof getDocument>["promise"]>;
Object.assign(window, {
    async prepare(template: string, font: string, letter: boolean) {
        registerPdfFonts();
        const doc = fixture(template, font, letter);
        const registry = letter ? getAllCoverLetterTemplates : getAllResumeTemplates;
        const variants = registry(doc, false);
        const element = variants[template as keyof typeof variants].downloadComponent;
        const blob = await pdf(element).toBlob();
        if (parsed) await parsed.destroy();
        parsed = await getDocument({data: await blob.arrayBuffer(), standardFontDataUrl: "/standard_fonts/"}).promise;
        if (parsed.numPages !== 2) throw Error("Expected two PDF pages");
    },
    async measure(template: string, font: string, letter: boolean, number: number) {
        const doc = fixture(template, font, letter);
        doc.currentPage = doc.information.currentPage = number;
        Object.assign(window, {fixtureContext: {documentArray: [doc], setDocumentArray() {}}});
        flushSync(() => root.render(<DocumentContainer key={[template,font,letter,number].join("-")}
            document={doc} type={letter ? "cover-letter" : "resume"}/>));
        await new Promise(requestAnimationFrame);
        await document.fonts.ready;
        await new Promise(requestAnimationFrame);
        const page = await parsed.getPage(number);
        const viewport = page.getViewport({scale: 1});
        const items = (await page.getTextContent()).items;
        const {editor, boundaries} = domLines(document.querySelector("#root section section"));
        const exported = lines(items.flatMap(item => "str" in item ? [{
            str: item.str, x: item.transform[4], y: viewport.height - item.transform[5]
        }] : []), boundaries);
        if (!editor.length || !exported.length) throw Error("Empty page");
        return {editor, exported};
    },
    async raster(number: number) {
        const page = await parsed.getPage(number);
        const viewport = page.getViewport({scale: 1});
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        await page.render({viewport, canvasContext: canvas.getContext("2d")!}).promise;
        return canvas.toDataURL().split(",")[1];
    }
});
