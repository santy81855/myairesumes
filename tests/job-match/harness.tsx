import { createRoot } from "react-dom/client";
import { ResumeContext, useAppContext } from "@/app/providers";
import JobMenu from "@/features/editor/components/side-menu/job-menu/JobMenu";
import TailorCard from "@/features/editor/components/side-menu/job-menu/TailorCard";
import { useEffect } from "react";
import "@/app/globals.css";
import { fixture } from "../pdf-fidelity/fixture";

const w = window as any;
const Panel = () => {
    const ctx = useAppContext();
    w.ctx = ctx;
    useEffect(() => {
        // Record saves so tests can check the editor saves before asking for suggestions.
        ctx.setSaveControls({ status: { state: "saved" }, saveNow: async () => { w.events.push("save"); }, keepMine: async () => {}, loadLatest() {} } as any);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const doc = ctx.documentArray.find((d: any) => d.id === "doc1");
    // The editor's dark side-panel theme (editor/layout.module.css, ExpandedMenu).
    const theme: any = { width: 350, padding: 16, color: "#202520", background: "rgb(36,45,37)", "--editor-side-menu-background-rgb": "36,45,37", "--editor-side-menu-text-rgb": "232,235,225", "--editor-side-menu-low-contrast-text-rgb": "181,190,171", "--editor-accent-color-rgb": "206,72,33", "--editor-accent-color-hover-rgb": "177,57,24", "--editor-side-menu-accent-rgb": "206,72,33" };
    return doc ? <div style={theme}><JobMenu document={doc}><TailorCard document={doc} /></JobMenu></div> : null;
};
w.start = (jobDescription = "") => {
    // ResumeContext loads the document array from localStorage when it mounts.
    const doc = fixture("basic", "Helvetica", false);
    localStorage.setItem("documentArray", JSON.stringify([{ id: "doc1", information: { ...doc.information, jobDescription, jobTitle: "Frontend Engineer" } }]));
    createRoot(document.getElementById("root")!).render(<ResumeContext><Panel /></ResumeContext>);
};
w.info = () => w.ctx.documentArray.find((d: any) => d.id === "doc1")?.information;
w.addSkill = (skill: string) => {
    const { documentArray, setDocumentArray } = w.ctx;
    setDocumentArray(documentArray.map((d: any) => ({ ...d, information: { ...d.information, skillArray: [...d.information.skillArray, skill] } })));
};

// Fake /api/tailor: window.tailorReply = { status, body }.
w.events = [];
w.fetch = async (url: string, init: any) => {
    w.events.push("fetch " + url + " " + init.body);
    const { status = 200, body } = w.tailorReply ?? {};
    await new Promise((r) => setTimeout(r, 150));
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
};
