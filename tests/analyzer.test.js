import test from "node:test";
import assert from "node:assert/strict";
import { analyzeResume } from "../server/src/analyzer.js";

test("matches listed skills and retrieves supporting resume evidence", () => {
  const result = analyzeResume({
    resumeText: "Built React dashboards with JavaScript and SQL. Improved reporting speed by 30%.",
    jobDescription: "We need React and SQL experience. The engineer will build dashboards and reporting tools.",
  });

  assert.deepEqual(result.strengths, ["React", "SQL"]);
  assert.deepEqual(result.gaps, []);
  assert.equal(result.score, 100);
  assert.ok(result.skills.find((skill) => skill.name === "SQL").evidence);
  assert.ok(result.evidence.some((item) => item.matches[0]?.text.includes("React dashboards")));
});

test("reports missing role skills and handles descriptions without known skills", () => {
  const result = analyzeResume({
    resumeText: "Managed customer projects and coordinated delivery across several teams.",
    jobDescription: "Seeking Python and AWS expertise to build reliable cloud services.",
  });
  assert.deepEqual(result.strengths, []);
  assert.deepEqual(result.gaps, ["Python", "AWS"]);
  assert.ok(result.recommendations[0].includes("Python, AWS"));

  const noSkills = analyzeResume({
    resumeText: "Led a team through a difficult customer migration.",
    jobDescription: "Seeking a thoughtful professional to support our growing customer success team.",
  });
  assert.equal(noSkills.score, 35);
  assert.match(noSkills.summary, /No known skills/);
});

test("bounds retrieval work for documents with many short sentences", () => {
  const text = Array.from({ length: 500 }, (_, index) => `Requirement ${index}.`).join(" ");
  const result = analyzeResume({ resumeText: text, jobDescription: text });
  assert.ok(result.evidence.length <= 200);
  assert.equal(result.score, 35);
});
