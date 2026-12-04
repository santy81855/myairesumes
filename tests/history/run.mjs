// Browser test: the version history dialog.
import assert from "node:assert/strict";
import { bundle, serve, runChecks } from "../browser-kit.mjs";

// Fake server actions, driven by window.history* settings.
const server = await serve(await bundle("tests/history/harness.tsx", {
    "@/features/editor/actions/versions": `
        const now = Date.now();
        export const listVersions = async () => window.historyList ?? { versions: [
            { id: "v3", createdAt: new Date(now - 5 * 60e3).toISOString(), template: "basic" },
            { id: "v2", createdAt: new Date(now - 26 * 3600e3).toISOString(), template: "sharp" },
            { id: "v1", createdAt: new Date(now - 27 * 3600e3).toISOString(), template: "basic" },
        ] };
        export const getVersion = async (id) => ({ information: window.versionInfo("Summary from version " + id, id === "v2" ? "sharp" : "basic") });
        export const restoreVersion = async (id) => { window.events.push("restore " + id); return window.restoreReply ?? { ok: true }; };
    `,
}));
const ok = await runChecks(server.origin, [
    ["versions are grouped by day, and selecting one previews it", async (page) => {
        await page.evaluate(() => window.start());
        const nav = page.getByRole("navigation", { name: "Versions" });
        await nav.waitFor();
        const days = await nav.locator("h3").allInnerTexts();
        assert.equal(days[0].toLowerCase(), "today");
        assert.equal(days.length, 2);
        const preview = page.getByTestId("version-preview");
        await preview.getByText("Summary from version v3").waitFor();
        await nav.getByRole("button").nth(1).click();
        await preview.getByText("Summary from version v2").waitFor();
        assert.equal(await nav.getByRole("button").nth(1).getAttribute("aria-current"), "true");
        if (process.env.SCREENSHOTS) { await page.waitForTimeout(500); await page.screenshot({ path: process.env.SCREENSHOTS + "/history.png" }); }
    }],
    ["restoring asks first, saves, restores on the server, then reloads", async (page) => {
        await page.evaluate(() => window.start());
        await page.getByTestId("version-preview").getByText("Summary from version v3").waitFor();
        await page.getByRole("navigation", { name: "Versions" }).getByRole("button").nth(2).click();
        await page.getByTestId("version-preview").getByText("Summary from version v1").waitFor();
        await page.getByRole("button", { name: "Restore this version" }).click();
        await page.getByText(/Your current version stays in history/).waitFor();
        await page.getByRole("button", { name: "Cancel" }).click();
        assert.deepEqual(await page.evaluate(() => window.events), []);
        await page.getByRole("button", { name: "Restore this version" }).click();
        await page.getByRole("button", { name: "Restore", exact: true }).click();
        await page.waitForFunction(() => window.events.includes("reload"));
        assert.deepEqual(await page.evaluate(() => window.events), ["save", "restore v1", "reload"]);
    }],
    ["a failed restore is explained and nothing reloads", async (page) => {
        await page.evaluate(() => { window.restoreReply = { error: "Couldn't restore that version. Please try again." }; window.start(); });
        await page.getByTestId("version-preview").getByText("Summary from version v3").waitFor();
        await page.getByRole("button", { name: "Restore this version" }).click();
        await page.getByRole("button", { name: "Restore", exact: true }).click();
        assert.match(await page.getByRole("alert").innerText(), /Couldn't restore/);
        assert.ok(!(await page.evaluate(() => window.events)).includes("reload"));
    }],
    ["empty and not-yet-available history are explained; Escape closes", async (page) => {
        await page.evaluate(() => { window.historyList = { versions: [] }; window.start(); });
        await page.getByText(/No earlier versions yet/).waitFor();
        await page.keyboard.press("Escape");
        assert.deepEqual(await page.evaluate(() => window.events), ["close"]);
        await page.evaluate(() => { window.historyList = { versions: [], unavailable: true }; });
        await page.reload();
        await page.evaluate(() => { window.historyList = { versions: [], unavailable: true }; window.start(); });
        await page.getByText(/being set up/).waitFor();
    }],
]);
server.close();
process.exitCode = ok ? 0 : 1;
