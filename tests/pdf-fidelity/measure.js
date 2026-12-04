// Compare alphabetic baselines. DOM Ranges enclose the font box, whose
// ascent is available from canvas in logical CSS pixels. PDF text transforms
// give the alphabetic baseline directly, measured from the bottom of the page.
export function domLines(page) {
    const box = page.getBoundingClientRect();
    const scale = box.width / 610;
    // Canvas metrics are local CSS pixels. The original editor resized its
    // fonts directly, whereas a transformed page scales the entire font box.
    const ruler = document.createElement("span");
    ruler.style.cssText = "position:absolute;width:1px;height:1px;pointer-events:none";
    page.querySelector("page").append(ruler);
    const localScale = ruler.getBoundingClientRect().height;
    ruler.remove();
    const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
    const context = document.createElement("canvas").getContext("2d");
    const range = document.createRange();
    const parts = [];
    let lastElement;
    while (walker.nextNode()) {
        const node = walker.currentNode;
        if (!node.parentElement.closest("text")) continue;
        const style = getComputedStyle(node.parentElement);
        context.font = [style.fontStyle, style.fontWeight, style.fontSize, style.fontFamily].join(" ");
        const ascent = context.measureText("Hg").fontBoundingBoxAscent;
        const element = node.parentElement.closest("text");
        let previous;
        for (let i = 0; i < node.length; i++) {
            range.setStart(node, i);
            range.setEnd(node, i + 1);
            const rect = range.getClientRects()[0];
            if (!rect?.width) continue;
            const y = (rect.top - box.top) / scale + ascent * localScale / scale;
            let char = node.data[i];
            if (style.textTransform === "uppercase") char = char.toUpperCase();
            if (previous?.y === y) previous.str += char;
            // pdfjs reports a line from its first visible glyph, so skip the
            // advance of leading whitespace (it still shifts the glyphs after it).
            else if (/\s/.test(char)) continue;
            else {
                previous = {str: char, x: (rect.left - box.left) / scale, y, newElement: element !== lastElement};
                lastElement = element;
                parts.push(previous);
            }
        }
    }
    const boundaries = new Set();
    let offset = 0;
    for (const part of parts) {
        if (part.newElement) boundaries.add(offset);
        offset += contentLength(part.str);
    }
    return { boundaries, editor: lines(parts, boundaries) };
}

function contentLength(text) {
    return text.replace(/\s/g, "").length;
}

export function lines(parts, boundaries) {
    const rows = [];
    // Both trees emit text in document order. Only coalesce consecutive
    // fragments on the same baseline. Sorting the whole page by y mixes
    // independent columns (e.g. a contact field with the name opposite it).
    // getTextContent may emit several items for one Text. Preserve independent
    // text boxes using their character offsets in the source stream, even when
    // they share a baseline. Every PDF wrap still starts a separate line.
    let offset = 0;
    for (const part of parts.filter(p => p.str.trim())) {
        let row = rows.at(-1);
        if (!row || boundaries.has(offset) || Math.abs(part.y - row.y) > 0.01) {
            row = {y: part.y, parts: []};
            rows.push(row);
        }
        offset += contentLength(part.str);
        row.parts.push(part);
    }
    return rows.map(row => {
        row.parts.sort((a,b) => a.x-b.x);
        return {y: row.parts[0].y, x: row.parts[0].x,
            str: row.parts.map(p => p.str).join(" ").replace(/\s+/g," ").trim()};
    });
}
