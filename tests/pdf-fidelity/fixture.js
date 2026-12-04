import { sampleResumesArray } from "@/features/authentication/lib/document";
import { updateDocument } from "@/features/editor/lib/document";

export function fixture(template, font, letter, overflow = false) {
    const doc = structuredClone(sampleResumesArray[1]);
    const info = doc.information;
    Object.assign(info, { template, font, numPages: 2,
        summary: "Software engineer who builds reliable tools for clinical teams and translates research into accessible products.",
        projects: [], skillArray: ["TypeScript", "Database design", "Product research"],
        interestArray: ["Photography", "Urban design"], languageArray: ["English", "Spanish"],
    });
    Object.assign(info.style, { baseFontSize: 10, baseSectionGap: 5 });
    info.projectArray = [{ name: "Clinic scheduling", demo: "", source: "",
        summary: "An accessible scheduler for outpatient care.", bullets: ["Reduced appointment conflicts across three clinics."] }];
    info.experienceArray.forEach((job) => { job.bullets = job.bullets.slice(0, 2); });
    const result = updateDocument(doc, template, true);
    const order = result.information.sectionOrder[0];
    for (const id of ["summary", "experience", "projects", "educationDetailed", "contactHorizontal",
        "skillsBullet", "languagesComma", "interestsComma", "name", "position"]) {
        if (!order.some(value => value.startsWith(id.replace(/Detailed|Horizontal|Bullet|Comma/, "")))) order.push(id);
    }
    result.information.sectionOrder.push(["projects", "interestsComma"]);
    if (letter) {
        Object.assign(result.information, {
            sectionOrder: [[order[0], "salutation", "body", "closing"], ["body", "closing"]],
            salutation: "Dear Hiring Committee,", closing: "Sincerely,\nAlex Chen",
            companyName: "North Clinic", date: "2025-01-14", address1: "10 Main Street",
            address3: "Chicago, IL", body: info.summary + "\n\n" + info.experienceArray[0].summary,
        });
        Object.assign(info.sectionEdit, {body: {fontRatio: 1}, closing: {fontRatio: 1},
            salutation: {fontRatio: 1, showCompanyName: true, showAddress1: true, showAddress3: true}});
    }
    if (overflow) fillOverflowPage(result.information, template, letter);
    return {...result, id: "fidelity"};
}

function fillOverflowPage(info, template, letter) {
    Object.assign(info.style, {baseFontSize: 11, baseMarginSize: 10, baseSectionGap: 6});
    const report = "I worked with research partners to document how our teams reviewed reports, tested improvements and trained colleagues across three regional offices.";
    if (letter) {
        info.body = Array.from({length: 16}, (_, i) => `During project ${i + 1}, ${report} ${report}`).join("\n\n");
        return;
    }
    const main = ["header" + template[0].toUpperCase() + template.slice(1), "summary", "experience"];
    const side = ["contactVertical", "skillsBullet", "educationShort", "languagesBullet"];
    info.sectionOrder[0] = ["nova", "luminary", "vivid"].includes(template) ? [...main, "colBreak", ...side] : [...main, ...side];
    info.sectionEdit.experience.showSummary = true;
    info.experienceArray = ["Elm", "Ash", "Alder", "Birch"].map((name, i) => ({
        ...info.experienceArray[0], company: name + " Research", position: "Research associate",
        startDate: `${2015 + i * 2}-01-01`, endDate: `${2016 + i * 2}-12-01`,
        summary: i === 2 ? "" : report,
        bullets: [
            (i === 0 ? " " : "") + "Prepared weekly case reviews and checked the results with our partners.",
            "Combined feedback from researchers and participants in a single report so that each regional coordinator could track progress, compare results and follow up on unresolved questions.",
            "Tested scheduling changes across four sites and reviewed the outcome with each site's lead.",
            "Published a guide to collecting consistent observations during follow-up visits."
        ],
    }));
    info.skillArray = ["Study planning", "Participant interviews", "Statistical analysis", "Reporting"];
}
