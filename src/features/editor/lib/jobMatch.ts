// Job match: which of a posting's keywords a resume mentions. Pure, so it runs live in the
// editor and in tests.

// Words that say nothing about the skills a job needs.
const STOP = new Set(
    `a about above across after again against all also am an and any are as at be because been before being below
    between both but by can could did do does doing down during each either etc few for from further had has have having
    he her here hers him his how i if in into is it its itself just let like may me might more most must my no nor not
    now of off on once only or other our ours out over own per same she should so some such than that the their theirs
    them then there these they this those through to too under until up upon us very via was we well were what when where
    which while who whom why will with within without would yet you your yours
    ability able experience experienced years year strong strongly excellent great good solid proven deep plus preferred
    required requirements requirement responsibilities responsibility qualifications qualification nice bonus ideal ideally
    looking seeking join joining work working works role roles position team teams company candidate candidates opportunity
    including include includes new using use used help helping ensure make making build building get skills skill knowledge
    understanding familiarity familiar demonstrated track record environment environments day days time based level
    across key highly related relevant equivalent degree minimum least one two three four five six seven eight nine ten
    senior junior lead mid engineer engineers developer developers role apply applicants benefits salary job jobs world
    write writing create creating provide providing support supporting maintain maintaining collaborate collaborating
    deliver delivering drive driving improve improving want wants love passionate
    business we're you'll you're it's what's who's they're etc. e.g. i.e.`.split(/\s+/).filter(Boolean)
);

const TOKEN = /[a-z0-9][a-z0-9+#./'-]*[a-z0-9+#]|[a-z0-9]/g;

const tokens = (text: string) => (text.toLowerCase().match(TOKEN) ?? []).map((t) => t.replace(/'s$/, ""));

const isWord = (t: string) => !STOP.has(t) && !/^\d+[+%]?$/.test(t) && t.length > 1 || t === "c" || t === "r";

/** Light stemming so "tests" ~ "test" and "managed" ~ "managing". */
const stem = (t: string) =>
    /^[a-z]+$/.test(t) && t.length > 4 ? t.replace(/ies$/, "y").replace(/(ing|ed|es|s|e)$/, "") : t;

export type Keyword = { term: string; weight: number };

/** The posting's most telling words and short phrases, most important first (at most 25). */
export const extractKeywords = (posting: string, limit = 25): Keyword[] => {
    // Clauses: phrases never span punctuation or line breaks.
    const clauses = posting.split(/[\n,;:()•·|!?]|\.(?=\s|$)/).map(tokens).filter((c) => c.length);
    const counts = new Map<string, { weight: number; first: number }>();
    let order = 0;
    const add = (term: string, weight: number) => {
        const entry = counts.get(term);
        if (entry) entry.weight += weight;
        else counts.set(term, { weight, first: order++ });
    };
    const phraseCounts = new Map<string, number>();
    const listed = new Set<string>();
    for (const clause of clauses) {
        for (let i = 0; i < clause.length - 1; i++) {
            if (isWord(clause[i]) && isWord(clause[i + 1])) {
                const p = `${clause[i]} ${clause[i + 1]}`;
                phraseCounts.set(p, (phraseCounts.get(p) ?? 0) + 1);
            }
        }
        // A list item that is exactly a two-word phrase ("design systems") is a skill.
        if (clause.length === 2 && isWord(clause[0]) && isWord(clause[1])) listed.add(clause.join(" "));
    }
    const phrases = new Set(Array.from(phraseCounts).filter(([p, n]) => n >= 2 || listed.has(p)).map(([p]) => p));
    for (const clause of clauses) {
        for (let i = 0; i < clause.length; i++) {
            const p = i < clause.length - 1 ? `${clause[i]} ${clause[i + 1]}` : "";
            if (phrases.has(p)) { add(p, 1); i++; continue; }
            if (isWord(clause[i])) add(clause[i], clause.length <= 2 ? 1.5 : 1); // list items count a bit more
        }
    }
    return Array.from(counts)
        .sort((a, b) => b[1].weight - a[1].weight || a[1].first - b[1].first)
        .slice(0, limit)
        .map(([term, { weight }]) => ({ term, weight }));
};

// Fields that hold settings, not resume content.
const SKIP = new Set(["style", "sectionEdit", "sectionOrder", "template", "font", "imageUrl", "numPages", "currentPage", "id", "color", "startDate", "endDate", "jobDescription", "jobTitle", "companyName"]);

/** Every piece of text in the resume. */
export const resumeText = (information: unknown): string => {
    const parts: string[] = [];
    const walk = (v: unknown, key?: string) => {
        if (key && SKIP.has(key)) return;
        if (typeof v === "string") parts.push(v);
        else if (Array.isArray(v)) v.forEach((x) => walk(x));
        else if (v && typeof v === "object") Object.entries(v).forEach(([k, x]) => walk(x, k));
    };
    walk(information);
    return parts.join("\n");
};

export type JobMatch = { score: number | null; matched: string[]; missing: string[]; total: number };

export const matchJob = (posting: string, information: unknown): JobMatch => {
    const keywords = extractKeywords(posting ?? "");
    if (!keywords.length) return { score: null, matched: [], missing: [], total: 0 };
    const haystack = ` ${tokens(resumeText(information)).map(stem).join(" ")} `;
    const matched: string[] = [], missing: string[] = [];
    let got = 0, all = 0;
    for (const { term, weight } of keywords) {
        all += weight;
        const needle = ` ${term.split(" ").map(stem).join(" ")} `;
        if (haystack.includes(needle)) { matched.push(term); got += weight; } else missing.push(term);
    }
    return { score: Math.round((got / all) * 100), matched, missing, total: keywords.length };
};
