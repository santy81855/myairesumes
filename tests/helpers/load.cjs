// Bundle a TS module from src/ for tests, replacing selected imports with stubs.
// stubs: { "<import path as written>": <object to use as that module's exports> }
const fs = require("node:fs");
const os = require("node:os");
const Module = require("node:module");
const path = require("node:path");
const { buildSync } = require("esbuild");

const stubDir = fs.mkdtempSync(path.join(os.tmpdir(), "test-stubs-"));

function stubFile(id) {
    const file = path.join(stubDir, `${Buffer.from(id).toString("hex")}.cjs`);
    if (!fs.existsSync(file)) fs.writeFileSync(file, `module.exports = globalThis.__testStubs[${JSON.stringify(id)}];\n`);
    return file;
}

function load(entry, stubs = {}) {
    globalThis.__testStubs = { ...(globalThis.__testStubs || {}), ...stubs };
    const stubAliases = Object.fromEntries(Object.keys(stubs).map((id) => [id, stubFile(id)]));
    const { outputFiles } = buildSync({
        entryPoints: [entry], bundle: true, write: false, format: "cjs", platform: "node",
        alias: { ...stubAliases, "@": path.resolve("src") },
        jsx: "automatic",
        loader: { ".tsx": "tsx", ".css": "empty", ".module.css": "empty", ".png": "empty", ".svg": "empty", ".jpg": "empty" },
        external: ["openai", "@prisma/client", "resend", "@aws-sdk/*", "lucia", "@lucia-auth/*", "arctic",
            "oslo", "bcrypt", "react", "react-dom", "stripe"].filter((id) => !(id in stubs)),
        logLevel: "silent",
    });
    const mod = new Module(path.resolve(entry));
    mod.filename = path.resolve(entry);
    mod.paths = Module._nodeModulePaths(path.resolve("."));
    mod._compile(outputFiles[0].text, path.resolve(entry));
    return mod.exports;
}

module.exports = { load };
