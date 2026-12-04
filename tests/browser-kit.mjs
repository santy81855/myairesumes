// Shared setup for browser tests: bundle an editor harness with the app's react-pdf
// aliases and the usual stubs, serve it, and run named checks in Chromium.
import { build } from "esbuild";
import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { readFile, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import textkitAliases from "../src/lib/pdf/textkitAliases.js";

export const defaultStubs = {
    "next/navigation": "export const useRouter = () => ({ push() {}, refresh() {} }); export const useSearchParams = () => new URLSearchParams(); export const useParams = () => ({ slug: ['resume','doc1'] })",
    "@/components/modals/edit/edit-modal-wrapper/EditModalWrapper": "export default () => null",
    "@/features/editor/actions/document": "export const updateResume = async () => ({ success: true, updatedAt: new Date().toISOString() }); export const updateCoverLetter = updateResume;",
};

export async function bundle(entry, stubs = {}) {
    const all = { ...defaultStubs, ...stubs };
    const out = await mkdtemp(path.join(tmpdir(), "browser-test-"));
    await build({
        entryPoints: [entry], outfile: out + "/bundle.js", bundle: true, jsx: "automatic", logLevel: "error",
        define: { "process.env.NODE_ENV": '"production"' }, alias: { "@": path.resolve("src") },
        plugins: [{ name: "editor", setup(b) {
            b.onResolve({ filter: /^@react-pdf\/textkit$/ }, () => ({ path: textkitAliases["@react-pdf/textkit"] }));
            b.onResolve({ filter: /^@react-pdf\/textkit-original/ }, (a) => ({ path: textkitAliases[a.path] }));
            b.onResolve({ filter: /^@react-pdf\/(image|pdfkit|font|renderer|png-js)$/ }, (a) => ({
                path: createRequire(a.importer).resolve(a.path).replace(/\.cjs$/, ".browser.js"),
            }));
            b.onResolve({ filter: /.*/ }, (a) => (Object.hasOwn(all, a.path) ? { path: a.path, namespace: "stub" } : undefined));
            b.onLoad({ filter: /.*/, namespace: "stub" }, (a) => ({ contents: all[a.path], resolveDir: process.cwd() }));
            // The editor barrel also exports server actions and unrelated UI; keep the client parts.
            b.onLoad({ filter: /features\/editor\/index\.ts$/ }, async (a) => {
                const contents = (await readFile(a.path, "utf8")).split("export { createAICompletionRequest")[0]
                    .replace(/^export \{ default as (?!DraggableContainer|PageButtons).*from "\.\/components\/.*$/gm, "");
                return { contents, loader: "ts" };
            });
        } }],
    });
    return out;
}

export async function serve(out, head = "") {
    const server = createServer(async (req, res) => {
        const url = new URL(req.url, "http://localhost").pathname;
        if (url === "/") return res.writeHead(200, { "Content-Type": "text/html" }).end(`<link rel="stylesheet" href="/bundle.css"><div id="root"></div>${head}<script src="/bundle.js"></script>`);
        try {
            const file = ["/bundle.js", "/bundle.css"].includes(url) ? out + url :
                url === "/worker.mjs" ? "node_modules/pdfjs-dist/build/pdf.worker.min.mjs" :
                url.startsWith("/standard_fonts/") ? "node_modules/pdfjs-dist" + url : "public" + url;
            res.setHeader("Content-Type", ({ ".css": "text/css", ".js": "application/javascript", ".mjs": "application/javascript", ".ttf": "font/ttf" })[path.extname(file)] || "application/octet-stream");
            res.end(await readFile(file));
        } catch { res.writeHead(404).end(); }
    }).listen(0);
    return { origin: `http://localhost:${server.address().port}/`, close: () => server.close() };
}

/** Run checks, each in a fresh page; returns true if all passed. */
export async function runChecks(origin, checks, { viewport } = {}) {
    const browser = await chromium.launch();
    let ok = true;
    try {
        for (const [name, fn] of checks) {
            const page = await browser.newPage({ viewport: viewport ?? { width: 1280, height: 900 }, acceptDownloads: true });
            page.on("pageerror", (e) => console.log("      page error:", e.message));
            try { await page.goto(origin); await fn(page); console.log(`PASS  ${name}`); }
            catch (e) { ok = false; console.log(`FAIL  ${name}\n      ${String(e.message).split("\n")[0]}`); }
            finally { await page.close(); }
        }
    } finally { await browser.close(); }
    return ok;
}
