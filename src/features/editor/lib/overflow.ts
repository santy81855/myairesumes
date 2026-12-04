export type PageOverflow = {
    /** True when the page only fits by squeezing its content, or text is lost. */
    overflowing: boolean;
    /** Lines that would sit below the page at their natural spacing. */
    linesOver: number;
    /** Lines the PDF will drop or cut off (squeezed out of their box, or past the page edge). */
    hiddenLines: number;
};

const NO_SHRINK_STYLE = "[data-scaled-page] * { flex-shrink: 0 !important; }";

const textLineBottoms = (root: Element, scale: number) => {
    const result: { box: DOMRect; bottoms: number[] }[] = [];
    const texts = Array.from(root.querySelectorAll("text")).filter((el) => !el.parentElement?.closest("text"));
    for (const el of texts) {
        const box = el.getBoundingClientRect();
        if (box.width === 0 && box.height === 0) continue;
        const range = document.createRange();
        range.selectNodeContents(el);
        const lines = new Map<number, number>();
        for (const rect of Array.from(range.getClientRects())) {
            if (rect.width < 0.5 || rect.height === 0) continue;
            const key = Math.round(rect.top / (2 * scale));
            lines.set(key, Math.max(lines.get(key) ?? 0, rect.bottom));
        }
        result.push({ box, bottoms: Array.from(lines.values()) });
    }
    return result;
};

/**
 * Whether an editor page holds more than fits. react-pdf (and the editor, which mirrors
 * it) squeezes sections to fit the page; past a point it drops lines. This measures the
 * page twice in the same frame: as shown, and with shrinking disabled (natural size).
 * `pageElement` is ScaledPage's [data-scaled-page] element.
 */
export function detectPageOverflow(pageElement: HTMLElement | null): PageOverflow {
    const page = (pageElement?.querySelector("page") ?? pageElement?.firstElementChild) as HTMLElement | null;
    if (!pageElement || !page) return { overflowing: false, linesOver: 0, hiddenLines: 0 };
    const pageRect = page.getBoundingClientRect();
    if (pageRect.height === 0) return { overflowing: false, linesOver: 0, hiddenLines: 0 }; // not laid out yet
    const scale = pageRect.height / (page.offsetHeight || 1) || 1;
    const tolerance = 1.5 * scale;

    let hiddenLines = 0;
    for (const { box, bottoms } of textLineBottoms(pageElement, scale)) {
        for (const bottom of bottoms) if (bottom > box.bottom + tolerance || bottom > pageRect.bottom + tolerance) hiddenLines++;
    }

    // Natural size. Adding and removing the style within this call never paints.
    const style = document.createElement("style");
    style.textContent = NO_SHRINK_STYLE;
    document.head.appendChild(style);
    let linesOver = 0;
    try {
        const naturalPage = page.getBoundingClientRect();
        for (const { bottoms } of textLineBottoms(pageElement, scale)) {
            for (const bottom of bottoms) if (bottom > naturalPage.bottom + scale) linesOver++;
        }
    } finally {
        style.remove();
    }
    return { overflowing: hiddenLines > 0 || linesOver > 0, linesOver: Math.max(linesOver, hiddenLines), hiddenLines };
}
