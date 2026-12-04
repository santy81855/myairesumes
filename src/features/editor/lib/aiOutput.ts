import type { AIPromptId } from "@/features/editor/lib/ai";

const singleItemFields: AIPromptId[] = ["skills", "skillCategory", "skillCategorySkill"];
const listItemFields: AIPromptId[] = [...singleItemFields, "experienceBullet"];

const wrappingQuotes: [string, string][] = [['"', '"'], ["'", "'"], ["“", "”"], ["‘", "’"]];

/**
 * Make model output safe to insert into a document field: no preamble, Markdown,
 * wrapping quotes or list markers, and a single line for single-item fields.
 */
export const cleanAIOutput = (promptId: AIPromptId, raw: string) => {
    let text = raw.replace(/\r\n?/g, "\n").trim();
    // Drop a "Here is/Here's ...:" lead-in line.
    text = text.replace(/^here(?: is|'s|’s)\b[^\n]*:\s*\n+/i, "").trim();
    if (singleItemFields.includes(promptId)) text = text.split("\n")[0].trim();
    text = text.replace(/\*\*(.+?)\*\*/g, "$1").replace(/__(.+?)__/g, "$1");
    if (listItemFields.includes(promptId)) text = text.replace(/^(?:[-*•–]|\d+[.)])\s+/, "");
    text = text.replace(/\*\*(.+?)\*\*/g, "$1").replace(/__(.+?)__/g, "$1").trim();
    for (const [open, close] of wrappingQuotes) {
        if (text.length > 1 && text.startsWith(open) && text.endsWith(close)) {
            text = text.slice(open.length, -close.length).trim();
            break;
        }
    }
    if (singleItemFields.includes(promptId)) text = text.replace(/[.;,]+$/, "").trim();
    return text;
};

type StreamReader = { read: () => Promise<{ done: boolean; value?: Uint8Array }> };

/**
 * Read a UTF-8 text stream, calling onText for each decoded piece. One decoder in
 * streaming mode keeps multi-byte characters intact when they span chunks.
 * Returns the full text.
 */
export const readTextStream = async (reader: StreamReader, onText: (text: string) => void) => {
    const decoder = new TextDecoder();
    let full = "";
    while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const piece = decoder.decode(value, { stream: true });
        if (piece) {
            full += piece;
            onText(piece);
        }
    }
    const rest = decoder.decode();
    if (rest) {
        full += rest;
        onText(rest);
    }
    return full;
};
