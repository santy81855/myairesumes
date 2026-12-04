// Import a resume into the profile: clean up the AI's structured reading of the text,
// keep only what the source text actually says, and merge it into basicInfo.

export type ImportedWork = { company: string; position: string; startDate: string; endDate: string; currentEmployer: boolean; summary: string; bullets: string[] };
export type ImportedEducation = { schoolName: string; degreeType: string; degreeField: string; startDate: string; endDate: string; currentEnrollment: boolean };
export type ImportedProject = { title: string; link: string; summary: string; bullets: string[] };
export type ImportedContact = { firstName: string; lastName: string; email: string; phone: string; website: string };
export type ResumeImport = { contact: ImportedContact; work: ImportedWork[]; education: ImportedEducation[]; skills: string[]; projects: ImportedProject[] };

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** A date as the profile stores it ("2020-01-01"), "Present", or "" if unreadable. */
export const normalizeDate = (value: unknown): string => {
    const v = typeof value === "string" ? value.trim().toLowerCase() : typeof value === "number" ? String(value) : "";
    if (!v) return "";
    if (/^(present|current|now|today|ongoing)$/.test(v)) return "Present";
    const pad = (m: number) => String(m).padStart(2, "0");
    let m: RegExpMatchArray | null;
    if ((m = v.match(/^(\d{4})-(\d{1,2})(?:-\d{1,2})?$/)) && +m[2] >= 1 && +m[2] <= 12) return `${m[1]}-${pad(+m[2])}-01`;
    if ((m = v.match(/^(\d{1,2})\/(\d{4})$/)) && +m[1] >= 1 && +m[1] <= 12) return `${m[2]}-${pad(+m[1])}-01`;
    if ((m = v.match(/^([a-z]{3,9})\.?,?\s+(\d{4})$/))) {
        const month = MONTHS.indexOf(m[1].slice(0, 3));
        if (month >= 0) return `${m[2]}-${pad(month + 1)}-01`;
    }
    if ((m = v.match(/^(\d{4})$/))) return `${m[1]}-01-01`;
    return "";
};

const str = (v: unknown, max = 300) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const words = (text: string) => text.toLowerCase().match(/[a-z0-9+#]+/g) ?? [];
const squash = (text: string) => words(text).join(" ");

/** Grounding: does the source text contain this (exactly for names, mostly for sentences)? */
const grounder = (source?: string) => {
    if (source === undefined) return { name: (_: string) => true, sentence: (_: string) => true, digits: (_: string) => true };
    const flat = ` ${squash(source)} `;
    const vocab = new Set(words(source));
    const digits = source.replace(/\D/g, "");
    return {
        name: (s: string) => !s || flat.includes(` ${squash(s)} `),
        sentence: (s: string) => {
            const w = words(s).filter((x) => x.length > 2);
            return !w.length || w.filter((x) => vocab.has(x)).length / w.length >= 0.7;
        },
        digits: (s: string) => !s.replace(/\D/g, "") || digits.includes(s.replace(/\D/g, "")),
    };
};

const list = (v: unknown, max: number) => (Array.isArray(v) ? v.slice(0, max) : []);

/** Clean the AI's reply; with `source`, drop anything the source text doesn't contain. */
export const normalizeImport = (raw: any, source?: string): ResumeImport => {
    const g = grounder(source);
    const name = (v: unknown, max = 120) => { const s = str(v, max); return g.name(s) ? s : ""; };
    const sentence = (v: unknown, max = 600) => { const s = str(v, max); return g.sentence(s) ? s : ""; };
    const sentences = (v: unknown) => list(v, 10).map((b) => sentence(b)).filter(Boolean);
    // Accepts the AI's flat reply and this module's own shape (contact details under "contact").
    const data = raw && typeof raw === "object" ? (raw.contact && typeof raw.contact === "object" ? { ...raw, ...raw.contact } : raw) : {};

    const email = str(data.email, 200);
    const phone = str(data.phone, 40);
    const contact: ImportedContact = {
        firstName: name(data.firstName, 60),
        lastName: name(data.lastName, 60),
        email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && (source === undefined || source.toLowerCase().includes(email.toLowerCase())) ? email : "",
        phone: g.digits(phone) ? phone : "",
        website: source === undefined || source.toLowerCase().includes(str(data.website, 200).toLowerCase()) ? str(data.website, 200) : "",
    };

    const work = list(data.work, 15).map((w: any): ImportedWork | null => {
        const company = name(w?.company);
        if (!company) return null;
        const endDate = normalizeDate(w?.endDate);
        return { company, position: name(w?.position), startDate: normalizeDate(w?.startDate), endDate, currentEmployer: endDate === "Present", summary: sentence(w?.summary), bullets: sentences(w?.bullets) };
    }).filter(Boolean) as ImportedWork[];

    const education = list(data.education, 10).map((e: any): ImportedEducation | null => {
        const schoolName = name(e?.schoolName);
        if (!schoolName) return null;
        const endDate = normalizeDate(e?.endDate);
        return { schoolName, degreeType: name(e?.degreeType), degreeField: name(e?.degreeField), startDate: normalizeDate(e?.startDate), endDate, currentEnrollment: endDate === "Present" };
    }).filter(Boolean) as ImportedEducation[];

    const skills: string[] = [];
    for (const s of list(data.skills, 80)) {
        const skill = name(s, 80);
        if (skill && !skills.some((x) => x.toLowerCase() === skill.toLowerCase())) skills.push(skill);
    }

    const projects = list(data.projects, 10).map((p: any): ImportedProject | null => {
        const title = name(p?.title);
        if (!title) return null;
        const link = str(p?.link, 300);
        return { title, link: source === undefined || source.toLowerCase().includes(link.toLowerCase()) ? link : "", summary: sentence(p?.summary), bullets: sentences(p?.bullets) };
    }).filter(Boolean) as ImportedProject[];

    return { contact, work, education, skills, projects };
};

export const countItems = (r: ResumeImport) => r.work.length + r.education.length + r.skills.length + r.projects.length;

const key = (...parts: unknown[]) => parts.map((p) => String(p ?? "").trim().toLowerCase()).join("|");
/** How items are matched against the profile (same company and title, school and degree, ...). */
export const itemKeys = {
    work: (w: any) => key(w.company, w.position),
    education: (e: any) => key(e.schoolName, e.degreeType, e.degreeField),
    skills: (s: any) => key(typeof s === "string" ? s : s.skill),
    projects: (p: any) => key(p.title),
};
/** Keys of what the profile already has, to mark imported duplicates. */
export const profileKeys = (basicInfo: any) => ({
    work: new Set<string>((basicInfo?.work ?? []).map(itemKeys.work)),
    education: new Set<string>((basicInfo?.education ?? []).map(itemKeys.education)),
    skills: new Set<string>((basicInfo?.skills ?? []).map(itemKeys.skills)),
    projects: new Set<string>((basicInfo?.projects ?? []).map(itemKeys.projects)),
});

/** basicInfo with the import added: duplicates skipped, ids renumbered, contact only if chosen. */
export const mergeIntoProfile = (basicInfo: any, imported: ResumeImport, { contact }: { contact: boolean }) => {
    const info = basicInfo ?? {};
    const add = <T,>(existing: any[] | undefined, incoming: T[], keyOf: (x: any) => string) => {
        const out = [...(existing ?? [])];
        const seen = new Set(out.map(keyOf));
        for (const item of incoming) {
            const k = keyOf(item);
            if (!seen.has(k)) { seen.add(k); out.push({ ...item }); }
        }
        return out.map((x, i) => ({ ...x, id: i + 1 }));
    };
    const next = {
        ...info,
        work: add(info.work, imported.work, itemKeys.work),
        education: add(info.education, imported.education, itemKeys.education),
        skills: add(info.skills, imported.skills.map((skill) => ({ skill })), itemKeys.skills),
        projects: add(info.projects, imported.projects, itemKeys.projects),
    };
    if (contact) {
        for (const [k, v] of Object.entries(imported.contact)) if (v) (next as any)[k] = v;
    }
    return next;
};
