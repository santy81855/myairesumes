"use client";
import ScaledPage from "@/features/editor/components/scaled-page/ScaledPage";
import styles from "./DocumentContainer.module.css";
import { useCallback, useEffect, useState } from "react";
import { decideInitialDocument } from "@/features/editor/lib/autosave";
import { readSync, writeSync } from "@/features/editor/lib/documentSync";
import { useAutosave } from "@/features/editor/hooks/useAutosave";
import {
    updateResume as updateResumeAction,
    updateCoverLetter as updateCoverLetterAction,
} from "@/features/editor/actions/document";
import DraftBanner from "@/features/editor/components/draft-banner/DraftBanner";
import { useAppContext } from "@/app/providers";
import LoadingScreen from "@/components/loading-screen/LoadingScreen";
import { DndProvider } from "react-dnd";
import { HTML5Backend } from "react-dnd-html5-backend";
import {
    PageButtons,
    getAllResumeTemplates,
    getAllCoverLetterTemplates,
    updateDocument,
    updateCoverLetter,
} from "@/features/editor";
import { useSearchParams } from "next/navigation";
import EditModalWrapper from "@/components/modals/edit/edit-modal-wrapper/EditModalWrapper";

type DocumentContainerProps = {
    document: any;
    type: string;
};

const DocumentContainer = ({ document, type }: DocumentContainerProps) => {
    const searchParams = useSearchParams();
    const showEditModal = searchParams.get("edit") || null;
    //  const search = searchParams.get('search')
    const id = document.id;
    const { documentArray, setDocumentArray, isDocumentLoading, setSaveControls } =
        useAppContext();
    const serverUpdatedAt = new Date(document.updatedAt ?? 0).toISOString();
    const [opened, setOpened] = useState<{ savedHash?: string; draft?: any } | null>(null);
    const [currentDocument, setCurrentDocument] = useState<any>(null);
    const [currentTemplate, setCurrentTemplate] = useState<any>(null);

    useEffect(() => {
        const doc = documentArray.find((document) => document.id === id);
        if (!doc) return;

        // Update the current document only if it's not already set
        if (
            currentDocument &&
            doc.information.template !== currentDocument?.information.template
        ) {
            const template =
                type === "resume"
                    ? getAllResumeTemplates(doc, true)
                    : getAllCoverLetterTemplates(doc, true);
            const updatedDoc =
                type === "resume"
                    ? updateDocument(doc, doc.information.template, true)
                    : updateCoverLetter(doc, doc.information.template, true);
            setCurrentTemplate(
                template[doc.information.template as keyof typeof template]
                    ?.editorComponent
            );
            setCurrentDocument(updatedDoc);
        } else {
            const template =
                type === "resume"
                    ? getAllResumeTemplates(doc, false)
                    : getAllCoverLetterTemplates(doc, false);
            const updatedDoc =
                type === "resume"
                    ? updateDocument(doc, doc.information.template, false)
                    : updateCoverLetter(doc, doc.information.template, false);
            setCurrentTemplate(
                template[doc.information.template as keyof typeof template]
                    ?.editorComponent
            );
            setCurrentDocument(updatedDoc);
        }
    }, [documentArray]);

    // Decide which version to open. Reads localStorage directly: this effect runs before
    // the provider has loaded the stored array into context.
    useEffect(() => {
        let stored: any[] = [];
        try {
            stored = JSON.parse(window.localStorage.getItem("documentArray") || "[]");
        } catch {}
        const local = stored.find((d: any) => d.id === id);
        const sync = readSync(id);
        const decision = decideInitialDocument({
            server: { information: document.information, updatedAt: serverUpdatedAt },
            local,
            sync,
        });
        const serverEntry = { id, currentPage: 1, information: document.information };
        let draft = decision === "conflict" ? local.information : undefined;
        if (decision === "local") {
            setOpened({ savedHash: sync!.savedHash });
        } else {
            // Show the saved version. A conflicting local copy is kept as a draft the
            // user can restore; it survives reloads until they choose.
            if (!draft && sync?.draft && sync.serverUpdatedAt === serverUpdatedAt) draft = sync.draft;
            writeSync(id, draft ? { savedHash: "", serverUpdatedAt, draft } : undefined);
            setOpened({ draft });
        }
        const entry = decision === "local" ? local : serverEntry;
        const next = [...stored.filter((d: any) => d.id !== id), entry];
        try {
            window.localStorage.setItem("documentArray", JSON.stringify(next));
        } catch {}
        // The documentArray effect above then shows this entry.
        setDocumentArray(next);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const save = useCallback(
        async (doc: { id: string; information: unknown }, baseUpdatedAt?: string) => {
            const formData = new FormData();
            formData.append("document", JSON.stringify(doc));
            if (baseUpdatedAt) formData.append("baseUpdatedAt", baseUpdatedAt);
            return type === "resume" ? updateResumeAction(formData) : updateCoverLetterAction(formData);
        },
        [type]
    );

    const autosave = useAutosave({
        id,
        information: currentDocument?.information,
        ready: opened !== null && !!currentDocument,
        savedHash: opened?.savedHash,
        baseUpdatedAt: serverUpdatedAt,
        save,
    });

    const replaceInformation = (information: any) => {
        const entry = { id, currentPage: 1, information };
        setDocumentArray(documentArray.map((d: any) => (d.id === id ? entry : d)));
    };

    const loadLatest = () => {
        // Drop this device's copy and reload the saved version from the server.
        writeSync(id, undefined);
        try {
            const stored = JSON.parse(window.localStorage.getItem("documentArray") || "[]");
            window.localStorage.setItem("documentArray", JSON.stringify(stored.filter((d: any) => d.id !== id)));
        } catch {}
        window.location.reload();
    };

    useEffect(() => {
        setSaveControls({
            status: autosave.status,
            saveNow: autosave.saveNow,
            keepMine: autosave.keepMine,
            loadLatest,
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [autosave.status]);
    useEffect(() => () => setSaveControls(null), [setSaveControls]);

    const resolveDraft = (restore: boolean) => {
        const draft = opened?.draft;
        writeSync(id, undefined);
        setOpened((prev) => ({ ...prev, draft: undefined }));
        // Restoring makes the draft the current content; autosave then saves it.
        if (restore && draft) replaceInformation(draft);
    };

    return (
        <>
            {opened?.draft && (
                <DraftBanner onRestore={() => resolveDraft(true)} onDiscard={() => resolveDraft(false)} />
            )}
            <section className={styles.documentContainer}>
                <section className={styles.document}>
                    {(isDocumentLoading || !currentDocument) && (
                        <LoadingScreen />
                    )}
                    {currentDocument && (
                        <DndProvider backend={HTML5Backend}>
                            <ScaledPage>{currentTemplate}</ScaledPage>
                        </DndProvider>
                    )}
                </section>
            </section>
            {showEditModal && currentDocument && (
                <EditModalWrapper
                    document={currentDocument}
                    sectionId={showEditModal}
                />
            )}
        </>
    );
};

export default DocumentContainer;
