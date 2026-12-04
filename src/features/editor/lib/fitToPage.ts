export type PageStyle = { baseFontSize: number; baseMarginSize: number; baseSectionGap: number; [key: string]: any };

/** Floors: below these a resume stops looking intentional. */
export const FIT_LIMITS = { baseSectionGap: 3, baseMarginSize: 12, baseFontSize: 8 };

/**
 * Candidate styles from the smallest visible change to the largest: tighten section gaps
 * first, then margins, then font size, interleaved so no single value collapses first.
 */
export function fitCandidates(start: PageStyle): PageStyle[] {
    const candidates: PageStyle[] = [];
    let style = { ...start };
    const steps: [keyof typeof FIT_LIMITS, number][] = [
        ["baseSectionGap", 1], ["baseSectionGap", 1], ["baseMarginSize", 2], ["baseSectionGap", 1],
        ["baseFontSize", 1], ["baseMarginSize", 2], ["baseSectionGap", 1], ["baseFontSize", 1],
        ["baseMarginSize", 2], ["baseSectionGap", 1], ["baseFontSize", 1], ["baseMarginSize", 2],
        ["baseFontSize", 1], ["baseSectionGap", 1], ["baseMarginSize", 2], ["baseFontSize", 1],
    ];
    for (let round = 0; round < 3; round++) {
        for (const [key, amount] of steps) {
            const current = Number(style[key]);
            // Never raise a value that already starts below its floor.
            const next = Math.min(current, Math.max(FIT_LIMITS[key], current - amount));
            if (next === current) continue;
            style = { ...style, [key]: next };
            candidates.push(style);
        }
    }
    return candidates;
}

/** Try candidates in order until `overflows(style)` is false. */
export async function fitToPage(
    start: PageStyle,
    overflows: (style: PageStyle) => Promise<boolean>
): Promise<{ fits: boolean; style: PageStyle; tried: number }> {
    if (!(await overflows(start))) return { fits: true, style: start, tried: 0 };
    const candidates = fitCandidates(start);
    for (let i = 0; i < candidates.length; i++) {
        if (!(await overflows(candidates[i]))) return { fits: true, style: candidates[i], tried: i + 1 };
    }
    return { fits: false, style: start, tried: candidates.length };
}
