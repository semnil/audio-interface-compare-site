// tests/verify-workflow-errors.test.js
// Runs tools/verify/workflow.js and tools/verify/recheck-workflow.js (scripts for Claude Code's Workflow tool) under node,
// with stand-ins for the tool's hooks. Checks PDF staging paths and what a run reports about failed agents: the message an agent()
// threw, and the cause the circuit breaker names when it cuts off the items not yet started
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

// The Workflow tool runs a script's body in an async context with these hooks; meta is a plain object here
async function runWorkflow(file, args, agent) {
  const src = readFileSync(join(ROOT, "tools", "verify", file), "utf8").replace(/^export const meta/m, "const meta");
  const logs = [];
  const parallel = (thunks) => Promise.all(thunks.map((t) => t()));
  const run = new AsyncFunction("args", "agent", "parallel", "log", "phase", src);
  const result = await run(args, agent, parallel, (m) => logs.push(m), () => {});
  return { result, logs };
}

const SCRIPTS = [
  { file: "workflow.js", ok: { brand: "A", model: "B", fetch_status: "ok", mismatches: [], notes: "" } },
  { file: "recheck-workflow.js", ok: { brand: "A", model: "B", fetch_status: "ok", verdicts: [], notes: "" } },
];
const ARGS = { workDir: "/nonexistent", ids: [0, 1, 2, 3, 4, 5, 6, 7], concurrency: 1, maxConsecFail: 5 };
const cutOffLog = (logs) => logs.find((m) => m.startsWith("Cutting off"));

test("verification and recheck assign separate PDF directories per product in this worktree", async () => {
  const args = { workDir: "/example/linked tree/verify/work", ids: [7, 105], concurrency: 1 };
  for (const { file, ok } of SCRIPTS) {
    const stage = file === "workflow.js" ? "verify" : "recheck";
    const prompts = [];
    await runWorkflow(file, args, async (prompt) => {
      prompts.push(prompt);
      return ok;
    });
    assert.equal(prompts.length, 2);
    for (const [index, id] of ["007", "105"].entries()) {
      assert.ok(prompts[index].includes(`${args.workDir}/pdf-inbox/${stage}/product-${id}/`), file);
    }
  }
});

for (const { file, ok } of SCRIPTS) {
  describe(`${file}: failed agents`, () => {
    test("keeps the message of an error agent() threw and names it when the run is cut off", async () => {
      const { result, logs } = await runWorkflow(file, ARGS, async () => {
        throw new Error("token budget reached");
      });
      assert.equal(result.aborted, true);
      assert.deepEqual(result.agentFailed, [0, 1, 2, 3, 4]);
      assert.deepEqual(result.agentErrors, [0, 1, 2, 3, 4].map((idx) => ({ idx, error: "token budget reached" })));
      assert.match(cutOffLog(logs), /Last failure: token budget reached$/);
    });

    test("an agent that returned null adds no error and is named as such", async () => {
      const { result, logs } = await runWorkflow(file, ARGS, async () => null);
      assert.deepEqual(result.agentFailed, [0, 1, 2, 3, 4]);
      assert.deepEqual(result.agentErrors, []);
      assert.match(cutOffLog(logs), /Last failure: agent returned null/);
    });

    test("the cut-off names the last failure, not an earlier thrown one", async () => {
      let calls = 0;
      const { result, logs } = await runWorkflow(file, ARGS, async () => {
        if (calls++ === 0) throw new Error("first call failed");
        return null;
      });
      assert.deepEqual(result.agentErrors, [{ idx: 0, error: "first call failed" }]);
      assert.match(cutOffLog(logs), /Last failure: agent returned null/);
    });

    test("an input file the agent could not read is named as the cause", async () => {
      const { result, logs } = await runWorkflow(file, ARGS, async () => ({ ...ok, brand: "", model: "", fetch_status: "failed", notes: "input file missing" }));
      assert.deepEqual(result.inputMissing, [0, 1, 2, 3, 4]);
      assert.deepEqual(result.agentErrors, []);
      assert.match(cutOffLog(logs), /Last failure: input file missing$/);
    });

    test("a success between failures resets the count, so no run is cut off", async () => {
      let calls = 0;
      const { result, logs } = await runWorkflow(file, ARGS, async () => {
        if (calls++ % 2 === 0) throw new Error("every other call fails");
        return ok;
      });
      assert.equal(result.aborted, false);
      assert.equal(result.attempted, 8);
      assert.equal(result.agentErrors.length, 4);
      assert.equal(cutOffLog(logs), undefined);
    });
  });
}
