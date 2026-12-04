// Browser test: thin rules (Executive's double rules, Ledger's header line, Compact's title
// lines, Timeline's rail) stay visible at any size, from the editor down to a thumbnail.
import assert from "node:assert/strict";
import { bundle, serve, runChecks } from "../browser-kit.mjs";

const server = await serve(await bundle("tests/rules/harness.tsx"));
const checks = [];
for (const template of ["executive", "ledger", "compact", "timeline"]) {
    for (const width of [200, 800]) {
        checks.push([`${template} at ${width}px: every rule is at least one pixel`, async (page) => {
            await page.evaluate(([t, w]) => window.show(t, w), [template, width]);
            await page.waitForFunction(() => window.ruleSizes().length > 0, null, { timeout: 5000 });
            await page.waitForTimeout(300);
            const sizes = await page.evaluate(() => window.ruleSizes());
            const thin = sizes.filter((s) => s < 0.99);
            assert.deepEqual(thin, [], `${thin.length} of ${sizes.length} rules under a pixel: ${thin.slice(0,3)}`);
        }]);
    }
}
const ok = await runChecks(server.origin, checks);
server.close();
process.exit(ok ? 0 : 1);
