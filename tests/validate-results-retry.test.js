// tests/validate-results-retry.test.js
// Runs a copy of tools/verify/validate-results.js against fixture results and checks that --retry-failed and
// --include-partial send back to the agents only the rows no site refused: a result whose notes carry "refused by the site",
// whose attempts end in HTTP 403 / 429, a challenge or a CAPTCHA, or that the check in the operator's Chrome read, stays the
// current result, while a timeout or a 404 is retired as before
import { test, describe, after } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, copyFileSync, writeFileSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const bases = [];

const result = (brand, model, fetch_status, attempts, notes = "") => ({
  brand,
  model,
  fetch_status,
  attempts,
  sources: [],
  mismatches: [],
  not_stated: [],
  missing_in_xlsx: [],
  notes,
});

// idx → result. The rows are the Brand + Model of each result, so every result is valid
const FIXTURES = [
  result("A", "Marker", "failed", ["WebFetch: https://a.example/p → HTTP 403"], "refused by the site; left for the check in the operator's Chrome"),
  result("B", "OldRateLimit", "failed", ["WebFetch: https://b.example/p → timeout", "curl: https://b.example/p → 429 Too Many Requests"]),
  result("C", "OldChallenge", "partial", ["curl: https://c.example/p → Cloudflare 'Just a moment' challenge page", "curl: https://c.example/manual.pdf → 200"]),
  result("D", "Timeout", "failed", ["WebFetch: https://d.example/p → timeout", "curl: https://d.example/p → timeout after 30 s"], "timed out"),
  result("E", "NotFound", "partial", ["WebFetch: https://e.example/item-403/ → 200", "curl: https://e.example/specs → 404"], "few specs"),
  result("F", "ChromeNotPassed", "failed", ["WebFetch: https://f.example/p → HTTP 403", "Chrome (operator's browser, Claude in Chrome): https://f.example/p → CAPTCHA shown, the operator did not pass it"]),
  result("G", "Fine", "ok", ["WebFetch: https://g.example/p → 200"]),
  result("H", "ChromeRead", "partial", ["Chrome (operator's browser, Claude in Chrome): https://h.example/p → OK, product page (feature text only)"]),
];

function runValidate(args) {
  mkdirSync(join(ROOT, "work"), { recursive: true });
  const base = mkdtempSync(join(ROOT, "work", "test-validate-retry-"));
  bases.push(base);
  const verifyDir = join(base, "tools", "verify");
  const work = join(verifyDir, "work");
  mkdirSync(join(work, "results"), { recursive: true });
  for (const f of ["validate-results.js", "lib.js"]) copyFileSync(join(ROOT, "tools", "verify", f), join(verifyDir, f));
  writeFileSync(join(work, "rows-full.json"), JSON.stringify(FIXTURES.map((r) => ({ Brand: r.brand, Model: r.model }))));
  FIXTURES.forEach((r, idx) => writeFileSync(join(work, "results", `product-${String(idx).padStart(3, "0")}.json`), JSON.stringify(r)));
  const output = execFileSync(process.execPath, [join(verifyDir, "validate-results.js"), ...args], { cwd: base, encoding: "utf8" });
  const state = JSON.parse(readFileSync(join(work, "state.json"), "utf8"));
  const idsIn = (sub) => readdirSync(join(work, sub)).map((f) => Number(f.match(/^product-(\d+)\.json/)[1])).sort((a, b) => a - b);
  return { output, state, idsIn };
}

after(() => {
  for (const b of bases) rmSync(b, { recursive: true, force: true });
});

describe("validate-results: retrying leaves the rows a site refused", () => {
  test("--retry-failed --include-partial retires only the timeout and the 404, and keeps the refused and Chrome-read rows", () => {
    const { output, state, idsIn } = runValidate(["--retry-failed", "--include-partial"]);
    assert.deepEqual(state.nextIds, [3, 4]);
    assert.deepEqual([...state.retiredIds].sort((a, b) => a - b), [3, 4]);
    assert.deepEqual([...state.refusedKept].sort((a, b) => a - b), [0, 1, 2, 5, 7]);
    assert.deepEqual(idsIn("results"), [0, 1, 2, 5, 6, 7]);
    assert.deepEqual(idsIn("results-retired"), [3, 4]);
    assert.match(output, /kept, a site refused them \(checked, or to be checked, in the operator's Chrome\): \[/);
  });

  test("--retry-failed alone leaves every partial, refused or not", () => {
    const { state } = runValidate(["--retry-failed"]);
    assert.deepEqual(state.nextIds, [3]);
    assert.deepEqual([...state.refusedKept].sort((a, b) => a - b), [0, 1, 5]);
  });

  test("without a retry flag nothing is retired and nothing is listed as kept", () => {
    const { state, idsIn } = runValidate([]);
    assert.deepEqual(state.nextIds, []);
    assert.deepEqual(state.retiredIds, []);
    assert.deepEqual(state.refusedKept, []);
    assert.deepEqual(idsIn("results"), [0, 1, 2, 3, 4, 5, 6, 7]);
  });
});
