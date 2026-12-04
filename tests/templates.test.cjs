const assert = require("node:assert/strict");
const { test } = require("node:test");
const { load } = require("./helpers/load.cjs");
const { isFreeTemplate, canUseTemplate } = load("src/features/editor/lib/templateAccess.ts");
const { ledgerLabelWidth, timelineColumns } = load("src/features/editor/lib/templateLayout.ts");

test("Compact is free; Ledger, Timeline and Executive are premium", () => {
    // The template menu passes display names, the save action passes keys.
    for (const t of ["compact", "Compact"]) assert.equal(isFreeTemplate(t), true);
    for (const t of ["ledger", "timeline", "executive", "Ledger", "Timeline", "Executive"]) assert.equal(isFreeTemplate(t), false);
    assert.equal(canUseTemplate("free", "compact", "basic"), true);
    assert.equal(canUseTemplate("free", "executive", "basic"), false);
    assert.equal(canUseTemplate("free", "executive", "executive"), true, "a downgraded user keeps the template they have");
    assert.equal(canUseTemplate("pro", "timeline", "basic"), true);
});

test("Ledger's label column scales with the margin and leaves most of the width for content", () => {
    const narrow = ledgerLabelWidth({ information: { style: { baseMarginSize: 30 } } });
    const wide = ledgerLabelWidth({ information: { style: { baseMarginSize: 10 } } });
    assert.ok(wide > narrow);
    assert.ok(wide < (610 - 20) * 0.3);
});

test("Timeline's date column grows with the font size", () => {
    assert.ok(timelineColumns(12).date > timelineColumns(9).date);
    assert.ok(timelineColumns(12).rail > 0);
});
