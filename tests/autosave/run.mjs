// Browser test: autosave, save status, conflicts and draft recovery in the real editor.
import { build } from "esbuild";
import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { readFile, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import textkitAliases from "../../src/lib/pdf/textkitAliases.js";

const out = await mkdtemp(path.join(tmpdir(), "autosave-test-"));
await build({
    entryPoints: ["tests/autosave/harness.tsx"], outfile: out + "/bundle.js", bundle: true,
    jsx: "automatic", define: { "process.env.NODE_ENV": '"production"' }, logLevel: "error",
    alias: { "@": path.resolve("src") },
    plugins: [{ name: "editor", setup(b) {
        b.onResolve({ filter: /^@react-pdf\/textkit$/ }, () => ({ path: textkitAliases["@react-pdf/textkit"] }));
        b.onResolve({ filter: /^@react-pdf\/textkit-original/ }, (a) => ({ path: textkitAliases[a.path] }));
        b.onResolve({ filter: /^@react-pdf\/(image|pdfkit|font|renderer|png-js)$/ }, (a) => ({
            path: createRequire(a.importer).resolve(a.path).replace(/\.cjs$/, ".browser.js"),
        }));
        const stubs = {
            "next/navigation": "export const useRouter = () => ({ refresh() { window.refreshes = (window.refreshes || []).concat(window.saves.length); } }); export const useSearchParams = () => new URLSearchParams(); export const useParams = () => ({ slug: ['resume','doc1'] })",
            "@/components/modals/edit/edit-modal-wrapper/EditModalWrapper": "export default () => null",
            // Fake server: window.saveMode decides the response.
            "@/features/editor/actions/document": `
                const respond = async (formData) => {
                    const doc = JSON.parse(formData.get("document"));
                    const base = formData.get("baseUpdatedAt");
                    window.saves.push({ summary: doc.information.summary, base });
                    await new Promise((r) => setTimeout(r, 150));
                    const mode = window.saveModes.length ? window.saveModes.shift() : "ok";
                    if (mode === "fail") return { error: "Network error" };
                    if (mode === "conflict") return { conflict: true, updatedAt: "2026-12-02T09:00:00.000Z" };
                    return { success: true, updatedAt: new Date().toISOString() };
                };
                export const updateResume = respond; export const updateCoverLetter = respond;`,
        };
        b.onResolve({ filter: /.*/ }, (a) => (Object.hasOwn(stubs, a.path) ? { path: a.path, namespace: "stub" } : undefined));
        b.onLoad({ filter: /.*/, namespace: "stub" }, (a) => ({ contents: stubs[a.path], resolveDir: process.cwd() }));
        b.onLoad({ filter: /features\/editor\/index\.ts$/ }, async (a) => {
            const contents = (await readFile(a.path, "utf8")).split("export { createAICompletionRequest")[0]
                .replace(/^export \{ default as (?!DraggableContainer|PageButtons).*from "\.\/components\/.*$/gm, "");
            return { contents, loader: "ts" };
        });
    } }],
});
const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost").pathname;
    if (url === "/") return res.writeHead(200, { "Content-Type": "text/html" }).end('<link rel="stylesheet" href="/bundle.css"><div id="root"></div><script>window.saves=[];window.saveModes=[];</script><script src="/bundle.js"></script>');
    try {
        const file = ["/bundle.js", "/bundle.css"].includes(url) ? out + url : "public" + url;
        res.setHeader("Content-Type", ({ ".css": "text/css", ".js": "application/javascript", ".ttf": "font/ttf" })[path.extname(file)] || "application/octet-stream");
        res.end(await readFile(file));
    } catch { res.writeHead(404).end(); }
}).listen(0);
const origin = `http://localhost:${server.address().port}/`;
const browser = await chromium.launch();
let failed = false;
const check = async (name, fn) => {
    const page = await browser.newPage();
    page.on("pageerror", (e) => console.log("      page error:", e.message));
    try { await page.goto(origin); await fn(page); console.log(`PASS  ${name}`); }
    catch (e) { failed = true; console.log(`FAIL  ${name}\n      ${e.message.split("\n")[0]}`); }
    finally { await page.close(); }
};
const status = (page, text) => page.getByText(text).waitFor({ timeout: 6000 }).catch(async (e) => {
    throw new Error(`waiting for ${text}; status line: "${await page.locator("[aria-live]").innerText().catch(() => "?")}"; saves: ${JSON.stringify(await page.evaluate(() => window.saves))}`);
});
const saves = (page) => page.evaluate(() => window.saves);

try {
    await check("opening a document saves nothing and shows it as saved", async (page) => {
        await page.evaluate(() => window.start());
        await status(page, /All changes saved/);
        await page.getByText(/Software engineer who builds/).first().waitFor({ timeout: 5000 });
        await page.waitForTimeout(2500);
        assert.deepEqual(await saves(page), []);
    });
    await check("edits autosave once, after a pause, against the opened version", async (page) => {
        await page.evaluate(() => window.start());
        await status(page, /All changes saved/);
        await page.evaluate(() => window.edit("First"));
        await status(page, /Unsaved changes/);
        await page.evaluate(() => window.edit("First draft"));
        await page.waitForTimeout(1000);
        assert.deepEqual(await saves(page), [], "no save while still editing");
        await page.waitForFunction(() => window.saves.length === 1, null, { timeout: 5000 });
        await status(page, /All changes saved/);
        await page.waitForTimeout(2000);
        assert.deepEqual(await saves(page), [{ summary: "First draft", base: "2026-12-01T10:00:00.000Z" }]);
    });
    await check("leaving with unsaved changes asks for confirmation", async (page) => {
        await page.evaluate(() => window.start());
        await status(page, /All changes saved/);
        await page.evaluate(() => window.edit("Pending"));
        await status(page, /Unsaved changes/);
        const prevented = await page.evaluate(() => {
            const event = new Event("beforeunload", { cancelable: true });
            window.dispatchEvent(event);
            return event.defaultPrevented;
        });
        assert.equal(prevented, true);
    });
    await check("Save now resolves with the outcome", async (page) => {
        await page.evaluate(() => window.start());
        await status(page, /All changes saved/);
        await page.evaluate(() => window.edit("Saved by the button"));
        assert.equal((await page.evaluate(() => window.ctx.saveControls.saveNow())).state, "saved");
        await page.evaluate(() => { window.saveModes = ["fail"]; window.edit("This one fails"); });
        assert.equal((await page.evaluate(() => window.ctx.saveControls.saveNow())).state, "error");
    });
    await check("leaving the editor saves the last edit, then refreshes the next page", async (page) => {
        await page.evaluate(() => window.start());
        await status(page, /All changes saved/);
        await page.evaluate(() => window.edit("Edited just before leaving"));
        await status(page, /Unsaved changes/);
        await page.evaluate(() => window.leave());
        await page.waitForFunction(() => (window.refreshes || []).length === 1, null, { timeout: 5000 });
        assert.deepEqual((await saves(page)).map((s) => s.summary), ["Edited just before leaving"]);
        assert.deepEqual(await page.evaluate(() => window.refreshes), [1], "refresh after the save finished");
        assert.equal(await page.evaluate(() => localStorage.getItem("pendingSaves")), null, "mark cleared once saved");
    });
    await check("leaving mid-save leaves a mark, and the dashboard refreshes when it sees it", async (page) => {
        await page.evaluate(() => window.start());
        await status(page, /All changes saved/);
        await page.evaluate(() => window.edit("Saved after the page was gone"));
        await page.evaluate(() => window.leave());
        // A full reload would lose the page before the save answers: the mark is already there.
        assert.deepEqual(Object.keys(JSON.parse(await page.evaluate(() => localStorage.getItem("pendingSaves")))), ["doc1"]);
        await page.evaluate(() => { localStorage.setItem("pendingSaves", JSON.stringify({ doc1: Date.now() })); window.refreshes = []; window.showDashboard(); });
        await page.waitForFunction(() => window.refreshes.length === 2, null, { timeout: 3000 });
        assert.equal(await page.evaluate(() => localStorage.getItem("pendingSaves")), null);
    });
    await check("the dashboard does not refresh without a recent mark", async (page) => {
        await page.evaluate(() => { localStorage.setItem("pendingSaves", JSON.stringify({ doc1: Date.now() - 120000 })); window.refreshes = []; window.showDashboard(); });
        await page.waitForTimeout(800);
        assert.deepEqual(await page.evaluate(() => window.refreshes), []);
    });
    await check("leaving with nothing unsaved does not refresh", async (page) => {
        await page.evaluate(() => window.start());
        await status(page, /All changes saved/);
        await page.evaluate(() => window.leave());
        await page.waitForTimeout(800);
        assert.equal(await page.evaluate(() => window.refreshes), undefined);
    });
    await check("a failed save shows Retry now, which saves", async (page) => {
        await page.evaluate(() => { window.saveModes = ["fail"]; window.start(); });
        await status(page, /All changes saved/);
        await page.evaluate(() => window.edit("Will fail first"));
        await status(page, /Retry now/);
        await page.getByRole("button", { name: "Retry now" }).click();
        await status(page, /All changes saved/);
        assert.equal((await saves(page)).length, 2);
    });
    await check("a conflict offers Load latest / Keep my version; keeping saves over theirs", async (page) => {
        await page.evaluate(() => { window.saveModes = ["conflict"]; window.start(); });
        await status(page, /All changes saved/);
        await page.evaluate(() => window.edit("Mine"));
        await status(page, /changed in another tab or device/);
        if (process.env.SCREENSHOTS) await page.locator("[aria-live]").screenshot({ path: process.env.SCREENSHOTS + "/conflict.png" });
        await page.getByRole("button", { name: "Keep my version" }).click();
        await status(page, /All changes saved/);
        const all = await saves(page);
        assert.deepEqual(all.at(-1), { summary: "Mine", base: "2026-12-02T09:00:00.000Z" });
    });
    await check("a stale local copy shows the saved version with a restore banner", async (page) => {
        await page.evaluate(() => {
            const doc = window.serverDoc();
            doc.information.summary = "Old unsaved edit";
            localStorage.setItem("documentArray", JSON.stringify([{ id: "doc1", currentPage: 1, information: doc.information }]));
            window.start();
        });
        await status(page, /Unsaved changes found/);
        if (process.env.SCREENSHOTS) await page.screenshot({ path: process.env.SCREENSHOTS + "/draft-banner.png" });
        assert.notEqual(await page.evaluate(() => window.currentSummary()), "Old unsaved edit");
        await page.getByRole("button", { name: "Restore my changes" }).click();
        await page.waitForFunction(() => window.saves.length === 1, null, { timeout: 5000 });
        await status(page, /All changes saved/);
        assert.equal(await page.evaluate(() => window.currentSummary()), "Old unsaved edit");
        assert.equal((await saves(page)).at(-1).summary, "Old unsaved edit");
        assert.equal(await page.getByText(/Unsaved changes found/).count(), 0);
    });
    await check("unsaved edits on top of the current version are kept on reload", async (page) => {
        await page.evaluate(() => window.start());
        await status(page, /All changes saved/);
        await page.evaluate(() => { window.saveModes = ["fail", "fail", "fail"]; window.edit("Kept locally"); });
        await status(page, /Retry now/);
        await page.reload();
        await page.evaluate(() => window.start());
        await page.waitForFunction(() => window.currentSummary() === "Kept locally", null, { timeout: 5000 });
        assert.equal(await page.getByText(/Unsaved changes found/).count(), 0);
    });
} finally {
    await browser.close();
    server.close();
}
process.exit(failed ? 1 : 0);
