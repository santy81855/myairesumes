import { build } from "esbuild";
import { chromium } from "playwright-core";
import { createServer } from "node:http";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { createRequire } from "node:module";

import textkitAliases from "../../src/lib/pdf/textkitAliases.js";

const dir = "tests/pdf-fidelity";
const out = dir + "/output";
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
    let passed = 0, total = 0, worstX = 0, worstY = 0;
    for (const letter of [false,true]) {
        for (const template of (letter ? ["basic","fresh"] : ["basic","fresh","impact","luminary","nexus","nova","sharp","triumph","velocity","vivid"])) {
            for (const font of (letter ? ["Times-Roman"] : ["Times-Roman","Helvetica","Courier"])) {
                const args = [template,font,letter];
                const name = [letter ? "letter" : "resume",template,font].join("-");
                total++;
                const diffs = [];
                await page.evaluate(args => window.prepare(...args), args);
                for (const number of [1,2]) {
                    const {editor,exported} = await page.evaluate(args => window.measure(...args), [...args,number]);
                    let fail = false;
                    for (let i=0; i<Math.max(editor.length,exported.length); i++) {
                        const a = editor[i], b = exported[i];
                        if (a && b && a.str === b.str) {
                            const dx = Math.abs(a.x-b.x), dy = Math.abs(a.y-b.y);
                            worstX = Math.max(worstX,dx); worstY = Math.max(worstY,dy);
                            if (dx <= 1 && dy <= 1.5) continue;
                        }
                        fail = true;
                        if (diffs.length < 4) diffs.push('  p'+number+' line '+(i+1)+' editor '+JSON.stringify(a)+' PDF '+JSON.stringify(b));
                    }
                    if (fail) {
                        await page.locator("#root section section").first().screenshot({path: out+'/'+name+'-'+number+'-editor.png'});
                        const png = await page.evaluate(n => window.raster(n),number);
                        await writeFile(out+'/'+name+'-'+number+'-pdf.png',Buffer.from(png,"base64"));
                    }
                }
                if (!diffs.length) passed++;
                console.log([diffs.length ? "FAIL" : "PASS",name].join(" "),diffs.join("\n"));
            }
        }
    }
    console.log(passed+'/'+total+' cases passed. Worst same-index matched line dx='+worstX.toFixed(3)+'pt dy='+worstY.toFixed(3)+'pt');
    process.exitCode = passed === total ? 0 : 1;
} finally { await browser?.close(); server.close(); }
