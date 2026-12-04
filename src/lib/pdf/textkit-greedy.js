import metadata from "@react-pdf/textkit-original/package.json";
export {
    default, bidi, justification, textDecoration, scriptItemizer,
    wordHyphenation, fontSubstitution,
} from "@react-pdf/textkit-original";

if (metadata.version !== "4.4.1") {
    throw new Error(`The resume PDF linebreaker requires @react-pdf/textkit 4.4.1, found ${metadata.version}`);
}

// Adapted from @react-pdf/textkit 4.4.1 lib/textkit.js, attributedString/slice,
// run/slice and advanceWidthBetween (MIT, Diego Muracciole and contributors).
// Only slice at word boundaries, where a shaped ligature stays intact.
function glyphIndex(run, offset) {
    return run.glyphIndices?.[offset] ?? Math.min(offset, run.positions.length);
}

function slice(paragraph, start, end) {
    if (start === 0 && end === paragraph.string.length) return paragraph;
    const runs = [];
    for (const run of paragraph.runs) {
        const from = Math.max(start, run.start);
        const to = Math.min(end, run.end);
        if (from >= to) continue;
        const first = glyphIndex(run, from - run.start);
        const last = glyphIndex(run, to - run.start);
        runs.push({
            ...run,
            start: from - start,
            end: to - start,
            glyphIndices: run.glyphIndices.slice(from - run.start, to - run.start).map(i => i - first),
            glyphs: run.glyphs.slice(first, last),
            positions: run.positions.slice(first, last),
        });
    }
    return { ...paragraph, string: paragraph.string.slice(start, end), runs };
}

function widths(paragraph) {
    const advances = [0];
    let width = 0;
    for (const run of paragraph.runs) {
        for (let i = 0; i < run.end - run.start; i++) {
            const first = glyphIndex(run, i);
            const end = glyphIndex(run, i + 1);
            for (let glyph = first; glyph < end; glyph++) {
                width += run.positions[glyph].xAdvance;
            }
            advances.push(width);
        }
    }
    return advances;
}

function normalizeGlyphIndices(paragraph) {
    const runs = paragraph.runs.map(run => {
        if (!run.glyphIndices.length || run.glyphIndices.length === run.end - run.start) return run;
        const chars = Array.from(paragraph.string.slice(run.start, run.end));
        if (chars.length !== run.glyphIndices.length) return run;
        const glyphIndices = chars.flatMap((char, i) => Array(char.length).fill(run.glyphIndices[i]));
        return { ...run, glyphIndices };
    });
    return { ...paragraph, runs };
}

// Chromium exposes ICU's line-boundary iterator (including dictionary breaks).
// It supplies candidate boundaries only. All widths come from shaped PDF runs.
const nativeBreaks = typeof Intl.v8BreakIterator === "function"
    ? new Intl.v8BreakIterator(undefined, { type: "line" })
    : null;
const hangingSpace = /[^\S\u00a0\u202f\u2007]+$/u;
const portableBreak = /\r\n|[\r\n]|[^\S\r\n\u00a0\u202f\u2007]+|[-/\u2010\u200b]|\p{Ideographic}(?![\p{M}\p{Pe}\p{Pf}、。，．！？])/gu;

function* breakOffsets(string) {
    if (nativeBreaks) {
        nativeBreaks.adoptText(string);
        for (let end = nativeBreaks.next(); end !== -1; end = nativeBreaks.next()) yield end;
    } else {
        let end = 0;
        for (const match of string.matchAll(portableBreak)) {
            end = match.index + match[0].length;
            yield end;
        }
        if (end < string.length) yield string.length;
    }
}

export function linebreaker(options) {
    return (paragraph, availableWidths) => {
        const { string } = paragraph;
        if (!string) return [paragraph];
        paragraph = normalizeGlyphIndices(paragraph);
        const advance = widths(paragraph);
        const lines = [];
        let start = 0;
        function limit() {
            return availableWidths[Math.min(lines.length, availableWidths.length - 1)];
        }
        function finish(end) {
            const line = slice(paragraph, start, end);
            const visibleEnd = start + line.string.replace(hangingSpace, "").length;
            const overflow = advance[visibleEnd] - advance[start] - limit();
            if (overflow > 0) {
                // Otherwise textkit's final justification pass compresses even
                // a single unbreakable word back into the available width.
                const align = line.runs[0]?.attributes.align;
                const left = align === "right" ? overflow : align === "center" ? overflow / 2 : 0;
                lines.push({ ...line, overflowLeft: left, overflowRight: overflow - left });
            } else {
                lines.push(line);
            }
            start = end;
        }
        let previous = 0;
        for (const end of breakOffsets(string)) {
            const segment = string.slice(previous, end);
            const visible = segment.replace(hangingSpace, "").length;
            if (visible && previous > start && advance[previous + visible] - advance[start] > limit()) {
                finish(previous);
            }
            if (/[\r\n]$/.test(segment)) {
                finish(end);
            }
            previous = end;
        }
        if (start < string.length) finish(string.length);
        return lines;
    };
}
