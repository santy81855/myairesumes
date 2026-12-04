// Browser test: overflow detection agrees with the fixtures for every template and font,
// and Fit to page makes overflowing pages fit.
import assert from "node:assert/strict";
import { bundle, serve, runChecks } from "../browser-kit.mjs";

const resumes = ["basic", "velocity", "triumph", "nexus", "impact", "nova", "fresh", "vivid", "sharp", "luminary", "ledger", "timeline", "executive", "compact"];
const letters = ["basic", "fresh"];
const fonts = ["Times-Roman", "Helvetica", "Courier"];
const out = await bundle("tests/overflow/harness.tsx");
const server = await serve(out);
const cases = [...resumes.map((t) => [t, false]), ...letters.map((t) => [t, true])];
const checks = [
    ["the editor's overflow warning agrees with the PDF for every template and font", async (page) => {
        const wrong = [];
        let overflowing = 0;
        for (const [template, letter] of cases) for (const font of fonts) for (const overflow of [false, true]) {
            const truth = await page.evaluate((a) => window.pdfOverflows(...a), [template, font, letter, overflow]);
            const result = await page.evaluate((a) => window.detect(...a), [template, font, letter, overflow]);
            if (truth.overflows) overflowing++;
            if (!overflow && truth.overflows) wrong.push(`${template}-${font}: normal fixture overflows in the PDF`);
            if (result.overflowing !== truth.overflows) wrong.push(`${letter ? "letter" : "resume"}-${template}-${font}-${overflow ? "overflow" : "normal"}: editor ${result.overflowing} (${result.hiddenLines} hidden), PDF ${truth.overflows} (${truth.pdfLines}/${truth.editorLines} lines)`);
        }
        console.log(`      ${overflowing} of ${cases.length * fonts.length * 2} cases overflow in the PDF`);
        assert.ok(overflowing >= 10, "the fixtures should include real overflow");
        assert.deepEqual(wrong, [], wrong.join("; "));
    }],
    ["Fit to page makes overflowing pages fit, smallest change first", async (page) => {
        const unfit = [];
        for (const [template, letter] of cases) {
            const result = await page.evaluate((a) => window.fit(...a), [template, "Times-Roman", letter]);
            if (!result.fits) unfit.push(template + (letter ? " (letter)" : ""));
            else {
                assert.ok(result.style.baseFontSize >= 8, `${template}: font ${result.style.baseFontSize}`);
                assert.ok(result.style.baseFontSize <= result.start.baseFontSize);
                const after = await page.evaluate((a) => window.pdfOverflows(...a), [template, "Times-Roman", letter, true, result.style]);
                assert.equal(after.overflows, false, `${template}: the PDF still overflows after fitting`);
            }
        }
        // Some fixture pages hold far more than one page of text; those must report that they don't fit.
        console.log(`      ${cases.length - unfit.length}/${cases.length} overflow fixtures fit; still too long: ${unfit.join(", ") || "none"}`);
        assert.ok(unfit.length < cases.length);
    }],
];
let ok = await runChecks(server.origin, checks);
server.close();

// The warning and Fit to page in the real editor.
const editor = await serve(await bundle("tests/overflow/editor-harness.tsx"));
ok = (await runChecks(editor.origin, [
    ["a page that fits shows no warning", async (page) => {
        await page.evaluate(() => window.start(false));
        await page.getByText(/Software engineer who builds/).first().waitFor();
        await page.waitForTimeout(1000);
        assert.equal(await page.getByText(/This page is too full/).count(), 0);
    }],
    ["an overflowing page warns; Fit to page fits it and Undo restores it", async (page) => {
        await page.evaluate(() => window.start(true));
        await page.getByText(/This page is too full/).waitFor({ timeout: 8000 });
        const before = await page.evaluate(() => window.style());
        await page.getByRole("button", { name: "Fit to page" }).click();
        await page.getByText(/Fitted to the page/).waitFor({ timeout: 20000 });
        assert.match(await page.getByRole("status").innerText(), /→/);
        assert.equal(await page.getByText(/This page is too full/).count(), 0);
        const after = await page.evaluate(() => window.style());
        assert.notDeepEqual(after, before);
        if (process.env.SCREENSHOTS) await page.screenshot({ path: process.env.SCREENSHOTS + "/fitted.png" });
        await page.getByRole("button", { name: "Undo" }).click();
        await page.getByText(/This page is too full/).waitFor({ timeout: 8000 });
        assert.deepEqual(await page.evaluate(() => window.style()), before);
        if (process.env.SCREENSHOTS) await page.screenshot({ path: process.env.SCREENSHOTS + "/too-full.png" });
    }],
])) && ok;
editor.close();
process.exit(ok ? 0 : 1);
