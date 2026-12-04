"use client";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { registerPdfFonts } from "../../lib/fonts";
import styles from "./ScaledPage.module.css";

export default function ScaledPage({ children }: { children: ReactNode }) {
    const container = useRef<HTMLDivElement>(null);
    const [scale, setScale] = useState(0);
    useLayoutEffect(() => {
        registerPdfFonts();
        const element = container.current!;
        let mounted = true;
        const observer = new ResizeObserver(([entry]) => {
            setScale(entry.contentRect.width / 610);
        });
        document.fonts.ready.then(() => {
            if (mounted) observer.observe(element);
        });
        return () => {
            mounted = false;
            observer.disconnect();
        };
    }, []);
    return (
        <div ref={container} className={styles.container}>
            <div className={styles.page} style={{ transform: `scale(${scale})` }}>
                {children}
            </div>
        </div>
    );
}
