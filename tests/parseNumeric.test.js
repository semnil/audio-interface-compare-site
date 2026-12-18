// tests/parseNumeric.test.js
// Boundary tests for range-string parsing in build.js parseNumeric / diffClass
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { _diffClass as diffClass } from "../src/build.js";

describe("parseNumeric: range string boundaries (via diffClass:gainRange)", () => {
  test("range string '0-65' is treated as its mean 32.5", () => {
    // '+5 to +60' has the same mean, and '0 to +66' (mean 33) is higher
    assert.deepEqual(diffClass("gainRange", "0-65", "+5 to +60"), ["", ""]);
    assert.deepEqual(diffClass("gainRange", "0-65", "0 to +66"), ["", " highlight"]);
  });

  test("range string '0-75' is treated as its mean 37.5", () => {
    assert.deepEqual(diffClass("gainRange", "0-75", "+10 to +65"), ["", ""]);
    assert.deepEqual(diffClass("gainRange", "0-75", "0 to +76"), ["", " highlight"]);
  });

  test("ASCII hyphen '-' is recognized as a range (U+002D)", () => {
    // '60-65' (mean 62.5) vs '0 to +60' (mean 30) -> A highlighted
    assert.deepEqual(diffClass("gainRange", "60-65", "0 to +60"), [" highlight", ""]);
  });

  test("en-dash U+2013 is recognized as a range", () => {
    // '0\u201365' (mean 32.5) vs '0 to +66' (mean 33) -> B highlighted
    assert.deepEqual(diffClass("gainRange", "0\u201365", "0 to +66"), ["", " highlight"]);
  });

  test("range string with surrounding spaces is recognized ('0 - 65')", () => {
    // '0 - 65' (mean 32.5) vs '0 to +66' (mean 33) -> B highlighted
    assert.deepEqual(diffClass("gainRange", "0 - 65", "0 to +66"), ["", " highlight"]);
  });

  test("decimal range '0-66.5' is treated as its mean 33.25", () => {
    // '0-66.5' (mean 33.25) lies between '0 to +66' (mean 33) and '0 to +67' (mean 33.5)
    assert.deepEqual(diffClass("gainRange", "0-66.5", "0 to +66"), [" highlight", ""]);
    assert.deepEqual(diffClass("gainRange", "0-66.5", "0 to +67"), ["", " highlight"]);
  });

  test("range with non-zero lower bound '10-65' is treated as its mean 37.5", () => {
    // '10-65' (mean 37.5) vs '0 to +60' (mean 30) -> A highlighted
    assert.deepEqual(diffClass("gainRange", "10-65", "0 to +60"), [" highlight", ""]);
  });

  test("standalone negative value '-18' is treated as the number -18", () => {
    assert.deepEqual(diffClass("gainRange", "-18", 0), ["", " highlight"]);
  });

  test("negative range '-18-65' is treated as its mean 23.5", () => {
    // '0 to +47' has the same mean, and '0 to +48' (mean 24) is higher
    assert.deepEqual(diffClass("gainRange", "-18-65", "0 to +47"), ["", ""]);
    assert.deepEqual(diffClass("gainRange", "-18-65", "0 to +48"), ["", " highlight"]);
  });

  test("canonical form '-18 to +70' is treated as its mean 26", () => {
    // '0 to +52' has the same mean, and '0 to +60' (mean 30) is higher
    assert.deepEqual(diffClass("gainRange", "-18 to +70", "0 to +52"), ["", ""]);
    assert.deepEqual(diffClass("gainRange", "-18 to +70", "0 to +60"), ["", " highlight"]);
  });

  test("canonical form '+10 to +65' is treated as its mean 37.5", () => {
    // '+10 to +65' (mean 37.5) vs '0 to +60' (mean 30) -> A highlighted
    assert.deepEqual(diffClass("gainRange", "+10 to +65", "0 to +60"), [" highlight", ""]);
  });

  test("canonical form '0 to +60' is treated as its mean 30", () => {
    // '-10 to +70' has the same mean, and '+10 to +65' (mean 37.5) is higher
    assert.deepEqual(diffClass("gainRange", "0 to +60", "-10 to +70"), ["", ""]);
    assert.deepEqual(diffClass("gainRange", "0 to +60", "+10 to +65"), ["", " highlight"]);
  });

  test("mixed-case 'to' in '0 To +60' is also recognized", () => {
    assert.deepEqual(diffClass("gainRange", "0 To +60", "+10 to +65"), ["", " highlight"]);
  });

  test("whitespace-only strings are NaN on both sides -> empty array", () => {
    assert.deepEqual(diffClass("gainRange", "   ", "   "), ["", ""]);
  });

  test("non-numeric string 'N/A' vs number -> one side is NaN, so no comparison", () => {
    assert.deepEqual(diffClass("gainRange", "N/A", 65), ["", ""]);
  });
});

describe("diffClass: sampleRate/bitDepth boundaries", () => {
  test("sampleRate 44.1 vs 48 -> the higher one (B) is highlighted", () => {
    assert.deepEqual(diffClass("sampleRate", 44.1, 48), ["", " highlight"]);
  });

  test("sampleRate 192 vs 384 -> the higher one (B) is highlighted", () => {
    assert.deepEqual(diffClass("sampleRate", 192, 384), ["", " highlight"]);
  });

  test("bitDepth 16 vs 24 -> B highlighted", () => {
    assert.deepEqual(diffClass("bitDepth", 16, 24), ["", " highlight"]);
  });

  test("bitDepth 24 vs 32 -> B highlighted", () => {
    assert.deepEqual(diffClass("bitDepth", 24, 32), ["", " highlight"]);
  });
});

describe("diffClass: handling of zero values (isNaN vs falsy)", () => {
  test("micPre 0 vs 2 -> B highlighted", () => {
    assert.deepEqual(diffClass("micPre", 0, 2), ["", " highlight"]);
  });

  test("micPre 0 vs 0 -> both zero, a tie", () => {
    assert.deepEqual(diffClass("micPre", 0, 0), ["", ""]);
  });

  test("micPre 0 vs null -> one side is NaN, so no comparison", () => {
    // Suppress highlighting when one side is NaN so a missing value (null) is not mistaken for the inferior one
    assert.deepEqual(diffClass("micPre", 0, null), ["", ""]);
  });
});
