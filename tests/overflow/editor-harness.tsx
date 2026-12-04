import { createRoot } from "react-dom/client";
import { ResumeContext, useAppContext } from "@/app/providers";
import DocumentContainer from "@/features/editor/components/document-container/DocumentContainer";
import "@/app/globals.css";
import { fixture } from "../pdf-fidelity/fixture";

const w = window as any;
const Expose = () => { w.ctx = useAppContext(); return null; };
w.start = (overflow: boolean) => {
    const doc = fixture("basic", "Helvetica", false, overflow);
    createRoot(document.getElementById("root")!).render(
        <ResumeContext>
            {/* The editor page gives the document its width; globals.css shrink-wraps #root. */}
            <div style={{ width: 1000 }}>
            <DocumentContainer document={{ id: "doc1", information: doc.information, updatedAt: "2026-12-01T10:00:00.000Z" }} type="resume" />
            </div>
            <Expose />
        </ResumeContext>
    );
};
w.style = () => w.ctx.documentArray.find((d: any) => d.id === "doc1")?.information.style;
