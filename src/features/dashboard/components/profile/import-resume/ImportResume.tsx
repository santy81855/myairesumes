"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { toast } from "react-toastify";
import styles from "./ImportResume.module.css";
import { countItems, itemKeys, profileKeys, type ResumeImport } from "@/features/dashboard/lib/importResume";
import { importToProfile } from "@/features/dashboard/actions/importResume";
import { extractPdfText } from "@/features/dashboard/lib/pdfText";

type Step = "source" | "reading" | "review";
const MAX_FILE_BYTES = 5 * 1024 * 1024;

const dates = (start: string, end: string) => {
    const f = (d: string) => (d === "Present" ? "Present" : d ? new Date(d + "T00:00:00").toLocaleDateString(undefined, { month: "short", year: "numeric" }) : "");
    return [f(start), f(end)].filter(Boolean).join(" – ");
};

const ImportDialog = ({ basicInfo, onClose }: { basicInfo: any; onClose: () => void }) => {
    const router = useRouter();
    const [step, setStep] = useState<Step>("source");
    const [tab, setTab] = useState<"pdf" | "text">("pdf");
    const [text, setText] = useState("");
    const [fileName, setFileName] = useState("");
    const [error, setError] = useState("");
    const [result, setResult] = useState<ResumeImport | null>(null);
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [contact, setContact] = useState(false);
    const [saving, setSaving] = useState(false);
    const fileInput = useRef<HTMLInputElement>(null);
    const existing = useMemo(() => profileKeys(basicInfo), [basicInfo]);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !saving) onClose(); };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose, saving]);

    const readFile = async (file: File) => {
        setError(""); setFileName(file.name); setText("");
        if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) return setError("Choose a PDF file, or paste the text instead.");
        if (file.size > MAX_FILE_BYTES) return setError("That file is larger than 5 MB. Choose a smaller PDF, or paste the text instead.");
        try {
            const extracted = await extractPdfText(await file.arrayBuffer());
            if (extracted.replace(/\s/g, "").length < 50) return setError("This PDF has no selectable text (it may be a scan). Paste the text instead.");
            setText(extracted);
        } catch {
            setError("Couldn't open that PDF. Paste the text instead.");
        }
    };

    const read = async () => {
        setError(""); setStep("reading");
        try {
            const res = await fetch("/api/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) });
            const body = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(body.error || "Couldn't read your resume. Please try again.");
            const r: ResumeImport = body.import;
            if (!countItems(r) && !Object.values(r.contact).some(Boolean)) throw new Error("We couldn't find resume details in that text.");
            // Everything new starts selected; what the profile already has is shown but not added.
            const ids = new Set<string>();
            r.work.forEach((w, i) => !existing.work.has(itemKeys.work(w)) && ids.add(`work-${i}`));
            r.education.forEach((e, i) => !existing.education.has(itemKeys.education(e)) && ids.add(`education-${i}`));
            r.skills.forEach((s, i) => !existing.skills.has(itemKeys.skills(s)) && ids.add(`skills-${i}`));
            r.projects.forEach((p, i) => !existing.projects.has(itemKeys.projects(p)) && ids.add(`projects-${i}`));
            setSelected(ids);
            setContact(!basicInfo?.email && Object.values(r.contact).some(Boolean));
            setResult(r);
            setStep("review");
        } catch (e) {
            setError(e instanceof Error ? e.message : "Couldn't read your resume.");
            setStep("source");
        }
    };

    const toggle = (id: string) => setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

    const save = async () => {
        if (!result) return;
        setSaving(true);
        const pick = <T,>(kind: string, items: T[]) => items.filter((_, i) => selected.has(`${kind}-${i}`));
        const selection: ResumeImport = {
            contact: result.contact,
            work: pick("work", result.work),
            education: pick("education", result.education),
            skills: pick("skills", result.skills),
            projects: pick("projects", result.projects),
        };
        const res = await importToProfile(selection, { contact });
        setSaving(false);
        if (!res.ok) return setError(res.error ?? "Couldn't save. Please try again.");
        toast.success("Added to your profile. New resumes will start from it.");
        onClose();
        router.refresh();
    };

    const total = selected.size + (contact ? 1 : 0);

    // A render function, not a component: a component defined here would remount on every
    // render and lose keyboard focus when a checkbox is toggled.
    const section = ({ kind, title, items, render }: { kind: keyof typeof itemKeys; title: string; items: any[]; render: (item: any) => JSX.Element }) =>
        items.length ? (
            <section className={styles.group}>
                <h3 className={styles.groupTitle}>{title} <span>({items.length})</span></h3>
                <ul className={kind === "skills" ? styles.chips : styles.cards}>
                    {items.map((item, i) => {
                        const id = `${kind}-${i}`;
                        const dup = existing[kind].has(itemKeys[kind](item));
                        return (
                            <li key={id}>
                                <label className={`${kind === "skills" ? styles.chip : styles.card} ${selected.has(id) ? styles.on : ""} ${dup ? styles.dup : ""}`}>
                                    <input type="checkbox" checked={selected.has(id)} disabled={dup} onChange={() => toggle(id)} />
                                    <span className={styles.cardBody}>
                                        {render(item)}
                                        {dup && <span className={styles.dupNote}>Already in your profile</span>}
                                    </span>
                                </label>
                            </li>
                        );
                    })}
                </ul>
            </section>
        ) : null;

    return createPortal(
        <div className={styles.backdrop} onClick={() => !saving && onClose()}>
            <div className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby="import-title" onClick={(e) => e.stopPropagation()}>
                <header className={styles.header}>
                    <div>
                        <h2 id="import-title" className={styles.title}>Import your resume</h2>
                        <p className={styles.sub}>
                            {step === "review" ? "Choose what to add to your profile. Nothing is added until you confirm." : "Fill your profile from an existing resume or your LinkedIn profile."}
                        </p>
                    </div>
                    <button className={styles.close} onClick={onClose} aria-label="Close" disabled={saving}>×</button>
                </header>

                {step === "source" && (
                    <div className={styles.body}>
                        <div className={styles.tabs} role="tablist">
                            <button role="tab" aria-selected={tab === "pdf"} className={tab === "pdf" ? styles.tabOn : styles.tab} onClick={() => setTab("pdf")}>Upload PDF</button>
                            <button role="tab" aria-selected={tab === "text"} className={tab === "text" ? styles.tabOn : styles.tab} onClick={() => setTab("text")}>Paste text</button>
                        </div>
                        {tab === "pdf" ? (
                            <div
                                className={styles.drop}
                                onDragOver={(e) => e.preventDefault()}
                                onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) readFile(f); }}
                            >
                                <p className={styles.dropTitle}>{fileName && text ? `Read ${fileName}` : "Drop your resume PDF here"}</p>
                                <p className={styles.dropHint}>{fileName && text ? `${text.length.toLocaleString()} characters of text found.` : "The file stays on your device; only its text is sent."}</p>
                                <button className={styles.secondary} onClick={() => fileInput.current?.click()}>{fileName ? "Choose another file" : "Choose a file"}</button>
                                <input ref={fileInput} type="file" accept="application/pdf,.pdf" hidden aria-label="Resume PDF" onChange={(e) => { const f = e.target.files?.[0]; if (f) readFile(f); e.target.value = ""; }} />
                            </div>
                        ) : (
                            <>
                                <label htmlFor="import-text" className={styles.label}>Resume or LinkedIn profile text</label>
                                <textarea
                                    id="import-text"
                                    className={styles.textarea}
                                    value={text}
                                    onChange={(e) => setText(e.target.value)}
                                    placeholder="Open your LinkedIn profile (or resume), select all, copy, and paste it here."
                                    rows={12}
                                />
                            </>
                        )}
                        {error && <p className={styles.error} role="alert">{error}</p>}
                    </div>
                )}

                {step === "reading" && <p className={styles.status} role="status"><span className={styles.spinner} aria-hidden="true" />Reading your resume…</p>}

                {step === "review" && result && (
                    <div className={styles.body}>
                        {Object.values(result.contact).some(Boolean) && (
                            <section className={styles.group}>
                                <h3 className={styles.groupTitle}>Name and contact</h3>
                                <label className={`${styles.card} ${contact ? styles.on : ""}`}>
                                    <input type="checkbox" checked={contact} onChange={() => setContact(!contact)} />
                                    <span className={styles.cardBody}>
                                        <strong>{[result.contact.firstName, result.contact.lastName].filter(Boolean).join(" ") || "Contact details"}</strong>
                                        <span className={styles.meta}>{[result.contact.email, result.contact.phone, result.contact.website].filter(Boolean).join(" · ")}</span>
                                        {basicInfo?.email && <span className={styles.dupNote}>Replaces the details in your profile</span>}
                                    </span>
                                </label>
                            </section>
                        )}
                        {section({ kind: "work", title: "Work experience", items: result.work, render: (w) => (<>
                            <strong>{w.position ? `${w.position}, ${w.company}` : w.company}</strong>
                            <span className={styles.meta}>{[dates(w.startDate, w.endDate), w.bullets.length ? `${w.bullets.length} bullet${w.bullets.length === 1 ? "" : "s"}` : ""].filter(Boolean).join(" · ")}</span>
                        </>) })}
                        {section({ kind: "education", title: "Education", items: result.education, render: (e) => (<>
                            <strong>{e.schoolName}</strong>
                            <span className={styles.meta}>{[[e.degreeType, e.degreeField].filter(Boolean).join(" in "), dates(e.startDate, e.endDate)].filter(Boolean).join(" · ")}</span>
                        </>) })}
                        {section({ kind: "skills", title: "Skills", items: result.skills, render: (s) => <span>{s}</span> })}
                        {section({ kind: "projects", title: "Projects", items: result.projects, render: (p) => (<>
                            <strong>{p.title}</strong>
                            {p.summary && <span className={styles.meta}>{p.summary}</span>}
                        </>) })}
                        {error && <p className={styles.error} role="alert">{error}</p>}
                    </div>
                )}

                <footer className={styles.footer}>
                    {step === "review" ? (
                        <>
                            <button className={styles.secondary} onClick={() => { setStep("source"); setError(""); }} disabled={saving}>Back</button>
                            <button className={styles.primary} onClick={save} disabled={!total || saving}>
                                {saving ? "Adding…" : total ? `Add ${total} item${total === 1 ? "" : "s"} to my profile` : "Add to my profile"}
                            </button>
                        </>
                    ) : (
                        <>
                            <button className={styles.secondary} onClick={onClose}>Cancel</button>
                            <button className={styles.primary} onClick={read} disabled={!text.trim() || step === "reading"}>Read my resume</button>
                        </>
                    )}
                </footer>
            </div>
        </div>,
        window.document.body
    );
};

/** "Import from resume" button for the profile page. */
const ImportResume = ({ basicInfo }: { basicInfo: any }) => {
    const [open, setOpen] = useState(false);
    return (
        <section className={styles.banner}>
            <div>
                <p className={styles.bannerTitle}>Have a resume already?</p>
                <p className={styles.bannerText}>Import it, or your LinkedIn profile, to fill in your work, education, skills and projects.</p>
            </div>
            <button className={styles.primary} onClick={() => setOpen(true)}>Import from resume</button>
            {open && <ImportDialog basicInfo={basicInfo} onClose={() => setOpen(false)} />}
        </section>
    );
};

export default ImportResume;
