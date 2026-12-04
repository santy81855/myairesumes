// pdf.js reads PDFs in a web worker. Webpack can't minify the worker module, so it is
// served as a static file instead: copied into public/ before `next dev` and `next build`.
import { copyFileSync, mkdirSync } from "node:fs";
mkdirSync("public", { recursive: true });
copyFileSync("node_modules/pdfjs-dist/build/pdf.worker.min.mjs", "public/pdf.worker.min.mjs");
