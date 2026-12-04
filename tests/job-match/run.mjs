// Browser test: the Job match panel in the editor's side menu.
import assert from "node:assert/strict";
import { bundle, serve, runChecks } from "../browser-kit.mjs";

const posting = `Frontend Engineer
Requirements: TypeScript, React, Kubernetes, GraphQL, Terraform.
You will build React interfaces in TypeScript and deploy them with Kubernetes and Terraform.`;

const server = await serve(await bundle("tests/job-match/harness.tsx"));
const score = (page) => page.getByTestId("match-score").innerText().then(Number);
const ok = await runChecks(server.origin, [
    ["without a job description the panel asks for one", async (page) => {
        await page.evaluate(() => window.start(""));
        const box = page.getByLabel("Job description");
        await box.waitFor();
        assert.equal(await page.getByRole("button", { name: "Check match" }).isDisabled(), true);
        await box.fill(posting);
        await page.getByRole("button", { name: "Check match" }).click();
        await page.getByTestId("match-score").waitFor();
        assert.equal((await page.evaluate(() => window.info().jobDescription)), posting.trim(), "saved on the resume (autosaved)");
        const missing = await page.getByTestId("missing").innerText();
        assert.match(missing, /kubernetes/);
        assert.match(missing, /terraform/);
        assert.match(await page.getByTestId("matched").innerText(), /typescript/);
        if (process.env.SCREENSHOTS) await page.screenshot({ path: process.env.SCREENSHOTS + "/job-match.png", fullPage: true });
    }],
    ["the score updates live as the resume changes", async (page) => {
        await page.evaluate((p) => window.start(p), posting);
        await page.getByTestId("match-score").waitFor();
        const before = await score(page);
        await page.evaluate(() => { window.addSkill("Kubernetes"); });
        await page.waitForFunction((b) => Number(document.querySelector("[data-testid=match-score]").textContent) > b, before);
        assert.doesNotMatch(await page.getByTestId("missing").innerText(), /kubernetes/);
        assert.ok(["Low match", "Fair match", "Strong match"].includes(await page.getByTestId("match-band").innerText()));
    }],
    ["the description can be edited, and editing can be cancelled", async (page) => {
        await page.evaluate((p) => window.start(p), posting);
        await page.getByRole("button", { name: "Edit job description" }).click();
        assert.equal(await page.getByLabel("Job description").inputValue(), posting);
        await page.getByRole("button", { name: "Cancel" }).click();
        await page.getByTestId("match-score").waitFor();
        assert.equal(await page.getByLabel("Job description").count(), 0);
    }],

    // ---------- Tailor with AI ----------
    ["tailoring: the user picks which suggestions to apply, and can undo", async (page) => {
        await page.evaluate((p) => window.start(p), posting);
        const info = await page.evaluate(() => window.info());
        const summaryBefore = info.summary, bullet0 = info.experienceArray[0].bullets[0], bullet1 = info.experienceArray[0].bullets[1];
        await page.evaluate(({ summaryBefore, bullet0, bullet1 }) => {
            window.tailorReply = { body: { suggestions: [
                { id: "summary", kind: "summary", label: "Summary", before: summaryBefore, after: "Frontend engineer building React interfaces in TypeScript.", reason: "Leads with the posting's stack." },
                { id: "bullet-0-0", kind: "bullet", experience: 0, bullet: 0, label: "Tech Corp · Software Engineer", before: bullet0, after: "Led React and TypeScript development of web applications.", reason: "Names React and TypeScript." },
                { id: "bullet-0-1", kind: "bullet", experience: 0, bullet: 1, label: "Tech Corp · Software Engineer", before: bullet1, after: "Introduced agile delivery for React releases.", reason: "Ties to releases." },
            ] } };
        }, { summaryBefore, bullet0, bullet1 });
        await page.getByRole("button", { name: "Suggest changes" }).click();
        const dialog = page.getByRole("dialog", { name: "Suggested changes" });
        await dialog.waitFor();
        assert.deepEqual(await page.evaluate(() => window.events.map((e) => e.split(" ")[0])), ["save", "fetch"], "saves before asking");
        assert.match(await page.evaluate(() => window.events[1]), /"documentId":"doc1"/);
        assert.equal(await dialog.getByRole("checkbox").count(), 3);
        await dialog.getByText("Current").first().waitFor();
        if (process.env.SCREENSHOTS) await page.screenshot({ path: process.env.SCREENSHOTS + "/tailor-review.png" });
        // Keep only the first bullet.
        await page.getByRole("button", { name: "Select none" }).click();
        assert.equal(await page.getByRole("button", { name: "Apply changes" }).isDisabled(), true);
        await dialog.getByRole("checkbox", { name: /Keep the change to Tech Corp/ }).first().check();
        await page.getByRole("button", { name: "Apply 1 change" }).click();
        await dialog.waitFor({ state: "detached" });
        const after = await page.evaluate(() => window.info());
        assert.equal(after.summary, summaryBefore);
        assert.equal(after.experienceArray[0].bullets[0], "Led React and TypeScript development of web applications.");
        assert.equal(after.experienceArray[0].bullets[1], bullet1);
        await page.getByText("Applied 1 change.").waitFor();
        await page.getByRole("button", { name: "Undo" }).click();
        assert.equal(await page.evaluate(() => window.info().experienceArray[0].bullets[0]), bullet0);
    }],
    ["tailoring: discarding or pressing Escape changes nothing", async (page) => {
        await page.evaluate((p) => window.start(p), posting);
        const before = await page.evaluate(() => JSON.stringify(window.info()));
        await page.evaluate(() => {
            const i = window.info();
            window.tailorReply = { body: { suggestions: [{ id: "summary", kind: "summary", label: "Summary", before: i.summary, after: "Changed.", reason: "" }] } };
        });
        await page.getByRole("button", { name: "Suggest changes" }).click();
        await page.getByRole("button", { name: "Discard all" }).click();
        await page.getByRole("button", { name: "Suggest changes" }).click();
        await page.getByRole("dialog").waitFor();
        await page.keyboard.press("Escape");
        await page.getByRole("dialog").waitFor({ state: "detached" });
        assert.equal(await page.evaluate(() => JSON.stringify(window.info())), before);
    }],
    ["tailoring: errors and 'nothing to change' are explained", async (page) => {
        await page.evaluate((p) => window.start(p), posting);
        await page.evaluate(() => { window.tailorReply = { status: 429, body: { error: "You've used all 30 AI generations for today. Try again in 3 hours." } }; });
        await page.getByRole("button", { name: "Suggest changes" }).click();
        assert.match(await page.getByRole("alert").innerText(), /used all 30 AI generations/);
        await page.evaluate(() => { window.tailorReply = { body: { suggestions: [] } }; });
        await page.getByRole("button", { name: "Suggest changes" }).click();
        await page.getByText(/already reads well/).waitFor();
        assert.equal(await page.getByRole("alert").count(), 0);
    }],
]);
server.close();
process.exitCode = ok ? 0 : 1;
