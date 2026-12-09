import test from "node:test";
import assert from "node:assert/strict";
import { analyzeResume } from "../server/src/analyzer.js";
import { generateInsights } from "../server/src/generator.js";

const result = analyzeResume({
  resumeText: "Built React dashboards. Internal note: private project details.",
  jobDescription: "Seeking React experience to build dashboards.",
});

test("keeps local feedback when no AI provider is configured", async () => {
  assert.equal(await generateInsights(result, { apiKey: "" }), result);
});

test("generates feedback only from retrieved evidence and preserves the match score", async () => {
  let payload;
  const generated = await generateInsights(result, {
    apiKey: "test-key",
    fetchImpl: async (_url, options) => {
      payload = JSON.parse(options.body);
      return {
        ok: true,
        json: async () => ({
          choices: [{ message: { content: JSON.stringify({
            summary: "React is a listed strength.",
            recommendations: ["Add specific project outcomes."],
          }) } }],
        }),
      };
    },
  });

  assert.equal(generated.score, result.score);
  assert.equal(generated.summary, "React is a listed strength.");
  assert.ok(payload.messages[1].content.includes("Built React dashboards."));
  assert.ok(!payload.messages[1].content.includes("private project details"));
});
