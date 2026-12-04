// Browser test: the editor's Save button always answers.
import assert from "node:assert/strict";
import { bundle, serve, runChecks } from "../browser-kit.mjs";

const server = await serve(await bundle("tests/save-button/harness.tsx"));
const start = (page, reply, delay) => page.evaluate(([reply, delay]) => { window.reply = reply; window.delay = delay; window.start(); }, [reply, delay]);
const ok = await runChecks(server.origin, [
    ["saving shows Saving…, then Saved", async (page) => {
        await start(page, { state: "saved" }, 600);
        const button = page.getByRole("button", { name: /save/i });
        await button.click();
        await page.getByRole("button", { name: "Saving…" }).waitFor({ timeout: 1000 });
        assert.equal(await page.getByRole("button", { name: "Saving…" }).isDisabled(), true);
        await page.getByRole("button", { name: "Saved" }).waitFor({ timeout: 3000 });
        await page.getByRole("button", { name: "Save" }).waitFor({ timeout: 5000 });
    }],
    ["with nothing new to save it still confirms", async (page) => {
        await start(page, { state: "saved" }, 0);
        await page.getByRole("button", { name: "Save" }).click();
        await page.getByRole("button", { name: "Saved" }).waitFor({ timeout: 2000 });
    }],
    ["clicking again while saving saves once", async (page) => {
        await start(page, { state: "saved" }, 500);
        await page.getByRole("button", { name: "Save" }).click();
        await page.getByRole("button", { name: "Saving…" }).click({ force: true }).catch(() => {});
        await page.getByRole("button", { name: "Saved" }).waitFor({ timeout: 3000 });
        assert.equal(await page.evaluate(() => window.calls), 1);
    }],
    ["a failed save says why", async (page) => {
        await start(page, { state: "error", message: "Network error" }, 0);
        await page.getByRole("button", { name: "Save" }).click();
        await page.getByText(/Couldn't save: Network error/).waitFor({ timeout: 2000 });
        await page.getByRole("button", { name: "Save" }).waitFor();
    }],
    ["a conflict points to the choice in the banner", async (page) => {
        await start(page, { state: "conflict", message: "This document was changed somewhere else." }, 0);
        await page.getByRole("button", { name: "Save" }).click();
        await page.getByText(/changed somewhere else.*choose which version/i).waitFor({ timeout: 2000 });
    }],
]);
server.close();
process.exit(ok ? 0 : 1);
