import { createRoot } from "react-dom/client";
import { useState } from "react";
import { Document, Page, Text } from "@react-pdf/renderer";
import DownloadButton from "@/features/editor/components/download-button/DownloadButton";

// Count every blob URL the page creates: PDFDownloadLink creates one per render.
const w = window as any;
w.blobUrls = 0;
const original = URL.createObjectURL.bind(URL);
URL.createObjectURL = (obj: Blob | MediaSource) => { w.blobUrls++; return original(obj); };

const App = () => {
    const [text, setText] = useState("Version 0");
    w.edit = (value: string) => setText(value);
    return (
        <DownloadButton
            fileName="My Resume.pdf"
            getDocument={() => (
                <Document><Page size="LETTER"><Text>{text}</Text></Page></Document>
            )}
        />
    );
};
createRoot(document.getElementById("root")!).render(<App />);
