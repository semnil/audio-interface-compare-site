// tests/entrypoint-guard.test.js
// Checks the entrypoint guard of build.js
// Confirms that build() does not run automatically when imported from tests,
// and states the known compatibility constraint on Windows.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const BUILD_SRC = join(ROOT, "src", "build.js");

describe("build.js: entrypoint guard", () => {
  test("a guard comparing import.meta.url with pathToFileURL(process.argv[1]).href exists", () => {
    const src = readFileSync(BUILD_SRC, "utf8");
    assert.ok(/import\.meta\.url\s*===\s*pathToFileURL\(\s*process\.argv\[1\]\s*\)\.href/.test(src),
      "the pathToFileURL-based entrypoint guard does not exist in src/build.js");
  });

  test("the build() call is inside the guard and does not appear at the top level", () => {
    const src = readFileSync(BUILD_SRC, "utf8");
    // A guard statement always exists before the build() call
    const buildCallIdx = src.indexOf("build();");
    assert.ok(buildCallIdx > 0, "build() call not found");
    // The guard statement is right before the build() call
    const snippetBefore = src.slice(Math.max(0, buildCallIdx - 200), buildCallIdx);
    assert.ok(/if\s*\([^)]*import\.meta\.url/.test(snippetBefore),
      `no guard statement right before the build() call: ${snippetBefore}`);
  });

  test("importing build.js from another script only obtains the exports and does not run the build", (t) => {
    // build() is async: import() returns before it finishes, so neither the time nor the return of the import shows
    // that it started. A child process exits only after a started build is over, and then its output is there to see.
    const dir = mkdtempSync(join(tmpdir(), "entrypoint-guard-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const script = join(dir, "importer.mjs");
    writeFileSync(script, `import * as mod from ${JSON.stringify(pathToFileURL(BUILD_SRC).href)};
console.log(typeof mod._slugify, typeof mod._escapeHtml, typeof mod._diffClass, Array.isArray(mod.COLUMNS));
`);
    const dist = join(dir, "dist");
    // The timeout only ends a child that hangs
    const run = spawnSync(process.execPath, [script], { env: { ...process.env, DIST_DIR: dist }, encoding: "utf8", timeout: 120_000 });
    assert.equal(run.error, undefined, `the importing script did not finish: ${run.error}`);
    assert.equal(run.status, 0, run.stderr);
    assert.equal(run.stdout, "function function function true\n", "the output is not just the line about the exports: an export is missing or a build ran");
    assert.equal(existsSync(dist), false, "the import wrote the build output");
  });

  test("Windows compatibility: uses pathToFileURL to normalize a backslash-style argv[1]", () => {
    // Official Node.js idiom: url.pathToFileURL(process.argv[1]).href === import.meta.url
    // With the old implementation's `file://${process.argv[1]}` string concatenation, on Windows
    //   process.argv[1]: C:\\path\\to\\build.js
    //   `file://${...}`: file://C:\\path\\to\\build.js
    //   import.meta.url: file:///C:/path/to/build.js
    // did not match, so build() did not start even when run directly.
    // The current implementation converts it to a URL with pathToFileURL before comparing, so it works on Windows too.
    const src = readFileSync(BUILD_SRC, "utf8");
    assert.ok(/pathToFileURL/.test(src),
      "the guard does not use pathToFileURL (required for Windows compatibility)");
    // The old string concatenation `file://${process.argv[1]}` does not remain
    assert.equal(/`file:\/\/\$\{process\.argv\[1\]\}`/.test(src), false,
      "the old file:// string concatenation remains (misjudges on Windows)");
  });
});
