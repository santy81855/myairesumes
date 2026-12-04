import { sampleResumesArray } from "@/features/authentication/lib/document";
import { updateDocument } from "@/features/editor/lib/document";

export function fixture(template, font, letter) {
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
    return {...result, id: "fidelity"};
}
