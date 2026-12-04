import { createRoot } from "react-dom/client";
import { useEffect } from "react";
import { ResumeContext, useAppContext } from "@/app/providers";
import HistoryDialog from "@/features/editor/components/history/HistoryDialog";
import "@/app/globals.css";
import { fixture } from "../pdf-fidelity/fixture";

const w = window as any;
w.events = [];
const doc = fixture("basic", "Helvetica", false);
w.versionInfo = (summary: string, template = "basic") => ({ ...doc.information, template, summary });

const Controls = () => {
    const ctx = useAppContext();
    useEffect(() => {
        ctx.setSaveControls({ status: { state: "saved" }, saveNow: async () => { w.events.push("save"); }, keepMine: async () => {}, loadLatest: () => { w.events.push("reload"); } } as any);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return null;
};
w.start = () => {
    createRoot(document.getElementById("root")!).render(
        <ResumeContext>
            <Controls />
            <HistoryDialog type="resume" document={{ id: "doc1", information: doc.information }} onClose={() => w.events.push("close")} />
        </ResumeContext>
    );
};
