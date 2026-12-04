import { createRoot } from "react-dom/client";
import { ResumeContext, useAppContext } from "@/app/providers";
import DocumentContainer from "@/features/editor/components/document-container/DocumentContainer";
import LastSavedDisplay from "@/features/editor/components/last-saved-display/LastSavedDisplay";
import { registerPdfFonts } from "@/features/editor/lib/fonts";
import "@/app/globals.css";
import { fixture } from "../pdf-fidelity/fixture";

const w = window as any;
const Expose = () => { w.ctx = useAppContext(); return null; };

w.serverDoc = () => {
    const doc = fixture("basic", "Times-Roman", false);
    return { id: "doc1", information: doc.information, updatedAt: "2026-12-01T10:00:00.000Z" };
};
w.start = () => {
    registerPdfFonts();
    const server = w.serverDoc();
    createRoot(document.getElementById("root")!).render(
        <ResumeContext>
            <DocumentContainer document={server} type="resume" />
            <LastSavedDisplay document={server} />
            <Expose />
        </ResumeContext>
    );
};
w.currentSummary = () => w.ctx.documentArray.find((d: any) => d.id === "doc1")?.information.summary;
w.edit = (summary: string) => {
    const { documentArray, setDocumentArray } = w.ctx;
    setDocumentArray(documentArray.map((d: any) => (d.id === "doc1" ? { ...d, information: { ...d.information, summary } } : d)));
};
