// Browser test: the editor's Download button builds the PDF only when clicked.
import { build } from "esbuild";
import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { readFile, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import textkitAliases from "../../src/lib/pdf/textkitAliases.js";

const out = await mkdtemp(path.join(tmpdir(), "download-test-"));
await build({
    entryPoints: ["tests/download/harness.tsx"], outfile: out + "/bundle.js", bundle: true,
    jsx: "automatic", define: { "process.env.NODE_ENV": '"production"' },
    alias: { "@": path.resolve("src") }, loader: { ".module.css": "local-css" }, logLevel: "error",
    plugins: [{ name: "browser-pdf", setup(b) {
        b.onResolve({ filter: /^@react-pdf\/textkit$/ }, () => ({ path: textkitAliases["@react-pdf/textkit"] }));
        b.onResolve({ filter: /^@react-pdf\/textkit-original/ }, (a) => ({ path: textkitAliases[a.path] }));
        b.onResolve({ filter: /^@react-pdf\/(image|pdfkit|font|renderer|png-js)$/ }, (a) => ({
            path: createRequire(a.importer).resolve(a.path).replace(/\.cjs$/, ".browser.js"),
        }));
        b.onResolve({ filter: /^react-toastify$/ }, () => ({ path: "toast", namespace: "stub" }));
        b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export const toast = { error: (m) => (window.toastErrors = [...(window.toastErrors||[]), m]) };" }));
    } }],
});
const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost").pathname;
    if (url === "/") return res.writeHead(200, { "Content-Type": "text/html" }).end('<link rel="stylesheet" href="/bundle.css"><div id="root"></div><script src="/bundle.js"></script>');
    try { res.end(await readFile(["/bundle.js", "/bundle.css"].includes(url) ? out + url : "public" + url)); }
    catch { res.writeHead(404).end(); }
}).listen(0);
const browser = await chromium.launch();
let failed = false;
const check = async (name, fn) => {
    try { await fn(); console.log(`PASS  ${name}`); } catch (e) { failed = true; console.log(`FAIL  ${name}\n      ${e.message.split("\n")[0]}`); }
};
try {
    const page = await browser.newPage({ acceptDownloads: true });
    await page.goto(`http://localhost:${server.address().port}/`);
    const button = page.getByRole("button", { name: /download/i });
    await check("renders a Download button", () => button.waitFor({ timeout: 5000 }));
    await check("editing the document does not generate PDFs", async () => {
        for (let i = 1; i <= 20; i++) await page.evaluate((v) => window.edit(v), `Version ${i}`);
        await page.waitForTimeout(1500);
        assert.equal(await page.evaluate(() => window.blobUrls), 0);
    });
    await check("clicking generates and downloads the current version as a PDF", async () => {
        const [download] = await Promise.all([page.waitForEvent("download", { timeout: 15000 }), button.click()]);
        assert.equal(download.suggestedFilename(), "My Resume.pdf");
        const bytes = await readFile(await download.path());
        assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
        const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
        const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes) }).promise;
        const text = (await (await doc.getPage(1)).getTextContent()).items.map((i) => i.str).join("");
        assert.equal(text, "Version 20");
    });
    await check("the button shows a busy state while generating and is disabled", async () => {
        await page.evaluate(() => window.edit("Version busy"));
        const downloadDone = page.waitForEvent("download", { timeout: 15000 });
        await button.click();
        await page.getByRole("button", { name: /preparing/i }).waitFor({ timeout: 2000 });
        assert.equal(await page.getByRole("button", { name: /preparing/i }).isDisabled(), true);
        await downloadDone;
        await button.waitFor({ timeout: 5000 });
    });
} finally {
    await browser.close();
    server.close();
}
process.exit(failed ? 1 : 0);
