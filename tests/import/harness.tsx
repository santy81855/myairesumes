import { createRoot } from "react-dom/client";
import { Document, Page, Text, pdf } from "@react-pdf/renderer";
import ImportResume from "@/features/dashboard/components/profile/import-resume/ImportResume";
import "@/app/globals.css";

const w = window as any;
w.__pdfWorkerSrc = "/worker.mjs";
w.saved = [];
w.start = () =>
    createRoot(document.getElementById("root")!).render(
        <div style={{ width: 800, padding: 20 }}>
            <ImportResume basicInfo={{ email: "old@x.com", work: [{ id: 1, company: "Beta LLC", position: "Intern" }], skills: [{ id: 1, skill: "React" }], education: [], projects: [] }} />
        </div>
    );

/** A real PDF with these lines of text (or none), as base64. */
w.makePdf = async (lines: string[]) => {
    const blob = await pdf(
        <Document><Page size="LETTER" style={{ padding: 40 }}>{lines.map((l, i) => <Text key={i} style={{ fontSize: 11 }}>{l}</Text>)}</Page></Document>
    ).toBlob();
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let s = ""; bytes.forEach((b) => (s += String.fromCharCode(b)));
    return btoa(s);
};

// Fake /api/import: window.importReply = { status, body }; records the text it was sent.
w.fetch = async (_url: string, init: any) => {
    w.sentText = JSON.parse(init.body).text;
    await new Promise((r) => setTimeout(r, 100));
    const { status = 200, body } = w.importReply ?? {};
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
};
