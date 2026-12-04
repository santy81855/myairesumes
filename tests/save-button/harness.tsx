import { createRoot } from "react-dom/client";
import { useEffect } from "react";
import { ToastContainer } from "react-toastify";
import { ResumeContext, useAppContext } from "@/app/providers";
import SaveButton from "@/features/editor/components/save-button/SaveButton";
import "@/app/globals.css";

const w = window as any;
w.calls = 0;
// window.reply: the status saveNow resolves with; window.delay: how long the save takes.
const Controls = () => {
    const ctx = useAppContext();
    useEffect(() => {
        ctx.setSaveControls({
            status: { state: "saved" },
            saveNow: async () => { w.calls++; await new Promise((r) => setTimeout(r, w.delay ?? 50)); return w.reply; },
            keepMine: async () => {}, loadLatest: () => {},
        } as any);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return null;
};
w.start = () => createRoot(document.getElementById("root")!).render(
    <ResumeContext>
        <Controls />
        <SaveButton icon={null} />
        <ToastContainer />
    </ResumeContext>
);
