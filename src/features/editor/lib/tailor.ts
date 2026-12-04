// Tailor to a job: the AI suggests rewrites of the summary and existing bullets; the user
// picks which to keep. Pure, so the route, the editor and tests share it.

export type Suggestion = {
    id: string;
    kind: "summary" | "bullet";
    experience?: number;
    bullet?: number;
    /** Where it goes, e.g. "Acme · Developer". */
    label: string;
    before: string;
    after: string;
    reason: string;
};

const clean = (v: unknown, max = 600) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const index = (v: unknown) => (typeof v === "number" || (typeof v === "string" && /^\d+$/.test(v)) ? Number(v) : -1);
const numbers = (text: string) => text.match(/\d+(?:[.,]\d+)?/g) ?? [];

/** Every number already in the resume: a rewrite may reuse these, never invent others. */
const knownNumbers = (information: any) => new Set(numbers(JSON.stringify({ s: information.summary, e: information.experienceArray, p: information.projectArray, k: information.skillArray })));

const acceptable = (before: string, after: string, known: Set<string>) =>
    after.length > 0 &&
    after !== before &&
    after.length <= before.length * 2 + 80 &&
    numbers(after).every((n) => known.has(n));

/** Turn the model's JSON reply into suggestions that are safe to show. */
export const parseTailorSuggestions = (raw: string, information: any): Suggestion[] => {
    let data: any;
    try {
        data = JSON.parse(raw);
    } catch {
        throw new Error("Couldn't read the AI's suggestions. Please try again.");
    }
    const known = knownNumbers(information);
    const out: Suggestion[] = [];
    const summaryAfter = clean(data?.summary?.text, 1200);
    const summaryBefore = clean(information.summary, 1200);
    if (summaryBefore && acceptable(summaryBefore, summaryAfter, known)) {
        out.push({ id: "summary", kind: "summary", label: "Summary", before: information.summary, after: summaryAfter, reason: clean(data.summary.reason, 200) });
    }
    const seen = new Set<string>();
    for (const item of Array.isArray(data?.bullets) ? data.bullets.slice(0, 20) : []) {
        const e = index(item?.experience), b = index(item?.bullet);
        const exp = information.experienceArray?.[e];
        const before = exp?.bullets?.[b];
        const id = `bullet-${e}-${b}`;
        if (typeof before !== "string" || seen.has(id)) continue;
        const after = clean(item.text);
        if (!acceptable(clean(before), after, known)) continue;
        seen.add(id);
        out.push({
            id, kind: "bullet", experience: e, bullet: b,
            label: [exp.company, exp.position].filter(Boolean).join(" · ") || `Experience ${e + 1}`,
            before, after, reason: clean(item.reason, 200),
        });
    }
    return out;
};

/** The information with the accepted suggestions applied (unchanged object if none apply). */
export const applySuggestions = (information: any, suggestions: Suggestion[], acceptedIds: string[]) => {
    const accepted = suggestions.filter((s) => acceptedIds.includes(s.id));
    if (!accepted.length) return information;
    const next = { ...information, experienceArray: (information.experienceArray ?? []).map((e: any) => ({ ...e, bullets: [...(e.bullets ?? [])] })) };
    let changed = false;
    for (const s of accepted) {
        // Skip a suggestion whose original text was edited since it was made.
        if (s.kind === "summary" && next.summary === s.before) { next.summary = s.after; changed = true; }
        if (s.kind === "bullet") {
            const bullets = next.experienceArray[s.experience!]?.bullets;
            if (bullets?.[s.bullet!] === s.before) { bullets[s.bullet!] = s.after; changed = true; }
        }
    }
    return changed ? next : information;
};

const SYSTEM = `You tailor a resume to a job posting by rewording what the candidate already wrote.
Rules:
- Only reword. Keep every fact, tool, number and claim exactly as the original states it.
- Never add a skill, tool, metric, number, outcome or responsibility the original text does not state. If the posting asks for something the resume does not show, leave it out.
- Prefer the posting's wording for things the candidate already did (for example "React" when the bullet says "a JavaScript UI library" and names React elsewhere in the resume).
- Keep each rewrite about the same length as the original, start bullets with a strong past-tense verb, no first person.
- Suggest changes only where they make the text clearly more relevant to the posting; skip text that is already relevant. At most 8 bullets.
- Give a short reason (under 15 words) naming what the change highlights for this posting.
Reply with JSON only, in this shape:
{"summary": {"text": "...", "reason": "..."} or null, "bullets": [{"experience": <number>, "bullet": <number>, "text": "...", "reason": "..."}]}`;

const MAX_POSTING = 6000;

export const buildTailorMessages = (information: any) => {
    const experience = (information.experienceArray ?? []).slice(0, 12).map((e: any, i: number) => ({
        experience: i,
        company: clean(e.company, 120),
        position: clean(e.position, 120),
        bullets: (e.bullets ?? []).slice(0, 12).map((b: string, j: number) => ({ bullet: j, text: clean(b) })),
    }));
    const resume = {
        summary: clean(information.summary, 1200) || null,
        skills: (information.skillArray ?? []).slice(0, 40).map((s: string) => clean(s, 80)),
        experience,
    };
    const user = [
        information.jobTitle ? `Job title: ${clean(information.jobTitle, 200)}` : "",
        `Job posting:\n"""\n${clean(information.jobDescription, MAX_POSTING)}\n"""`,
        `Resume (JSON; refer to bullets by their "experience" and "bullet" numbers):\n${JSON.stringify(resume)}`,
    ].filter(Boolean).join("\n\n");
    return [
        { role: "system" as const, content: SYSTEM },
        { role: "user" as const, content: user },
    ];
};
