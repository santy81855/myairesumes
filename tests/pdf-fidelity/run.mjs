import { build } from "esbuild";
import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { readFile, writeFile, mkdir, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

import textkitAliases from "../../src/lib/pdf/textkitAliases.js";

const dir = "tests/pdf-fidelity";
const RESUME_TEMPLATES = ["basic","fresh","impact","luminary","nexus","nova","sharp","triumph","velocity","vivid","ledger","timeline","executive","compact"];
// Known differences: pages still too full after react-pdf squeezes the sections.
// react-pdf re-lays some squeezed Text boxes into their shrunk height and drops
// lines that no longer fit (textkit typesetter, sliceAtHeight); the editor draws
// those lines cut off at the page edge instead. Content is lost in both, so the
// product fix is an overflow warning in the editor. Remove a case once it passes.
const KNOWN = new Set([
    "resume-fresh-Times-Roman-overflow", "resume-fresh-Helvetica-overflow", "resume-fresh-Courier-overflow",
    "resume-nexus-Times-Roman-overflow", "resume-nexus-Helvetica-overflow", "resume-nexus-Courier-overflow",
    "resume-sharp-Helvetica-overflow", "resume-triumph-Helvetica-overflow",
    "letter-basic-Helvetica-overflow", "letter-basic-Courier-overflow",
    "letter-fresh-Helvetica-overflow", "letter-fresh-Courier-overflow",
]);
const out = process.env.FIDELITY_DOC ? await mkdtemp(path.join(tmpdir(), "resume-fidelity-")) : dir + "/output";
await mkdir(out, {recursive: true});
await build({
    entryPoints: [dir + "/harness.tsx"], outfile: out + "/bundle.js", bundle: true,
    jsx: "automatic", define: {"process.env.NODE_ENV": '"production"'},
    plugins: [{name: "isolate-editor", setup(build) {
        build.onResolve({filter: /^@react-pdf\/textkit$/}, () => ({path: textkitAliases["@react-pdf/textkit"]}));
        build.onResolve({filter: /^@react-pdf\/textkit-original/}, args => ({path: textkitAliases[args.path]}));
        build.onResolve({filter: /^@react-pdf\/(image|pdfkit|font|renderer|png-js)$/}, args => ({
            path: createRequire(args.importer).resolve(args.path).replace(/\.cjs$/, ".browser.js")
        }));
        const stubs = {
            "@/app/providers": "export const useAppContext = () => window.fixtureContext",
            "next/navigation": "export const useRouter = () => ({}); export const useSearchParams = () => new URLSearchParams()",
            "@/components/modals/edit/edit-modal-wrapper/EditModalWrapper": "export default () => null",
            "@/features/editor/actions/document": "export const updateResume = async () => ({}); export const updateCoverLetter = async () => ({});",
        };
        build.onResolve({filter: /.*/}, args => Object.hasOwn(stubs,args.path) ?
            {path: args.path, namespace: "stub"} : undefined);
        build.onLoad({filter: /.*/, namespace: "stub"}, args => ({contents: stubs[args.path]}));
        // Exclude unrelated server actions from the app's client/server barrel.
        build.onLoad({filter: /features\/editor\/index\.ts$/}, async args => {
            const contents = (await readFile(args.path, "utf8")).split("export { createAICompletionRequest")[0]
                .replace(/^export \{ default as (?!DraggableContainer).*from "\.\/components\/.*$/gm, "");
            return {contents, loader: "ts"};
        });
    }}]
});
const server = createServer(async (req,res) => {
    const url = new URL(req.url, "http://localhost").pathname;
    if (url === "/") return res.writeHead(200, {'Content-Type':'text/html'}).end('<link rel="stylesheet" href="/bundle.css"><div id="root" style="width:100%"></div><script src="/bundle.js"></script>');
    const file = ["/bundle.js","/bundle.css"].includes(url) ? out + url :
        url === "/worker.mjs" ? "node_modules/pdfjs-dist/build/pdf.worker.min.mjs" :
        url.startsWith("/standard_fonts/") ? "node_modules/pdfjs-dist" + url : "public" + url;
    try {
        const data = await readFile(file);
        res.setHeader("Content-Type", ({".css":"text/css",".js":"application/javascript",".mjs":"application/javascript",".ttf":"font/ttf"})[path.extname(file)] || "application/octet-stream");
        res.end(data);
    } catch { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0,"127.0.0.1",resolve));
let browser;
try {
    browser = await chromium.launch();
    const page = await browser.newPage({viewport:{width:1000,height:1050}});
    page.on("pageerror", e => console.error(e.message));
    page.on("console", msg => { if (msg.type() === "error") console.error(msg.text()); });
    await page.goto("http://127.0.0.1:" + server.address().port);
    let passed = 0, total = 0, worstX = 0, worstY = 0, worstDrift = 0, worstLine = '', knownCount = 0;
    const custom = process.env.FIDELITY_DOC && JSON.parse(await readFile(process.env.FIDELITY_DOC, "utf8"));
    if (custom) await page.evaluate(doc => { window.customDoc = doc; }, custom);
    const cases = [];
    if (custom) {
        cases.push([custom.information.template, custom.information.font, false, false]);
    } else {
        for (const template of RESUME_TEMPLATES) {
            for (const font of ["Times-Roman","Helvetica","Courier"]) cases.push([template,font,false,false]);
        }
        const fonts = ["Times-Roman","Helvetica","Courier"];
        for (const template of ["basic","fresh"]) for (const font of fonts) cases.push([template,font,true,false]);
        // Every template and font also gets a page that overflows, where react-pdf squeezes sections.
        for (const template of RESUME_TEMPLATES) {
            for (const font of fonts) cases.push([template,font,false,true]);
        }
        for (const template of ["basic","fresh"]) for (const font of fonts) cases.push([template,font,true,true]);
    }
    for (const args of cases) {
        const [template,font,letter,overflow] = args;
        const name = [letter ? "letter" : "resume",template,font,overflow && "overflow"].filter(Boolean).join("-");
        // FIDELITY_ONLY=<regex>: run only matching cases (e.g. "ledger|timeline").
        if (process.env.FIDELITY_ONLY && !new RegExp(process.env.FIDELITY_ONLY).test(name)) continue;
        total++;
        const diffs = [];
        await page.evaluate(args => window.prepare(...args), args);
        for (const number of (custom ? custom.information.sectionOrder.map((_, i) => i + 1) : [1,2])) {
            const {editor,exported} = await page.evaluate(args => window.measure(...args), [...args,number]);
            // FIDELITY_DUMP=1: print every line's editor/PDF positions (for debugging one case).
            if (process.env.FIDELITY_DUMP) editor.forEach((e, i) => console.log(`  p${number} ${i + 1} dy=${exported[i] ? (e.y - exported[i].y).toFixed(2) : "-"} dx=${exported[i] ? (e.x - exported[i].x).toFixed(2) : "-"} ${JSON.stringify(e.str.slice(0, 50))}`));
            let fail = false;
            const offsets = [];
            for (let i=0; i<Math.max(editor.length,exported.length); i++) {
                const a = editor[i], b = exported[i];
                if (a && b && a.str === b.str) {
                    const dx = Math.abs(a.x-b.x), dy = Math.abs(a.y-b.y);
                    worstX = Math.max(worstX,dx); if (dy > worstY) worstLine = name+' p'+number+' '+JSON.stringify(a.str.slice(0,40)); worstY = Math.max(worstY,dy);
                    offsets.push([b.y, a.y - b.y]);
                    if (dx <= 1 && dy <= 1.5) continue;
                }
                fail = true;
                if (diffs.length < (Number(process.env.FIDELITY_MAX_DIFFS) || 4)) diffs.push('  p'+number+' line '+(i+1)+' editor '+JSON.stringify(a)+' PDF '+JSON.stringify(b));
            }
            // Drift: a per-box error accumulates down the page. Fit editor-minus-PDF
            // offset against y; the fitted change from top to bottom must stay <= 1pt.
            // Constant per-font baseline offsets don't trend, so they don't count.
            if (offsets.length > 2) {
                const n = offsets.length, my = offsets.reduce((s, o) => s + o[0], 0) / n,
                    md = offsets.reduce((s, o) => s + o[1], 0) / n;
                const sxx = offsets.reduce((s, o) => s + (o[0] - my) ** 2, 0);
                const slope = sxx ? offsets.reduce((s, o) => s + (o[0] - my) * (o[1] - md), 0) / sxx : 0;
                const ys = offsets.map(o => o[0]);
                const drift = Math.abs(slope) * (Math.max(...ys) - Math.min(...ys));
                worstDrift = Math.max(worstDrift, drift);
                if (drift > 1) {
                    fail = true;
                    diffs.push('  p'+number+' drift '+drift.toFixed(3)+'pt from top to bottom of the page');
                }
            }
            // FIDELITY_SHOTS=1: also save screenshots of passing cases.
            if (fail || process.env.FIDELITY_SHOTS) {
                await page.locator("#root section section").first().screenshot({path: out+'/'+name+'-'+number+'-editor.png'});
                const png = await page.evaluate(n => window.raster(n),number);
                await writeFile(out+'/'+name+'-'+number+'-pdf.png',Buffer.from(png,"base64"));
            }
        }
        const known = KNOWN.has(name);
        if (known && diffs.length) knownCount++;
        if (!diffs.length || known) passed++;
        if (known && !diffs.length) console.log("UNEXPECTED PASS", name, "- remove it from KNOWN");
        else console.log([diffs.length ? (known ? "KNOWN" : "FAIL") : "PASS",name].join(" "),diffs.join("\n"));
    }
    console.log((passed-knownCount)+'/'+total+' cases passed, '+knownCount+' known differences. Worst same-index matched line dx='+worstX.toFixed(3)+'pt dy='+worstY.toFixed(3)+'pt drift='+worstDrift.toFixed(3)+'pt'+(process.env.FIDELITY_MAX_DIFFS ? ' worst dy at '+worstLine : ''));
    process.exitCode = passed === total ? 0 : 1;
} finally { await browser?.close(); server.close(); }
