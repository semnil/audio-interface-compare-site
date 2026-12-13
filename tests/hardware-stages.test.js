import test from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { hardwareColumns, readHardware } from "../src/hardware-cost/evidence.js";
import { stageKinds } from "../src/hardware-cost/stages.js";
import { items } from "../src/hardware-cost/model.js";
import { audit } from "../tools/hardware.js";
import { _sanitizeUrl as sanitizeUrl } from "../src/build.js";

const product = { brand: "Example", model: "Mixer", slug: "example-mixer" };
const io = [
  ["mic", "Mini", 4, 4, null, "Mic"],
  ["line", "Combo", 8, 8, null, "Line In"],
  ["out", "TRS", 2, null, 2, "Line Out"],
  ["mirror", "XLR", 2, null, 2, "Line Out", "Parallel", "out"],
  ["phones", "TRS", 1, null, 2, "Headphones", "Shared", "out"],
];
const rows = [
  ["mic", "mic", 4, "mic"],
  ["front", "inputStages", 12, "mic,line"],
  ["record", "adc", 2, "mic,line"],
  ["play", "dac", 2, "out,mirror,phones"],
  ["main", "lineDrivers", 2, "out"],
  ["second", "lineDrivers", 2, "mirror"],
  ["hp", "headphoneAmps", 1, "phones"],
];

function fixture(paths = io, stages = rows, omit = "") {
  const book = new ExcelJS.Workbook();
  for (const [name, header] of Object.entries(hardwareColumns)) book.addWorksheet(name).addRow(header);
  function add(name, ...values) {
    book.getWorksheet(name).addRow([product.brand, product.model, ...values]);
  }
  function cite(record) {
    if (record !== omit) add("Hardware Evidence", record, "*", "https://example.org/" + record,
      new Date("2026-01-01"), "Signal flow", "Example", "例");
  }
  add("Hardware", 100, 50, 80);
  for (const record of ["device", "function:control", "function:mix", "function:input", "function:output"]) cite(record);
  for (const [id, jack, sockets, ins, outs, role, routing = "Independent", parent, group = id] of paths) {
    add("Hardware IO", id, jack, "Analog", sockets, ins, outs, routing, parent, null, group, role);
    cite("io:" + id);
  }
  for (const row of stages) {
    add("Hardware Stages", ...row);
    cite("stage:" + row[0]);
  }
  return readHardware(book, [product], sanitizeUrl)[0];
}

test("a stereo mix retains twelve input stages and separate drivers after a shared DAC", () => {
  const d = fixture();
  const lines = items(d);
  assert.deepEqual(stageKinds.map(k => d[k]), [4, 12, 2, 2, 4, 1]);
  assert.deepEqual(lines.filter(l => l.part).map(l => [l.part, l.qty]),
    [["SSM2019", 4], ["AD1938", 1], ["ADA4075-2", 4], ["SSM6322", 1]]);
  assert.equal(lines.find(l => l.label[0].startsWith("Switching,")).qty, 12);
  const refs = indices => indices.map(i => d.sources[i - 1][1].split("/").at(-1));
  assert.ok(refs(d.conversion).includes("stage:record"));
  assert.ok(refs(d.facts.output[0]).includes("stage:second"));
  assert.ok(refs(d.facts.input[0]).includes("stage:front"));
  assert.deepEqual(items(fixture([...io].reverse(), [...rows].reverse())), lines);
});

test("one phone socket carries two directions and a click uses conversion only", () => {
  const paths = [
    ["phone", "TRRS", 1, 2, null, "Line In"],
    ["send", "TRRS", 0, null, 1, "Phone Send", "Independent", null, "phone"],
    ["click", "TRS", 1, null, 1, "Click"],
    ["insert", "TRS", 1, 1, 1, "Insert", "Switched", "phone"],
  ];
  const stages = [
    ["mic", "mic", 0], ["input", "inputStages", 2, "phone"], ["adc", "adc", 2, "phone"],
    ["send", "dac", 1, "send"], ["beat", "dac", 1, "click"], ["line", "lineDrivers", 1, "send"],
    ["hp", "headphoneAmps", 0],
  ];
  const d = fixture(paths, stages);
  assert.deepEqual([d.inputSockets, d.outputSockets, d.adc, d.dac, d.lineDrivers], [2, 1, 2, 2, 1]);
  assert.throws(() => fixture(paths, stages, "function:output"), /Missing reference/);
  assert.ok(items(d).some(l => l.label[1] === "アナログ出力端子" && l.qty === 1));
  paths[1][2] = 1;
  assert.throws(() => fixture(paths, stages), /one socket owner/);
  paths[0][2] = paths[1][2] = 0;
  assert.throws(() => fixture(paths, stages), /one socket owner/);
});

test("an internal analogue feed can use converters without adding a socket", () => {
  const path = ["rx", "Receiver", 0, 2, null, "Internal In", "Independent", null, null];
  const stages = [...rows, ["receiver", "adc", 2, "rx"]];
  const d = fixture([...io, path], stages);
  assert.deepEqual([d.inputSockets, d.inputStages, d.adc], [12, 12, 4]);
  path[2] = 1;
  assert.throws(() => fixture([...io, path], stages), /socket group/);
  path[2] = 0;
  path[8] = "line";
  assert.throws(() => fixture([...io, path], stages), /socket group/);
});

test("exclusive outputs retain separate installed circuits on the same socket", () => {
  const path = ["mono", "TRS", 0, null, 1, "Line Out", "Exclusive", "phones", "phones"];
  const d = fixture([...io, path], [...rows, ["extra", "lineDrivers", 1, "mono"]]);
  assert.deepEqual([d.headphoneAmps, d.lineDrivers, d.outputSockets, d.dac], [1, 5, 5, 2]);
});

test("incomplete stage sets, bad path references and conflicting zeros never use the simple calculation", () => {
  for (const defect of [
    ["bad", "mic", null], ["bad", "mic", -1], ["bad", "mic", 0.5], ["bad", "mic", "2"],
    ["bad", "mic", 1, "line"], ["bad", "mic", 1, "mic,mic"], ["bad", "mic", 1, "unknown"],
    ["bad", "mic", 0], ["bad", "mic", 0, "mic"], ["bad", "amps", 1, "mic"], rows[0],
  ]) assert.throws(() => fixture(io, [...rows, defect]), /stage|Quantity|Path IDs|Kind|duplicate ID/i);
  assert.throws(() => fixture(io, []), /Missing stages/);
  assert.throws(() => fixture(io, rows.slice(1)), /Missing stages/);
  assert.throws(() => fixture(io, rows, "stage:record"), /Missing evidence/);
  assert.throws(() => fixture([["wrong", "TRS", 1, 2, null, "Headphones"]]), /role direction/);
  assert.throws(() => fixture([["bad", "TRS", 1, 2, null]]), /socket group or role/);
});

test("the research audit distinguishes absent stages from incomplete explicit counts", () => {
  const target = { Brand: "A", Model: "B", url: "https://example.org/" };
  const field = (record, field, value) => ({ record, field, value, source: target.url,
    checked: "2026-01-01", section: "Signal path", quote: "Signal diagram" });
  const check = observations => audit([target], [{ ...target, observations, status: "partial", reason: "Test" }]);
  const zero = stageKinds.flatMap((kind, i) => [field("stage:s" + i, "Kind", kind), field("stage:s" + i, "Quantity", 0)]);
  assert.deepEqual(check(zero).unresolvedStages, []);
  assert.equal(check(zero.slice(2)).unresolvedStages.length, 1);
  assert.equal(check([...zero, field("stage:x", "Path IDs", "missing")]).unresolvedStages.length, 1);
  assert.throws(() => check([field("part:chip", "Quantity", 0)]), /invalid value/);
  assert.throws(() => check([field("stage:x", "Kind", "chip")]), /invalid value/);
});
