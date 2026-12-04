import { createRoot } from "react-dom/client";
import AIFeedback from "@/features/editor/components/ai-feedback/AIFeedback";
import "@/app/globals.css";

(window as any).start = () =>
    createRoot(document.getElementById("root")!).render(
        <div style={{ width: 500, padding: 20, background: "white" }}>
            <AIFeedback generation={{ promptId: "experienceBullet", operation: "generate", output: "Built a scheduler." }} />
        </div>
    );
