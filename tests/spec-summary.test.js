// tests/spec-summary.test.js
// The summary sentence on product pages names only figures the row holds
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { _specSummary as specSummary } from "../src/build.js";

// The rows have no price, so the performance sentence is the last one
const perf = (row) => {
  const { en, ja } = specSummary({ displayName: "Test Unit", ...row });
  return [en.match(/Measured performance includes (.+)\.$/)?.[1] ?? "", ja.match(/実測性能は(.+)。$/)?.[1] ?? ""];
};

describe("specSummary: dynamic range", () => {
  test("the A-weighted columns name the input and the output", () => {
    assert.deepEqual(perf({ drIn: 116, drOut: 120, drUnknown: 118 }),
      ["116 dB dynamic range (input) and 120 dB dynamic range (output)", "入力 DR 116 dB・出力 DR 120 dB"]);
  });

  test("a side without an A-weighted figure takes its figure without a stated weighting", () => {
    assert.deepEqual(perf({ drInUnknown: "122", drOut: 126.5 }),
      ["122 dB dynamic range (input) and 126.5 dB dynamic range (output)", "入力 DR 122 dB・出力 DR 126.5 dB"]);
    assert.deepEqual(perf({ drIn: 113, drInUnknown: 115, drOutUnknown: 109 }),
      ["113 dB dynamic range (input) and 109 dB dynamic range (output)", "入力 DR 113 dB・出力 DR 109 dB"]);
  });

  test("DR (Unknown Conditions) is named only when neither side has a figure", () => {
    assert.deepEqual(perf({ drOutUnknown: "120", drUnknown: 115 }), ["120 dB dynamic range (output)", "出力 DR 120 dB"]);
    assert.deepEqual(perf({ drUnknown: 106 }), ["106 dB dynamic range", "DR 106 dB"]);
  });

  test("a row without a dynamic range figure has no performance sentence", () => {
    assert.deepEqual(perf({}), ["", ""]);
  });
});
