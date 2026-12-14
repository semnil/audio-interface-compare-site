import test from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { hardwareColumns, readHardware } from "../src/hardware-cost/evidence.js";
import { stageKinds } from "../src/hardware-cost/stages.js";
import { renderEstimate } from "../src/hardware-cost/render.js";
import { items, calculate } from "../src/hardware-cost/model.js";
import { audit } from "../tools/hardware.js";
import { _escapeHtml as escapeHtml, _sanitizeUrl as sanitizeUrl } from "../src/build.js";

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

function fixture(paths = io, stages = rows, omit = "", bounds = ["*"]) {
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
    if (row[4] != null) {
      for (const field of bounds) add("Hardware Evidence", "stage:" + row[0], field,
        "https://example.org/limits", new Date("2026-01-01"), "Signal flow");
    } else cite("stage:" + row[0]);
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
  const path = { Domain: "Analog", Role: "Line Out", "Socket Group": "out", Sockets: 2, "Output Channels": 2 };
  const bounded = max => check([...zero.filter(o => o.record !== "stage:s3" || o.field !== "Quantity"),
    ...Object.entries(path).map(([key, value]) => field("io:out", key, value)),
    field("stage:s3", "Quantity", 2), field("stage:s3", "Path IDs", "out"), field("stage:s3", "Maximum Quantity", max)]);
  assert.deepEqual(bounded(8).unresolvedStages, []);
  assert.match(bounded(9).unresolvedStages[0].reason, /AD1938/);
  assert.equal(check(zero.slice(2)).unresolvedStages.length, 1);
  assert.equal(check([...zero, field("stage:x", "Path IDs", "missing")]).unresolvedStages.length, 1);
  assert.throws(() => check([field("part:chip", "Quantity", 0)]), /invalid value/);
  assert.throws(() => check([field("stage:x", "Kind", "chip")]), /invalid value/);
});

const uncertain = io.map(path => path[0] === "phones" ? [...path.slice(0, 6), "Possible", "out"] : path);
const range = (id, max, source = rows) => source.map(row => row[0] === id ? [...row, max] : row);

test("bounded conversions preserve both cost scenarios and display the uncertainty in both languages", () => {
  const stages = range("play", 4, range("record", 4));
  const d = fixture(uncertain, stages);
  assert.deepEqual([d.adc, d.adcMax, d.dac, d.dacMax], [2, 4, 2, 4]);
  assert.deepEqual(d, fixture(uncertain, stages, "", ["Quantity", "Maximum Quantity"]));
  for (const single of ["Quantity", "Maximum Quantity"])
    assert.throws(() => fixture(uncertain, stages, "", [single]), /Missing evidence/);
  for (const adc of [2, 3, 4]) for (const dac of [2, 3, 4]) for (const trial of [true, false])
    assert.deepEqual(calculate(items(d), trial, null), calculate(items({ ...fixture(), adc, dac }), trial, null));
  const html = lang => renderEstimate(d, product, lang, { escapeHtml, sanitizeUrl });
  assert.match(html("en"), /2–4 inputs and 2–4 outputs.*exact channel count is unknown/);
  assert.match(html("ja"), /入力 2–4 本、出力 2–4 本.*正確な変換数は不明/);
  assert.throws(() => items({ ...d, dacMax: 9 }), /AD1938/);
});

test("codec bounds use aggregate totals in either row order and the larger of the two capacities", () => {
  const extra = ["extra", "dac", 4, "mirror"];
  const ranged = range("play", 4);
  for (const set of [[extra, ...ranged], [...ranged, extra]]) {
    const d = fixture(uncertain, set);
    assert.deepEqual([d.dac, d.dacMax], [6, 8]);
    assert.throws(() => fixture(uncertain, [...set, ["more", "dac", 1, "out"]]), /AD1938/);
  }
  const held = range("record", 5);
  assert.throws(() => fixture(io, held), /AD1938/);
  const masked = fixture(io, [...held, ["more", "dac", 7, "out"]]);
  assert.equal(items(masked).find(l => l.part === "AD1938").qty, 2);
  assert.throws(() => fixture(io, [...ranged, ["huge", "dac", Number.MAX_SAFE_INTEGER - 3, "out"]]), /maximum/);
});

test("only evidenced nonzero converter stages can have upper bounds or possible sharing", () => {
  for (const value of [0, 1, 2, 2.5, "4", Number.MAX_SAFE_INTEGER + 1])
    assert.throws(() => fixture(io, range("play", value)), /Maximum Quantity/);
  for (const id of ["mic", "front", "main", "hp"])
    assert.throws(() => fixture(io, range(id, 20)), /Maximum Quantity/);
  const zero = rows.map(r => r[0] === "play" ? ["play", "dac", 0, null, 2] : r);
  assert.throws(() => fixture(io, zero), /Maximum Quantity/);
  assert.throws(() => fixture(uncertain), /Missing converter range/);
  const missing = rows.map(r => r[0] === "play" ? ["play", "dac", 2, "mirror,phones", 4] : r);
  assert.throws(() => fixture(uncertain, missing), /Missing converter range/);
  assert.throws(() => fixture(uncertain.map(r => r.slice(0, 8).map((v, i) => i === 5 ? null : v)), []), /role/);
});
