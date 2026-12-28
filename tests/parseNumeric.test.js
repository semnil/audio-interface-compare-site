// tests/parseNumeric.test.js
// Boundary tests for range-string parsing in build.js parseNumeric / diffClass
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { _diffClass as diffClass } from "../src/build.js";

describe("parseNumeric: range string boundaries (via diffClass:gainRange)", () => {
  test("range string '0-65' is treated as its upper end 65", () => {
    // '+5 to +65' has the same upper end, and '-18 to +66' reaches higher from a lower start
    assert.deepEqual(diffClass("gainRange", "0-65", "+5 to +65"), ["", ""]);
    assert.deepEqual(diffClass("gainRange", "0-65", "-18 to +66"), ["", " highlight"]);
  });

  test("range string '0-75' is treated as its upper end 75", () => {
    assert.deepEqual(diffClass("gainRange", "0-75", "+10 to +75"), ["", ""]);
    assert.deepEqual(diffClass("gainRange", "0-75", "-18 to +76"), ["", " highlight"]);
  });

  test("ASCII hyphen '-' is recognized as a range (U+002D)", () => {
    assert.deepEqual(diffClass("gainRange", "60-65", "0 to +70"), ["", " highlight"]);
  });

  test("en-dash U+2013 is recognized as a range", () => {
    assert.deepEqual(diffClass("gainRange", "10\u201365", "0 to +66"), ["", " highlight"]);
  });

  test("range string with surrounding spaces is recognized ('10 - 65')", () => {
    assert.deepEqual(diffClass("gainRange", "10 - 65", "0 to +66"), ["", " highlight"]);
  });

  test("decimal range '10-66.5' is treated as its upper end 66.5", () => {
    // 66.5 lies between the upper ends 66 and 67
    assert.deepEqual(diffClass("gainRange", "10-66.5", "+20 to +66"), [" highlight", ""]);
    assert.deepEqual(diffClass("gainRange", "10-66.5", "0 to +67"), ["", " highlight"]);
  });

  test("the lower end does not decide: '10-65' and '0 to +65' are a tie", () => {
    assert.deepEqual(diffClass("gainRange", "10-65", "0 to +65"), ["", ""]);
  });

  test("standalone negative value '-18' is treated as the number -18", () => {
    assert.deepEqual(diffClass("gainRange", "-18", 0), ["", " highlight"]);
  });

  test("negative range '-18-65' is treated as its upper end 65", () => {
    assert.deepEqual(diffClass("gainRange", "-18-65", "0 to +65"), ["", ""]);
    assert.deepEqual(diffClass("gainRange", "-18-65", "0 to +60"), [" highlight", ""]);
  });

  test("canonical form '-18 to +70' is treated as its upper end 70", () => {
    assert.deepEqual(diffClass("gainRange", "-18 to +70", "0 to +70"), ["", ""]);
    assert.deepEqual(diffClass("gainRange", "-18 to +70", "0 to +60"), [" highlight", ""]);
  });

  test("a range symmetric around zero is treated as its upper end", () => {
    assert.deepEqual(diffClass("gainRange", "-63.5 to +63.5", "0 to +60"), [" highlight", ""]);
    assert.deepEqual(diffClass("gainRange", "-63.5 to +63.5", "+10 to +65"), ["", " highlight"]);
  });

  test("a range whose upper end is negative or zero is compared as a number", () => {
    assert.deepEqual(diffClass("gainRange", "-60 to -10", "-40 to 0"), ["", " highlight"]);
  });

  test("a range that starts at minus infinity is treated as its upper end", () => {
    assert.deepEqual(diffClass("gainRange", "\u2212\u221e to +58", "0 to +55"), [" highlight", ""]);
    assert.deepEqual(diffClass("gainRange", "\u2212\u221e to +58", "0 to +60"), ["", " highlight"]);
    // The ASCII hyphen is read as the minus sign too
    assert.deepEqual(diffClass("gainRange", "-\u221e to +58", "0 to +55"), [" highlight", ""]);
    assert.deepEqual(diffClass("gainRange", "\u2212\u221e to +58", 50), ["", ""]);
  });

  test("mixed-case 'to' in '10 To +60' is also recognized", () => {
    assert.deepEqual(diffClass("gainRange", "10 To +60", "0 to +65"), ["", " highlight"]);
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
