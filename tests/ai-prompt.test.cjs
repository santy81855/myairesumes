const assert = require("node:assert/strict");
const { test } = require("node:test");
const Module = require("node:module");
const path = require("node:path");
const { buildSync } = require("esbuild");

// Bundle a TS module from src/ (resolving the @/ alias) and load it as CommonJS.
function load(entry) {
    const { outputFiles } = buildSync({
        entryPoints: [entry], bundle: true, write: false, format: "cjs", platform: "node",
        alias: { "@": path.resolve("src") },
    });
    const mod = new Module(entry);
    mod._compile(outputFiles[0].text, path.resolve(entry));
    return mod.exports;
}

const { createAICompletionRequest } = load("src/features/editor/lib/ai.ts");
const { buildAIMessages, aiGenerationSettings } = load("src/features/editor/lib/aiPrompt.ts");
const { cleanAIOutput, readTextStream } = load("src/features/editor/lib/aiOutput.ts");

const information = {
    firstName: "Alex", lastName: "Chen", jobTitle: "Data Analyst", summary: "",
    experienceArray: [
        { company: "North Clinic", position: "Analyst", startDate: "2021-03-01", endDate: "Present",
          currentEmployer: true, summary: "", bullets: ["Automated weekly reporting."] },
        { company: "South Labs", position: "Analyst", startDate: "2018-01-01", endDate: "2021-02-01",
          currentEmployer: false, summary: "Supported lab reporting.", bullets: ["Cleaned survey data."] },
    ],
    educationArray: [{ schoolName: "Example University", degreeType: "B.S.", degreeField: "Statistics",
        startDate: "2014-09-01", endDate: "2018-05-01", currentEnrollment: false, gpa: "" }],
    projectArray: [{ name: "Clinic dashboard", summary: "Tracked wait times.", bullets: [] }],
    skillArray: ["SQL"], skillCategoryArray: [], languageArray: ["English", "Spanish"],
    interestArray: ["Cycling"],
};
const context = { documentType: "resume", information, basicInfo: {}, job: null };
const request = (overrides) => createAICompletionRequest({
    documentId: "doc", promptId: "experienceBullet", operation: "generate", desiredWords: 20,
    positionTitle: "Analyst", existingItems: [], ...overrides,
});
const userMessage = (req) => buildAIMessages(req, context)[1].content;
const block = (content, tag) => JSON.parse(content.split(`<${tag}>`)[1].split(`</${tag}>`)[0]);

test("candidate context keeps dates, current flags, languages and interests", () => {
    const candidate = block(userMessage(request({})), "candidate_context");
    assert.equal(candidate.experience[0].startDate, "2021-03-01");
    assert.equal(candidate.experience[0].endDate, "Present");
    assert.equal(candidate.experience[0].current, true);
    assert.equal(candidate.education[0].endDate, "2018-05-01");
    assert.deepEqual(candidate.languages, ["English", "Spanish"]);
    assert.deepEqual(candidate.interests, ["Cycling"]);
});

test("missing values are omitted rather than serialized as null or undefined", () => {
    const content = userMessage(request({}));
    assert.doesNotMatch(content, /undefined/);
    const candidate = block(content, "candidate_context");
    assert.equal("summary" in candidate.experience[0], false);
    assert.equal("gpa" in candidate.education[0], false);
    assert.equal("existingSummary" in candidate, false);
});

test("a selected item sent by the editor identifies the role, including unsaved bullets", () => {
    const selectedItem = { company: "South Labs", position: "Analyst", startDate: "2018-01-01",
        endDate: "2021-02-01", bullets: ["Cleaned survey data.", "Draft bullet not saved yet."] };
    const field = block(userMessage(request({ selectedItem })), "field_context");
    assert.equal(field.selectedItem.company, "South Labs");
    assert.deepEqual(field.selectedItem.bullets, ["Cleaned survey data.", "Draft bullet not saved yet."]);
});

test("without a selected item the role is matched by position title in the saved document", () => {
    const field = block(userMessage(request({ positionTitle: "Analyst" })), "field_context");
    assert.equal(field.selectedItem.company, "North Clinic");
});

test("project prompts use the selected project", () => {
    const field = block(userMessage(request({ promptId: "projectSummary",
        selectedItem: { name: "Clinic dashboard", summary: "Tracked wait times." } })), "field_context");
    assert.equal(field.selectedItem.name, "Clinic dashboard");
});

test("selected items are sanitized", () => {
    const item = request({ selectedItem: { company: " North ", current: true, bullets: ["a", 5, "b"],
        extra: "drop me", summary: "x".repeat(5000) } }).selectedItem;
    assert.deepEqual(Object.keys(item).sort(), ["bullets", "company", "current", "summary"]);
    assert.equal(item.company, "North");
    assert.deepEqual(item.bullets, ["a", "b"]);
    assert.equal(item.summary.length, 1200);
    assert.equal(request({ selectedItem: "nope" }).selectedItem, undefined);
    assert.equal(request({}).selectedItem, undefined);
});

test("system prompt uses posting terminology for supported skills instead of forbidding it", () => {
    const system = buildAIMessages(request({}), context)[0].content;
    assert.doesNotMatch(system, /wording copied from the job posting/);
    assert.match(system, /posting's (wording|terminology)/);
});

test("generation settings are tuned per field", () => {
    const skill = aiGenerationSettings("skills");
    const bullet = aiGenerationSettings("experienceBullet");
    const body = aiGenerationSettings("body");
    assert.ok(skill.temperature <= 0.4 && skill.maxTokens <= 24);
    assert.ok(bullet.maxTokens >= 60 && bullet.maxTokens <= 120);
    assert.ok(body.maxTokens >= 700 && body.temperature > bullet.temperature);
});

test("cleanAIOutput strips wrappers, list markers, markdown and preambles", () => {
    const cases = [
        ["experienceBullet", '"Automated weekly reports."', "Automated weekly reports."],
        ["experienceBullet", "“Automated weekly reports.”", "Automated weekly reports."],
        ["experienceBullet", "• Automated weekly reports.", "Automated weekly reports."],
        ["experienceBullet", "- Automated **weekly** reports.", "Automated weekly reports."],
        ["experienceBullet", "1. Automated weekly reports.", "Automated weekly reports."],
        ["summary", "Here is a summary:\nAnalyst with six years of experience.", "Analyst with six years of experience."],
        ["skills", "SQL.\nPython", "SQL"],
        ["skills", "* __Tableau__", "Tableau"],
        ["skillCategory", '"Data Tools"', "Data Tools"],
        ["summary", "  Analyst with -3 years.  ", "Analyst with -3 years."],
        ["body", "First paragraph.\n\nSecond paragraph.", "First paragraph.\n\nSecond paragraph."],
    ];
    for (const [promptId, input, expected] of cases) {
        assert.equal(cleanAIOutput(promptId, input), expected, `${promptId}: ${JSON.stringify(input)}`);
    }
});

test("readTextStream decodes a multi-byte character split across chunks", async () => {
    const bytes = new TextEncoder().encode("Café – résumé");
    const split = bytes.indexOf(0xc3) + 1;
    const chunks = [bytes.slice(0, split), bytes.slice(split)];
    const reader = { read: async () => chunks.length ? { done: false, value: chunks.shift() } : { done: true } };
    let text = "";
    const full = await readTextStream(reader, (piece) => { text += piece; });
    assert.equal(text, "Café – résumé");
    assert.equal(full, text);
});

test("prompts forbid invented outcomes and benefit clauses", () => {
    const system = buildAIMessages(request({}), context)[0].content;
    assert.match(system, /outcome, benefit, or purpose/i);
    const bullet = userMessage(request({}));
    assert.match(bullet, /end with what was done/i);
    const body = userMessage(request({ promptId: "body", desiredWords: 250 }));
    assert.match(body, /effect of the candidate's work/i);
});
