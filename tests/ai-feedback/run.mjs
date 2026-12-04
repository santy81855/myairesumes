// Browser test: thumbs up/down on AI output.
import assert from "node:assert/strict";
import { bundle, serve, runChecks } from "../browser-kit.mjs";

const server = await serve(await bundle("tests/ai-feedback/harness.tsx", {
    "@/features/editor/actions/aiFeedback": `export const sendAIFeedback = async (v) => { (window.votes ??= []).push(v); return { ok: true, id: "fb1" }; };`,
}));
const ok = await runChecks(server.origin, [
    ["a vote is sent once, shown as pressed, and can be changed", async (page) => {
        await page.evaluate(() => window.start());
        await page.getByText("Was this helpful?").waitFor();
        await page.getByRole("button", { name: "Helpful", exact: true }).click();
        await page.getByText("Thanks for the feedback").waitFor();
        assert.equal(await page.getByRole("button", { name: "Helpful", exact: true }).getAttribute("aria-pressed"), "true");
        await page.getByRole("button", { name: "Helpful", exact: true }).click();
        if (process.env.SCREENSHOTS) await page.locator("#root").screenshot({ path: process.env.SCREENSHOTS + "/ai-feedback.png" });
        await page.getByRole("button", { name: "Not helpful" }).click();
        await page.waitForFunction(() => window.votes?.length === 2);
        const votes = await page.evaluate(() => window.votes);
        assert.deepEqual(votes.map((v) => [v.rating, v.id]), [[1, undefined], [-1, "fb1"]]);
        assert.equal(votes[0].promptId, "experienceBullet");
        assert.equal(votes[0].output, "Built a scheduler.");
        assert.equal(await page.getByRole("button", { name: "Helpful", exact: true }).getAttribute("aria-pressed"), "false");
    }],
]);
server.close();
process.exitCode = ok ? 0 : 1;
