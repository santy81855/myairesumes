import { Font } from "@react-pdf/renderer";

const families = { "Times-Roman": "Serif", Helvetica: "Sans", Courier: "Mono" } as const;
type StoredFont = keyof typeof families;

export function resumeFontFamily(id: string) {
    return "Resume" + (Object.hasOwn(families, id) ? families[id as StoredFont] : "Serif");
}

// Vertical metrics (em) that fontkit reads from the Liberation files, which is what
// react-pdf lays out with. The browser is pinned to the same values below so line
// boxes and baselines agree on every OS, whichever metric table it would prefer.
const metrics = {
    Serif: { ascent: 0.89111328125, descent: 0.21630859375, lineGap: 0.04248046875 },
    Sans: { ascent: 0.9052734375, descent: 0.2119140625, lineGap: 0.03271484375 },
    Mono: { ascent: 0.83251953125, descent: 0.30029296875, lineGap: 0 },
} as const;

const percent = (value: number) => `${(value * 100).toFixed(4)}%`;

const variants = [
    { suffix: "Regular", fontWeight: 400, fontStyle: "normal" },
    { suffix: "Bold", fontWeight: 700, fontStyle: "normal" },
    { suffix: "Italic", fontWeight: 400, fontStyle: "italic" },
    { suffix: "BoldItalic", fontWeight: 700, fontStyle: "italic" },
] as const;

let registered = false;

export function registerPdfFonts() {
    if (registered || typeof window === "undefined") return;
    const rules: string[] = [];
    for (const [id, name] of Object.entries(families)) {
        const family = resumeFontFamily(id);
        const { ascent, descent, lineGap } = metrics[name];
        // react-pdf draws a baseline at line top + ascent; CSS centres the glyphs in
        // the line box. ScaledPage shifts text by half the leading using this value.
        rules.push(`[style*="${family}"] { --resume-font-content: ${ascent + descent}; }`);
        const fonts = variants.map(({ suffix, fontWeight, fontStyle }) => {
            const path = `/fonts/liberation/Liberation${name}-${suffix}.ttf`;
            rules.push(`@font-face { font-family: ${family}; src: url("${path}") format("truetype"); font-weight: ${fontWeight}; font-style: ${fontStyle}; ascent-override: ${percent(ascent)}; descent-override: ${percent(descent)}; line-gap-override: ${percent(lineGap)}; }`);
            return { src: new URL(path, window.location.origin).href, fontWeight, fontStyle };
        });
        Font.register({ family, fonts });
    }
    const style = document.createElement("style");
    style.textContent = rules.join("\n");
    document.head.append(style);
    registered = true;
}
