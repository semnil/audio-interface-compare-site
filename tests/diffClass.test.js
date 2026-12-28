// tests/diffClass.test.js
// Unit tests for the diffClass (highlight decision) logic of build.js
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { _diffClass as diffClass } from "../src/build.js";

describe("diffClass: higherBetter keys", () => {
  test("in a numeric comparison the larger one is highlighted (micPre)", () => {
    assert.deepEqual(diffClass("micPre", 4, 2), [" highlight", ""]);
  });

  test("in a numeric comparison the larger one is highlighted (sampleRate)", () => {
    assert.deepEqual(diffClass("sampleRate", 48, 192), ["", " highlight"]);
  });

  test("equal values highlight neither", () => {
    assert.deepEqual(diffClass("micPre", 2, 2), ["", ""]);
  });

  test("DR: the larger figure wins, also in the columns without a stated weighting", () => {
    assert.deepEqual(diffClass("drIn", 116, "120"), ["", " highlight"]);
    assert.deepEqual(diffClass("drInUnknown", "121", 115), [" highlight", ""]);
    assert.deepEqual(diffClass("drOutUnknown", 109, 128), ["", " highlight"]);
    assert.deepEqual(diffClass("drUnknown", 110, 105), [" highlight", ""]);
  });

  test("gainRange: comparison between numbers works normally", () => {
    assert.deepEqual(diffClass("gainRange", 65, 47), [" highlight", ""]);
  });

  // A single gain figure is the width of the range, and a range is compared by its upper end
  test("gainRange: a range and a single figure mark neither side, in either order", () => {
    assert.deepEqual(diffClass("gainRange", "0-65", 47), ["", ""]);
    assert.deepEqual(diffClass("gainRange", 56, "0 to +60"), ["", ""]);
    assert.deepEqual(diffClass("gainRange", "0 to +60", 56), ["", ""]);
    assert.deepEqual(diffClass("gainRange", "69", "-6 to +63"), ["", ""]);
    assert.deepEqual(diffClass("gainRange", "-6 to +63", 69), ["", ""]);
  });

  test("gainRange: two single figures given as text are compared", () => {
    assert.deepEqual(diffClass("gainRange", "56", "60"), ["", " highlight"]);
  });

  test("gainRange: range string '0-75' (upper end 75) vs '10-70' (upper end 70) -> A is highlighted", () => {
    assert.deepEqual(diffClass("gainRange", "0-75", "10-70"), [" highlight", ""]);
  });

  test("gainRange: equal range strings are a tie", () => {
    assert.deepEqual(diffClass("gainRange", "0-65", "0-65"), ["", ""]);
  });

  test("gainRange: negative value vs positive value", () => {
    assert.deepEqual(diffClass("gainRange", -18, 65), ["", " highlight"]);
  });

  test("gainRange: negative value vs null is not compared because one side is NaN", () => {
    assert.deepEqual(diffClass("gainRange", -18, null), ["", ""]);
  });

  test("gainRange: range with non-zero lower bound '10-65' (upper end 65) vs '0-75' (upper end 75) -> B is highlighted", () => {
    assert.deepEqual(diffClass("gainRange", "10-65", "0-75"), ["", " highlight"]);
  });
});

describe("diffClass: THD+N / EIN highlight the lower number", () => {
  test("thdnMic: the more negative dB figure wins (side A)", () => {
    assert.deepEqual(
      diffClass("thdnMic", "-103.1dB (0.00070%)", "-92.0dB (0.0025%)"),
      [" highlight", ""]
    );
  });

  test("thdnOut: the more negative dB figure wins (side B)", () => {
    assert.deepEqual(
      diffClass("thdnOut", "-88.0dB (0.0040%)", "-95.0dB (0.0018%)"),
      ["", " highlight"]
    );
  });

  test("thdnUnknown: the more negative dB figure wins (side A)", () => {
    assert.deepEqual(diffClass("thdnUnknown", "-95.0dB (0.0018%)", "-88.0dB (0.0040%)"), [" highlight", ""]);
  });

  test("thdnMicUnknown / thdnOutUnknown: the more negative dB figure wins", () => {
    assert.deepEqual(diffClass("thdnMicUnknown", "-95.0dB (0.0018%)", "-88.0dB (0.0040%)"), [" highlight", ""]);
    assert.deepEqual(diffClass("thdnOutUnknown", "-88.0dB (0.0040%)", "-95.0dB (0.0018%)"), ["", " highlight"]);
  });

  test("THD+N: the same dB figure written differently is a tie", () => {
    assert.deepEqual(diffClass("thdnMic", "-94.0dB (0.00200%)", "-94dB (0.002%)"), ["", ""]);
  });

  test("THD+N: dB and percent figures ranking the two cells in opposite orders mark neither side, in either order", () => {
    assert.deepEqual(diffClass("thdnUnknown", "-89dB (0.0005%)", "-94.0dB (0.00200%)"), ["", ""]);
    assert.deepEqual(diffClass("thdnUnknown", "-94.0dB (0.00200%)", "-89dB (0.0005%)"), ["", ""]);
    assert.deepEqual(diffClass("thdnMic", "-98.0dB (0.00110%)", "-98.4dB (0.00120%)"), ["", ""]);
  });

  test("THD+N: the same percent figure with different dB figures still marks the dB winner", () => {
    assert.deepEqual(diffClass("thdnMic", "-94.5dB (0.00200%)", "-94.0dB (0.00200%)"), [" highlight", ""]);
  });

  test("THD+N: a cell without a percent figure still compares by its dB figure", () => {
    assert.deepEqual(diffClass("thdnMic", "-94.5dB", "-94.0dB (0.00200%)"), [" highlight", ""]);
  });

  test("einA: the more negative number wins (side A)", () => {
    assert.deepEqual(diffClass("einA", -130, -128), [" highlight", ""]);
  });

  test("einUnknown: the more negative number wins (side B)", () => {
    assert.deepEqual(diffClass("einUnknown", -125, -130), ["", " highlight"]);
  });

  test("EIN: a number and the same number as text are a tie", () => {
    assert.deepEqual(diffClass("einA", -128, "-128"), ["", ""]);
  });

  test("EIN: a text cell compares with a number cell", () => {
    assert.deepEqual(diffClass("einA", "-127.5", -129), ["", " highlight"]);
  });

  test("a missing side is never the better one", () => {
    assert.deepEqual(diffClass("thdnMic", "", "-92.0dB (0.0025%)"), ["", ""]);
    assert.deepEqual(diffClass("einA", -128, null), ["", ""]);
  });
});

describe("diffClass: one side is null/undefined (missing values are not compared)", () => {
  test("A is null -> no highlight", () => {
    assert.deepEqual(diffClass("micPre", null, 2), ["", ""]);
  });

  test("B is null -> no highlight", () => {
    assert.deepEqual(diffClass("micPre", 4, null), ["", ""]);
  });

  test("A is undefined -> no highlight", () => {
    assert.deepEqual(diffClass("drIn", undefined, 120), ["", ""]);
  });

  test("both null: neither is highlighted", () => {
    assert.deepEqual(diffClass("micPre", null, null), ["", ""]);
  });

  test("both undefined: neither is highlighted", () => {
    assert.deepEqual(diffClass("drIn", undefined, undefined), ["", ""]);
  });

  test("one side is an empty string -> no highlight", () => {
    assert.deepEqual(diffClass("sampleRate", "", 192), ["", ""]);
  });
});

describe("diffClass: keys excluded from highlighting", () => {
  test("price is excluded from highlighting", () => {
    assert.deepEqual(diffClass("price", 100, 500), ["", ""]);
  });

  test("phantom is excluded from highlighting", () => {
    assert.deepEqual(diffClass("phantom", "Yes", "No"), ["", ""]);
  });

  test("os is excluded from highlighting", () => {
    assert.deepEqual(diffClass("os", "macOS/Windows", "macOS/Windows/iOS"), ["", ""]);
  });

  test("bundle is excluded from highlighting", () => {
    assert.deepEqual(diffClass("bundle", "Ableton Live Lite", "Pro Tools"), ["", ""]);
  });
});
