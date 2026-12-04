const assert = require("node:assert/strict");
const { test } = require("node:test");
const { load } = require("./helpers/load.cjs");
const { fitCandidates, fitToPage, FIT_LIMITS } = load("src/features/editor/lib/fitToPage.ts");

const start = { baseFontSize: 12, baseMarginSize: 22, baseSectionGap: 11, textColor: "#000" };

test("candidates shrink gradually, gaps first, and never go below the floors", () => {
    const c = fitCandidates(start);
    assert.deepEqual(c[0], { ...start, baseSectionGap: 10 });
    assert.equal(c[0].textColor, "#000", "other style fields are kept");
    for (let i = 1; i < c.length; i++) {
        const changed = ["baseFontSize", "baseMarginSize", "baseSectionGap"].filter((k) => c[i][k] !== c[i - 1][k]);
        assert.equal(changed.length, 1, "one value changes per step");
    }
    const last = c.at(-1);
    assert.deepEqual([last.baseFontSize, last.baseMarginSize, last.baseSectionGap], [FIT_LIMITS.baseFontSize, FIT_LIMITS.baseMarginSize, FIT_LIMITS.baseSectionGap]);
    const firstFont = c.findIndex((s) => s.baseFontSize < 12);
    assert.ok(firstFont > 2, "font size is not the first thing to shrink");
});

test("values already below a floor are never raised", () => {
    for (const s of fitCandidates({ baseFontSize: 11, baseMarginSize: 6, baseSectionGap: 2 })) {
        assert.ok(s.baseMarginSize <= 6 && s.baseSectionGap <= 2 && s.baseFontSize <= 11);
    }
});

test("fitToPage returns the first style that fits, or reports that nothing fits", async () => {
    const fits = await fitToPage(start, async (s) => s.baseSectionGap > 8);
    // gap 10, gap 9, margins 20, gap 8
    assert.deepEqual([fits.fits, fits.style.baseSectionGap, fits.tried], [true, 8, 4]);
    const already = await fitToPage(start, async () => false);
    assert.deepEqual([already.fits, already.tried], [true, 0]);
    const never = await fitToPage(start, async () => true);
    assert.equal(never.fits, false);
    assert.deepEqual(never.style, start, "keeps the original style when nothing fits");
});
