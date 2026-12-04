"use client";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { registerPdfFonts } from "../../lib/fonts";
import styles from "./ScaledPage.module.css";

export default function ScaledPage({ children, onLayout }: { children: ReactNode; onLayout?: () => void }) {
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
    // Tell the parent once the page is laid out at its final scale (e.g. to measure it).
    const onLayoutRef = useRef(onLayout);
    onLayoutRef.current = onLayout;
    useEffect(() => {
        if (scale > 0) requestAnimationFrame(() => onLayoutRef.current?.());
    }, [scale]);
    return (
        <div ref={container} className={styles.container}>
            <div className={styles.page} data-scaled-page="" style={{ transform: `scale(${scale})`, ["--page-scale" as any]: scale || 1 }}>
                {children}
            </div>
        </div>
    );
}
