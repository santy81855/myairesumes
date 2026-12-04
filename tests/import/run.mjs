// Browser test: importing a resume into the profile.
import assert from "node:assert/strict";
import { bundle, serve, runChecks } from "../browser-kit.mjs";

const server = await serve(await bundle("tests/import/harness.tsx", {
    "@/features/dashboard/actions/importResume": `export const importToProfile = async (selection, options) => { window.saved.push({ selection, options }); return window.saveReply ?? { ok: true }; };`,
    "react-toastify": `export const toast = { success: (m) => { window.toasted = m; }, error() {} };`,
}));
const result = {
    contact: { firstName: "Jane", lastName: "Doe", email: "jane@example.com", phone: "(555) 010-2030", website: "" },
    work: [
        { company: "Acme Corp", position: "Software Engineer", startDate: "2020-01-01", endDate: "Present", currentEmployer: true, summary: "", bullets: ["Built a scheduler"] },
        { company: "Beta LLC", position: "Intern", startDate: "2018-06-01", endDate: "2019-08-01", currentEmployer: false, summary: "", bullets: [] },
    ],
    education: [{ schoolName: "State University", degreeType: "Bachelor of Science", degreeField: "Computer Science", startDate: "2014-01-01", endDate: "2018-01-01", currentEnrollment: false }],
    skills: ["React", "TypeScript", "PostgreSQL"],
    projects: [],
};
const lines = ["Jane Doe", "jane@example.com | (555) 010-2030", "Software Engineer, Acme Corp, Jan 2020 - Present", "Built a scheduler", "Skills: React, TypeScript, PostgreSQL"];

const uploadPdf = async (page, textLines, name = "resume.pdf") => {
    const b64 = await page.evaluate((l) => window.makePdf(l), textLines);
    await page.getByLabel("Resume PDF").setInputFiles({ name, mimeType: "application/pdf", buffer: Buffer.from(b64, "base64") });
};

const ok = await runChecks(server.origin, [
    ["a PDF's text is read, reviewed, and only the chosen new items are added", async (page) => {
        await page.evaluate((r) => { window.importReply = { body: { import: r } }; window.start(); }, result);
        await page.getByRole("button", { name: "Import from resume" }).click();
        const dialog = page.getByRole("dialog", { name: "Import your resume" });
        assert.equal(await dialog.getByRole("button", { name: "Read my resume" }).isDisabled(), true);
        await uploadPdf(page, lines);
        await dialog.getByText("Read resume.pdf").waitFor({ timeout: 15000 });
        await dialog.getByRole("button", { name: "Read my resume" }).click();
        await dialog.getByText("Work experience").waitFor();
        const sent = await page.evaluate(() => window.sentText);
        assert.match(sent, /Software Engineer, Acme Corp, Jan 2020 - Present/);
        assert.match(sent, /jane@example\.com/);
        // Already in the profile: shown, not selectable.
        const beta = dialog.locator("label", { hasText: "Intern, Beta LLC" });
        assert.equal(await beta.getByRole("checkbox").isDisabled(), true);
        assert.match(await beta.innerText(), /Already in your profile/);
        assert.equal(await dialog.locator("label", { hasText: /^React/ }).getByRole("checkbox").isChecked(), false);
        // The profile has contact details, so replacing them is opt-in.
        assert.equal(await dialog.locator("label", { hasText: "Jane Doe" }).getByRole("checkbox").isChecked(), false);
        if (process.env.SCREENSHOTS) await page.screenshot({ path: process.env.SCREENSHOTS + "/import-review.png" });
        await dialog.locator("label", { hasText: "PostgreSQL" }).getByRole("checkbox").uncheck();
        await dialog.getByRole("button", { name: "Add 3 items to my profile" }).click();
        await dialog.waitFor({ state: "detached" });
        const [{ selection, options }] = await page.evaluate(() => window.saved);
        assert.deepEqual(selection.work.map((w) => w.company), ["Acme Corp"]);
        assert.deepEqual(selection.skills, ["TypeScript"]);
        assert.equal(selection.education.length, 1);
        assert.equal(options.contact, false);
        assert.match(await page.evaluate(() => window.toasted), /Added to your profile/);
    }],
    ["a scanned PDF and AI errors are explained; pasted text works", async (page) => {
        await page.evaluate(() => { window.importReply = { status: 429, body: { error: "You've used all 30 AI generations for today. Try again in 2 hours." } }; window.start(); });
        await page.getByRole("button", { name: "Import from resume" }).click();
        await uploadPdf(page, [], "scan.pdf");
        assert.match(await page.getByRole("alert").innerText(), /no selectable text/);
        await page.getByRole("tab", { name: "Paste text" }).click();
        await page.getByLabel("Resume or LinkedIn profile text").fill(lines.join("\n"));
        await page.getByRole("button", { name: "Read my resume" }).click();
        assert.match(await page.getByRole("alert").innerText(), /used all 30 AI generations/);
        assert.equal(await page.getByLabel("Resume or LinkedIn profile text").inputValue(), lines.join("\n"), "the text is kept");
        await page.keyboard.press("Escape");
        await page.getByRole("dialog").waitFor({ state: "detached" });
    }],
]);
server.close();
process.exitCode = ok ? 0 : 1;
