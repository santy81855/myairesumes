const path = require("node:path");

function resolveFrom(parent, name) {
    return require.resolve(name, { paths: [path.dirname(parent)] });
}

const renderer = require.resolve("@react-pdf/renderer");
const layout = resolveFrom(renderer, "@react-pdf/layout");
const entry = resolveFrom(layout, "@react-pdf/textkit");
const root = path.resolve(path.dirname(entry), "..");
const metadata = path.join(root, "package.json");

module.exports = {
    "@react-pdf/textkit": path.join(__dirname, "textkit-greedy.js"),
    "@react-pdf/textkit-original": path.resolve(root, require(metadata).module),
    "@react-pdf/textkit-original/package.json": metadata,
};
