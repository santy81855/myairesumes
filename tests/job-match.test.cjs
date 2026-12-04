const assert = require("node:assert/strict");
const { test } = require("node:test");
const { load } = require("./helpers/load.cjs");
const { extractKeywords, matchJob, resumeText } = load("src/features/editor/lib/jobMatch.ts");

const posting = `Senior Frontend Engineer
We are looking for an engineer with strong experience in React and TypeScript.
You will build accessible user interfaces with React, write unit tests, and work with GraphQL APIs.
Requirements: 5+ years of experience, React, TypeScript, GraphQL, Node.js, CI/CD, accessibility.
Nice to have: C++, AWS, design systems. Excellent communication skills and the ability to work in a team.`;

test("keywords are the posting's skills, not filler words", () => {
    const words = extractKeywords(posting).map((k) => k.term);
    for (const k of ["react", "typescript", "graphql", "node.js", "ci/cd", "c++", "aws", "accessibility"]) assert.ok(words.includes(k), k);
    for (const k of ["we", "looking", "experience", "years", "strong", "ability", "team", "will", "excellent", "requirements"]) assert.ok(!words.includes(k), k);
    assert.equal(words[0], "react", "the most repeated skill ranks first");
    assert.ok(words.includes("design systems"), "repeated or listed phrases are kept as phrases");
});

test("keywords are unique and limited", () => {
    const words = extractKeywords(posting).map((k) => k.term);
    assert.equal(new Set(words).size, words.length);
    assert.ok(words.length <= 25);
    assert.deepEqual(extractKeywords(""), []);
});

const information = {
    summary: "Frontend engineer building accessible interfaces in React.",
    experienceArray: [{ position: "Engineer", company: "Acme", summary: "", bullets: ["Built React and TypeScript apps", "Wrote unit tests", "Set up CI/CD pipelines"] }],
    skillArray: ["Node.js", "GraphQL"],
    projectArray: [{ name: "Site", bullets: ["Hosted on AWS"] }],
    firstName: "Ann",
    style: { textColor: "#123456" },
};

test("resume text covers every section but not style settings", () => {
    const text = resumeText(information);
    assert.ok(text.includes("Hosted on AWS") && text.includes("GraphQL") && text.includes("Wrote unit tests"));
    assert.ok(!text.includes("#123456"));
});

test("the score is the weighted share of keywords found in the resume", () => {
    const result = matchJob(posting, information);
    assert.ok(result.matched.includes("react") && result.matched.includes("ci/cd") && result.matched.includes("aws"));
    assert.ok(result.missing.includes("c++") && result.missing.includes("design systems"));
    assert.ok(!result.matched.includes("c++"), "c++ is not matched by a plain 'c'");
    assert.ok(result.score > 50 && result.score < 100, String(result.score));
    assert.equal(result.matched.length + result.missing.length, result.total);
});

test("word forms match (accessible ~ accessibility is not forced, but tests ~ test is)", () => {
    const r = matchJob("Experience writing tests and managing releases. Tests, tests.", { summary: "I wrote a test suite and managed releases." });
    assert.ok(r.matched.includes("tests"));
    assert.ok(r.matched.includes("releases"));
});

test("adding a missing skill raises the score", () => {
    const before = matchJob(posting, information).score;
    const after = matchJob(posting, { ...information, skillArray: [...information.skillArray, "C++", "Design systems"] }).score;
    assert.ok(after > before);
});

test("no posting means no score", () => {
    assert.deepEqual(matchJob("   ", information), { score: null, matched: [], missing: [], total: 0 });
});

test("the stored job description and job title are not resume content", () => {
    const r = matchJob("Kubernetes, Terraform", { summary: "React developer", jobDescription: "Kubernetes, Terraform", jobTitle: "Terraform engineer", companyName: "Kubernetes Inc" });
    assert.deepEqual(r.matched, []);
    assert.equal(r.score, 0);
});
