import { createRoot } from "react-dom/client";
import ScaledPage from "@/features/editor/components/scaled-page/ScaledPage";
import { getAllResumeTemplates } from "@/features/editor/lib/document";
import "@/app/globals.css";
import { fixture } from "../pdf-fidelity/fixture";

const w = window as any;
/** A template's preview at a given on-screen width, as the dashboard and editor show it. */
w.show = (template: string, width: number) => {
    const doc = fixture(template, "Times-Roman", false);
    doc.information.style.baseFontSize = 12;
    const preview = (getAllResumeTemplates(doc, false) as any)[template].previewComponent;
    createRoot(document.getElementById("root")!).render(<div style={{ width }}><ScaledPage>{preview}</ScaledPage></div>);
};
/** Height (or width, for vertical rules) on screen of each rule's painted part. */
w.ruleSizes = () => Array.from(document.querySelectorAll("[data-rule]")).map((el) => {
    const r = (el.firstElementChild ?? el).getBoundingClientRect();
    return el.getAttribute("data-rule") === "vertical" ? r.width : r.height;
});
