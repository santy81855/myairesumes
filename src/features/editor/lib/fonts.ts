import { Font } from "@react-pdf/renderer";

const families = { "Times-Roman": "Serif", Helvetica: "Sans", Courier: "Mono" } as const;
type StoredFont = keyof typeof families;

export function resumeFontFamily(id: string) {
    return "Resume" + (Object.hasOwn(families, id) ? families[id as StoredFont] : "Serif");
}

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
        const fonts = variants.map(({ suffix, fontWeight, fontStyle }) => {
            const path = `/fonts/liberation/Liberation${name}-${suffix}.ttf`;
            rules.push(`@font-face { font-family: ${family}; src: url("${path}") format("truetype"); font-weight: ${fontWeight}; font-style: ${fontStyle}; }`);
            return { src: new URL(path, window.location.origin).href, fontWeight, fontStyle };
        });
        Font.register({ family, fonts });
    }
    const style = document.createElement("style");
    style.textContent = rules.join("\n");
    document.head.append(style);
    registered = true;
}
