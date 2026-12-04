"use client";
import { createContext, useContext, useState, useEffect, useRef } from "react";
import type { SaveStatus } from "@/features/editor/lib/autosave";

export type SaveControls = {
    status: SaveStatus;
    saveNow: () => Promise<SaveStatus | void>;
    keepMine: () => Promise<void>;
    loadLatest: () => void;
};

type Document = {
    id: string;
    currentPage: number;
    information: any;
};

type AppContextType = {
    // add a type for resume and make it an array of objects
    documentArray: Document[];
    setDocumentArray: React.Dispatch<Document[]>;
    isReordering: boolean;
    setIsReordering: React.Dispatch<boolean>;
    isEditing: boolean;
    setIsEditing: React.Dispatch<boolean>;
    isDocumentLoading: boolean;
    setIsDocumentLoading: React.Dispatch<boolean>;
    showComponentModal: Record<string, any>;
    setShowComponentModal: React.Dispatch<Record<string, any>>;
    saveControls: SaveControls | null;
    setSaveControls: React.Dispatch<React.SetStateAction<SaveControls | null>>;
};

const AppContext = createContext({} as AppContextType);

export const ResumeContext = ({ children }: { children: React.ReactNode }) => {
    const [documentArray, setDocumentArray] = useState<Document[]>([]);
    const hasMounted = useRef(false);
    const [isReordering, setIsReordering] = useState<boolean>(false);
    const [isDocumentLoading, setIsDocumentLoading] = useState<boolean>(false);
    const [isEditing, setIsEditing] = useState<boolean>(false);
    const [saveControls, setSaveControls] = useState<SaveControls | null>(null);
    const [showComponentModal, setShowComponentModal] = useState<
        Record<string, any>
    >({});

    useEffect(() => {
        setDocumentArray(getLocalStorage("documentArray", []));
    }, []);

    useEffect(() => {
        if (!hasMounted.current) {
            hasMounted.current = true;
            return;
        }
        setLocalStorage("documentArray", documentArray);
    }, [documentArray]);

    function setLocalStorage(key: string, value: any) {
        try {
            localStorage.setItem(key, JSON.stringify(value));
        } catch (e) {
            // catch possible errors:
            // https://developer.mozilla.org/en-US/docs/Web/API/Web_Storage_API/Using_the_Web_Storage_API
        }
    }

    function getLocalStorage(key: string, initialValue: []) {
        try {
            const value = window.localStorage.getItem(key);
            return value ? JSON.parse(value) : initialValue;
        } catch (e) {
            // if error, return initial value
            return initialValue;
        }
    }

    return (
        <AppContext.Provider
            value={{
                isReordering,
                setIsReordering,
                isEditing,
                setIsEditing,
                documentArray,
                setDocumentArray,
                isDocumentLoading,
                setIsDocumentLoading,
                showComponentModal,
                setShowComponentModal,
                saveControls,
                setSaveControls,
            }}
        >
            {children}
        </AppContext.Provider>
    );
};

export function useAppContext() {
    return useContext(AppContext);
}
