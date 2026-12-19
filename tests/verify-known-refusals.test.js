// tests/verify-known-refusals.test.js
// Runs tools/verify/workflow.js and tools/verify/recheck-workflow.js (scripts for Claude Code's Workflow tool) under node,
// with a stand-in agent that keeps the prompt it is given, and checks the hosts the prompts tell the agents to send no
// request: both scripts list the same hosts, in the same sentence, sorted and without a domain or host a listed domain
// already covers, and neither runs curl so that it follows a redirect to one of them by itself
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

// The Workflow tool runs a script's body in an async context with these hooks; meta is a plain object here
async function promptOf(file) {
  const src = readFileSync(join(ROOT, "tools", "verify", file), "utf8").replace(/^export const meta/m, "const meta");
  const prompts = [];
  const parallel = (thunks) => Promise.all(thunks.map((t) => t()));
  const run = new AsyncFunction("args", "agent", "parallel", "log", "phase", src);
  await run({ workDir: "/nonexistent", ids: [0], concurrency: 1 }, async (p) => (prompts.push(p), null), parallel, () => {}, () => {});
  assert.equal(prompts.length, 1);
  return prompts[0];
}

const SENTENCE = /Known refusals: [^:]+: (.+) \(each with any subdomain\), and (.+)\. Send no request to them by any method, also as the target of a redirect: [^.]+\. When a page you need is on one of them, record it in attempts as "not fetched \(refused in an earlier run\): <URL>"/;
const split = (s) => s.split(/, | and /);

async function listsOf(file) {
  const m = (await promptOf(file)).match(SENTENCE);
  assert.ok(m, `${file}: the prompt has no known refusals sentence`);
  return { sentence: m[0], domains: split(m[1]), hosts: split(m[2]) };
}

test("workflow.js and recheck-workflow.js tell the agents the same refused hosts", async () => {
  const stage1 = await listsOf("workflow.js");
  const stage2 = await listsOf("recheck-workflow.js");
  assert.equal(stage2.sentence, stage1.sentence);
});

test("the refused domains and hosts are sorted host names, and none is under a listed domain", async () => {
  const { domains, hosts } = await listsOf("workflow.js");
  for (const [name, list] of [["domains", domains], ["hosts", hosts]]) {
    assert.deepEqual(list, [...new Set(list)].sort(), `${name} are not sorted or have a duplicate`);
    for (const h of list) assert.match(h, /^[a-z0-9-]+(\.[a-z0-9-]+)+$/, `${name}: ${h} is not a host name`);
  }
  for (const h of [...domains, ...hosts]) {
    const d = domains.find((x) => h.endsWith("." + x));
    assert.equal(d, undefined, `${h} is already covered by the domain ${d}`);
  }
  for (const h of hosts) assert.ok(!domains.includes(h), `${h} is listed both as a domain and as a host`);
});

// curl -L (or --location) sends a request to a redirect target before the agent can check its host
const CURL_FOLLOWS = /\bcurl\s+(?:-\S+\s+)*(?:-[A-Za-z]*L\b|--location\b)/;

test("neither prompt runs curl so that it follows a redirect by itself", async () => {
  for (const file of ["workflow.js", "recheck-workflow.js"]) {
    const prompt = await promptOf(file);
    assert.doesNotMatch(prompt, CURL_FOLLOWS, `${file}: a curl command follows redirects`);
    assert.match(prompt, /b\. Bash: curl -s --compressed --max-time 30 -w "\\nHTTP %\{http_code\} %\{redirect_url\}\\n" <URL>/, `${file}: step b is not the curl command that prints the redirect target`);
  }
});
