// Geometry shared by template components and their section variants.
export const PAGE_WIDTH = 610;

/** Ledger: width of the left label column that holds section titles. */
export const ledgerLabelWidth = (document: any) => {
    const margin = Number(document.information.style.baseMarginSize) || 0;
    return Math.round((PAGE_WIDTH - 2 * margin) * 0.22);
};

/** Timeline: width of the date column and the rail that carries the line and dots. */
export const timelineColumns = (fontSize: number) => ({ date: Math.round(fontSize * 6.2), rail: Math.round(fontSize * 1.6) });
