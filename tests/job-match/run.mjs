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
]);
server.close();
process.exitCode = ok ? 0 : 1;
