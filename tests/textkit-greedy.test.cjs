const { test, before } = require("node:test");
const assert = require("node:assert/strict");
const { build } = require("esbuild");
const aliases = require("../src/lib/pdf/textkitAliases");

let linebreaker;
before(async () => {
    const bundle = await build({
        entryPoints: [aliases["@react-pdf/textkit"]],
        bundle: true, format: "esm", alias: aliases, write: false,
    });
    const url = "data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].contents).toString("base64");
    ({ linebreaker } = await import(url));
});

function shapedLines(string, ...widths) {
    // Unit glyph advances make every fit decision independently checkable.
    const glyphs = Array.from(string, char => ({codePoints: [char.codePointAt(0)]}));
    const run = {
        start: 0, end: string.length, attributes: {}, glyphs,
        glyphIndices: glyphs.map((_, i) => i),
        positions: glyphs.map(() => ({xAdvance: 1})),
    };
    const paragraph = {string, runs: [run], syllables: string.split(/(\s)/).filter(Boolean)};
    return linebreaker({})(paragraph, widths);
}

function wrap(string, ...widths) {
    return shapedLines(string, ...widths).map(line => line.string.trimEnd());
}

const prefix = "Our engineering team built tools that led to greater user";
const sentence = prefix + " satisfaction";
test("wraps the last word when Knuth-Plass would shrink spaces", () => {
    assert.deepEqual(wrap(sentence, sentence.length - 1), [prefix, "satisfaction"]);
});
test("keeps a fitting line intact and ignores trailing spaces for fit", () => {
    assert.deepEqual(wrap(sentence + "  ", sentence.length), [sentence]);
});
test("honors forced breaks including blank lines", () => {
    assert.deepEqual(wrap("First\n\nSecond", 100), ["First", "", "Second"]);
});
test("keeps an oversized word intact and uses the next available width", () => {
    const lines = shapedLines("extraordinary a b c d", 3, 5);
    assert.deepEqual(lines.map(line => line.string.trimEnd()), ["extraordinary", "a b c", "d"]);
    assert.equal(lines[0].overflowRight, "extraordinary".length - 3);
});
test("preserves a literal hyphen and a nonbreaking space", () => {
    assert.deepEqual(wrap("data-driven M.\u00a0Roy", 6), ["data-", "driven", "M.\u00a0Roy"]);
});
test("indexes shaped glyphs across supplementary characters", () => {
    assert.deepEqual(wrap("𠮷田山田", 2), ["𠮷田", "山田"]);
});
