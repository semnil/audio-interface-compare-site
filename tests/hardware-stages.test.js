import test from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { hardwareColumns, readHardware } from "../src/hardware-cost/evidence.js";
import { stageKinds } from "../src/hardware-cost/stages.js";
import { renderEstimate } from "../src/hardware-cost/render.js";
import { items, calculate } from "../src/hardware-cost/model.js";
import { audit } from "../tools/hardware.js";
import { _escapeHtml as escapeHtml, _sanitizeUrl as sanitizeUrl } from "../src/build.js";

const product = { brand: "Example", model: "Mixer", slug: "example-mixer", micPre: 4 };
const diagramDay = new Date(0).toISOString().slice(0, 10);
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

function fixture(paths = io, stages = rows, omit = "", bounds = ["*"], circuits = [], pathField = "Path IDs", diagram = [], entry = product) {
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
  for (const [id, field, url = "block", day = diagramDay, section = "Mixer / FX"] of diagram)
    add("Hardware Evidence", "io:" + id, field, "https://example.org/" + url, new Date(day), section);
  for (const row of stages) {
    add("Hardware Stages", ...row);
    if (row[2] == null && row[3] && circuits.length) {
      add("Hardware Evidence", "stage:" + row[0], pathField, "https://example.org/routes", new Date("2026-01-01"), "Diagram");
    } else if (row[4] != null) {
      for (const field of bounds) add("Hardware Evidence", "stage:" + row[0], field,
        "https://example.org/limits", new Date("2026-01-01"), "Signal flow");
    } else cite("stage:" + row[0]);
  }
  for (const c of circuits) add("Hardware Assumptions", c.Assumption, c.Value, c["Reason EN"], c["Reason JA"]);
  return readHardware(book, [entry], sanitizeUrl)[0];
}

const unknownPhones = {
  Assumption: "Headphone signals", Value: "Mono or stereo",
  "Reason EN": "One <amp> covers either width.", "Reason JA": "どちらもアンプ1組分です。",
};
const jackFields = ["Role", "Interface", "Sockets", "Domain", "Routing", "Socket Group"];
const listeningJack = ["phones", "Mini", 1, null, null, "Headphones"];
const monitorStages = [
  rows[0], ["front", "inputStages", 4, "mic"], ["record", "adc", 4, "mic"],
  ["play", "dac", null, "phones"], ["amp", "headphoneAmps", null, "phones"], ["line", "lineDrivers", 0],
];
function monitor({ jack = listeningJack, stages = monitorStages, fields = jackFields, assumptions = [unknownPhones],
  omit = "io:phones", extra = [], catalog = {}, pathField } = {}) {
  return fixture([io[0], jack, ...extra], stages, omit, [], assumptions, pathField,
    fields.map(k => ["phones", k]), { ...product, hpOut: 1, ...catalog });
}

test("an unconfirmed headphone width preserves every price line and discloses the comparison", () => {
  const device = monitor();
  assert.deepEqual([device.outputSockets, device.headphoneAmps, device.dac, device.dacMax], [1, 1, 1, 2]);
  const lines = items(device);
  for (const dac of [1, 2]) {
    const exact = items({ ...device, dac, dacMax: undefined });
    assert.deepEqual(exact, lines);
    for (const rate of [null, 0, 225]) {
      const price = list => calculate(list.map(l => l.part || rate == null ? l : { ...l, cents: rate }), rate != null, null);
      assert.deepEqual(price(exact), price(lines));
    }
  }
  for (const lang of ["en", "ja"]) {
    const html = renderEstimate(device, product, lang, { escapeHtml, sanitizeUrl });
    assert.match(html, /1–2/);
    assert.match(html, lang === "en" ? /mono or stereo.*\$0\.00/ : /モノラルかステレオか.*\$0\.00/);
    assert.ok(html.includes(lang === "en" ? "One &lt;amp&gt;" : "どちらもアンプ1組分"));
  }
});

test("a missing width requires one independent jack, path evidence and a complete cost-invariant comparison", () => {
  for (const patch of [
    { assumptions: [] }, { assumptions: [unknownPhones, unknownPhones] },
    { assumptions: [{ ...unknownPhones, Value: "Stereo" }] }, { assumptions: [{ ...unknownPhones, "Reason JA": " " }] },
    ...["hpOut", "mainOut", "lineOut", "rcaOut"].map(key => ({ catalog: { [key]: 2 } })),
    { extra: [io[2]] }, { jack: [...listeningJack, "Shared", "mic"] },
    { jack: ["phones", "Mini", 2, null, null, "Headphones"] },
    { jack: ["phones", "Mini", 1, null, null, "Line Out"] },
    { fields: jackFields.slice(1) }, { fields: [...jackFields, "Output Channels"] },
    { fields: ["*"] }, { pathField: "*" },
    ...[0, 1, 2].map(n => ({ jack: ["phones", "Mini", 1, null, n, "Headphones"] })),
    ...[3, 4].flatMap(i => [[1, "phones"], [null, "mic"], [null, "phones", 2]].map(values =>
      ({ stages: monitorStages.map((r, j) => i === j ? [...r.slice(0, 2), ...values] : r) }))),
  ]) assert.throws(() => monitor(patch), /headphone|role direction|evidence target|signal path|stage for/i);
});

test("the research audit keeps mono and stereo out of source observations", () => {
  const target = { Brand: "Example", Model: "One", url: "https://example.org/one" };
  const fields = (record, values) => Object.entries(values).map(([field, value]) => ({
    record, field, value, source: target.url, checked: "2026-01-01", section: "Jacks", quote: "Monitor jack",
  }));
  const observations = [
    ...fields("io:mic", { Interface: "XLR", Domain: "Analog", "Input Channels": 4, Sockets: 4,
      "Socket Group": "mic", Routing: "Independent", Role: "Mic" }),
    ...fields("io:phones", { Interface: "Mini", Domain: "Analog", Role: "Headphones",
      Sockets: 1, "Socket Group": "phones", Routing: "Independent" }),
    ...monitorStages.flatMap(([id, Kind, Quantity, links]) =>
      fields("stage:" + id, { Kind, Quantity, "Path IDs": links }).filter(o => o.value != null)),
  ];
  const check = (circuits, extra = []) => audit([target], [{ ...target, status: "partial", reason: "Width unknown",
    observations: [...observations, ...extra], circuits }]).unresolvedStages;
  assert.deepEqual(check([unknownPhones]), []);
  assert.equal(check([]).length, 1);
  assert.equal(check([unknownPhones], fields("io:phones", { "Output Channels": 2 })).length, 1);
  assert.equal(check([unknownPhones], fields("stage:play", { Quantity: 1 })).length, 1);
});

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
  const check = (observations, circuits) => audit([target], [{ ...target, observations, circuits, status: "partial", reason: "Test" }]);
  const zero = stageKinds.flatMap((kind, i) => [field("stage:s" + i, "Kind", kind), field("stage:s" + i, "Quantity", 0)]);
  assert.deepEqual(check(zero).unresolvedStages, []);
  const path = { Domain: "Analog", Role: "Line Out", "Socket Group": "out", Sockets: 2, "Output Channels": 2 };
  const observed = [...zero.filter(o => o.record !== "stage:s3" || o.field !== "Quantity"),
    ...Object.entries(path).map(([key, value]) => field("io:out", key, value)),
    field("stage:s3", "Path IDs", "out")];
  const bounded = max => check([...observed, field("stage:s3", "Quantity", 2), field("stage:s3", "Maximum Quantity", max)]);
  const circuits = [assume("base:s3", 4), assume("separate:s3", 10)];
  assert.deepEqual(check(observed, circuits).unresolvedStages, []);
  const priced = [{ ...circuits[0], cents: 150 }, circuits[1]];
  for (const bad of [undefined, {}, priced, circuits.slice(1), [...circuits, circuits[0]]])
    assert.equal(check(observed, bad).unresolvedStages.length, 1);
  assert.equal(check([...observed, field("stage:s3", "Quantity", 4)], circuits).unresolvedStages.length, 1);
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

function assume(key, count) {
  const design = key.split(":")[0];
  return { Assumption: "Circuit:" + key, Value: count, "Reason EN": "<" + design + ">", "Reason JA": "設計 " + design };
}

test("auxiliary preamps vary independently of the four documented main preamps", () => {
  const paths = [...io, ["headset", "TRRS", 0, 1, null, "Aux Mic", "Independent", null, "phones"]];
  const stages = [...rows, ["input", "inputStages", 1, "headset"], ["extra", "mic", null, "headset"]];
  const designs = [assume("base:extra", 0), assume("additional:extra", 1)];
  const check = (p = paths, s = stages, c = designs, field) => fixture(p, s, "", [], c, field);
  const d = check();
  const other = { ...d, ...d.circuits.alternatives[0].counts };
  assert.deepEqual([d.mic, other.mic, d.inputStages, other.inputStages], [4, 5, 13, 13]);
  assert.equal(d.inputSockets, fixture().inputSockets);
  for (const trial of [false, true])
    assert.equal(calculate(items(other), trial).total - calculate(items(d), trial).total, 332);
  for (const lang of ["ja", "en"]) {
    const html = renderEstimate(d, product, lang, { escapeHtml, sanitizeUrl });
    for (const n of [4, 5]) assert(html.includes(lang === "ja" ? "マイク増幅 " + n + "本相当" : "Mic preamp equivalents " + n));
    assert.match(html, /data-qty="4" data-alternatives="5" data-cents="332"/);
    assert.match(html, /class="delta">\+\$3\.32</);
  }
  for (const n of [-1, 2, 0.5, "1"])
    assert.throws(() => check(paths, stages, [designs[0], assume("additional:extra", n)]), /circuit|auxiliary/);
  assert.throws(() => check(paths, stages, [assume("base:extra", 1), assume("other:extra", 0)]), /Invalid circuit/);
  for (const field of ["*", "Quantity"]) assert.throws(() => check(paths, stages, designs, field), /Invalid evidence/);
  assert.throws(() => check(paths, [...rows, stages.at(-1)]), /auxiliary/);
  assert.throws(() => check(paths, stages.slice(1)), /fixed microphone/);
  assert.throws(() => check(paths, [...stages, ["duplicate", "mic", null, "headset"]]), /microphone path/);
  assert.throws(() => check(paths, [...stages.slice(0, -1), ["extra", "mic", null, "mic"]]), /microphone path/);
  assert.throws(() => check([...io, ["headset", "TRRS", 1, 2, null, "Aux Mic"]]), /auxiliary/);
  assert.throws(() => check([...io, ["headset", "TRRS", 1, 1, null, "Aux Mic", "Switched", "line"]]), /auxiliary/);
  assert.throws(() => check([...io, ["headset", "TRRS", 2, 1, null, "Aux Mic"]]), /microphone socket/);
  assert.throws(() => check([...io, ["headset", "TRRS", 0, 1, null, "Aux Mic", "Independent", null, "mic"]]), /microphone socket/);
  assert.throws(() => check(paths, [["mic", "mic", 3, "mic"], ...stages.slice(1)]), /fixed microphone count/);
  assert.throws(() => check([["mic", "XLR", 3, 3, null, "Mic"], ...paths.slice(1)],
    [["mic", "mic", 3, "mic"], ...stages.slice(1)]), /disagree with catalog/);
});

test("external talkback needs evidence for its switch to the built-in microphone", () => {
  const paths = [...io, ["talk", "Talkback", 0, 1, null, "Internal In", "Independent", null, null],
    ["external", "XLR", 1, 1, null, "Aux Mic", "Switched", "talk"]];
  const stages = [...rows, ["selector", "inputStages", 1, "talk,external"], ["extra", "mic", null, "external"]];
  const designs = [assume("base:extra", 0), assume("separate:extra", 1)];
  const read = fields => fixture(paths, stages, "io:external", [], designs, "Path IDs",
    fields.map(field => ["external", field]));
  const fields = ["Role", "Interface", "Sockets", "Socket Group", "Input Channels", "Routing", "Shared With"];
  assert.equal(read(fields).mic, 4);
  for (const name of fields)
    assert.throws(() => read(fields.filter(field => field !== name)), /Missing evidence.*io:external/);
});

test("two switched mic inputs can cross a converter boundary without changing the catalog preamps", () => {
  const paths = [...io, ...["a", "b"].map(id => [id, "TS", 1, 1, null, "Aux Mic", "Switched", "mic"])];
  const stages = rows.map(([id, kind, n, links]) =>
    ["record", "front"].includes(id) ? [id, kind, null, links + ",a,b"] : [id, kind, n, links]);
  stages.push(["extra", "mic", null, "a,b"]);
  const designs = [assume("base:extra", 0), assume("base:front", 12), assume("base:record", 4),
    assume("split:extra", 1), assume("split:front", 13), assume("split:record", 5),
    assume("all:extra", 2), assume("all:front", 14), assume("all:record", 6)];
  const d = fixture(paths, stages, "", [], designs);
  for (const [i, { counts }] of d.circuits.alternatives.entries()) {
    const differences = [false, true].map(trial =>
      calculate(items({ ...d, ...counts }), trial).total - calculate(items(d), trial).total);
    assert.deepEqual(differences, i ? [1427, 1727] : [1095, 1245]);
  }
});

const designs = [
  assume("base:front", 12), assume("base:record", 4),
  assume("split:record", 6), assume("split:front", 10),
  assume("integrated:front", 10),
];
const routes = rows.map(([id, kind, n, paths]) => [id, kind, ["front", "record"].includes(id) ? null : n, paths]);

test("joint circuit designs inherit the chart basis independently of pricing and other designs", () => {
  const d = fixture(io, routes, "", [], designs);
  assert.deepEqual([d.inputStages, d.adc], [12, 4]);
  assert.equal(d.assumptions.dsp, undefined);
  for (const [i, { counts }] of d.circuits.alternatives.entries()) {
    assert.deepEqual([counts.inputStages, counts.adc], i ? [10, 4] : [10, 6]);
    const differences = [false, true].map(mode =>
      calculate(items({ ...d, ...counts }), mode, null).total - calculate(items(d), mode, null).total);
    assert.deepEqual(differences, i ? [0, -300] : [763, 463]);
  }
  const html = lang => renderEstimate(d, product, lang, { escapeHtml, sanitizeUrl });
  assert.match(html("ja"), /回路数の仮定と設計条件による差額/);
  assert.match(html("ja"), /設計 split/);
  assert.match(html("en"), /&lt;split&gt;/);
  assert.doesNotMatch(html("en"), /<split>|設計/);
  for (const lang of ["en", "ja"]) {
    assert.match(html(lang), /data-alternatives="2,1"/);
    assert.match(html(lang), /data-alternatives="10,10"/);
    assert.match(html(lang), /class="delta">\+\$7\.63<.*class="delta">\$0\.00</s);
  }
  assert.equal(fixture().circuits, undefined);
});

test("assumed quantities cannot overwrite facts, hide unknown stages or pass as source evidence", () => {
  for (const field of ["*", "Quantity", "Maximum Quantity"])
    assert.throws(() => fixture(io, routes, "", [], designs, field), /Invalid evidence target/);
  for (const bad of [
    [], designs.slice(0, 2), designs.slice(2), designs.slice(0, 3), [...designs, designs[0]],
    [...designs, assume("base:other", 3)], [...designs, assume("extra:front", 12)],
    [...designs, assume("extra:play", 7)], [...designs, { ...assume("extra:front", 2), "Reason EN": "" }],
    [...designs, { ...assume("split:front", 2), "Reason JA": "別" }],
    designs.map((row, i) => i === 2 ? { ...row, "Reason EN": "Conflict" } : row),
    ...[0, -1, 1.2, "2", null, NaN, Number.MAX_SAFE_INTEGER + 1].map(n => [...designs, assume("extra:front", n)]),
  ]) assert.throws(() => fixture(io, routes, "", [], bad), /circuit|evidence|stage|Quantity/i);
  assert.throws(() => fixture(io, rows, "", [], designs), /Invalid circuit/);
  assert.throws(() => fixture(io, range("record", 5, routes), "", [], designs), /Invalid circuit/);
  const invalid = routes.map(r => r[0] === "front" ? ["front", "mic", null, "mic"] : r);
  assert.throws(() => fixture(io, invalid, "", [], designs), /Invalid circuit/);
});

test("possible sharing requires a varying converter and each design rechecks remaining bounds", () => {
  const play = rows.map(r => r[0] === "play" ? ["play", "dac", null, r[3]] : r);
  const pair = [assume("base:play", 10), assume("shared:play", 4)];
  const d = fixture(uncertain, play, "", [], pair);
  assert.equal(d.dac, 10);
  assert.equal(d.circuits.alternatives[0].counts.dac, 4);
  assert.throws(() => fixture(uncertain, routes, "", [], designs), /Missing converter range/);
  // The base masks an ADC range of 2–5, but it would change chip count in the shared design.
  assert.throws(() => fixture(uncertain, range("record", 5, play), "", ["*"], pair), /AD1938/);
});

test("a driver used only by the alternative stays aligned with its price in either direction", () => {
  const paths = [
    ...io.slice(0, 2),
    ["phones", "Headphones", 1, null, 2, "Headphones"],
    ["amp", "TS", 1, null, 1, "Line Out", "Possible", "phones"],
  ];
  const stages = [
    ...rows.slice(0, 3), ["play", "dac", null, "phones,amp"],
    ["amp", "lineDrivers", null, "amp"], rows[6],
  ];
  for (const base of [0, 1]) {
    const counts = [assume("base:amp", base), assume("base:play", 2),
      assume("other:amp", 1 - base), assume("other:play", 3)];
    const d = fixture(paths, stages, "", [], counts);
    assert.equal(d.outputSockets, 2);
    assert.equal(d.lineDrivers, base);
    assert.equal(d.headphoneAmps, 1);
    assert.equal(d.circuits.alternatives[0].counts.lineDrivers, 1 - base);
    const diff = base ? "−$1.13" : "+$1.13";
    for (const lang of ["en", "ja"]) {
      const html = renderEstimate(d, product, lang, { escapeHtml, sanitizeUrl });
      assert.ok(html.includes('class="delta">' + diff + '</span>'));
      assert.ok(html.includes('data-qty="' + base + '" data-alternatives="' + (1 - base) + '" data-cents="113"'));
      assert.ok(html.includes('data-qty="1" data-cents="297"'));
      assert.ok(html.includes('data-qty="2" data-cents="100" data-part="" data-group="output"'));
      assert.ok(html.includes(lang === "ja" ? "ライン駆動回路 0本" : "Line drivers 0"));
      assert.ok(html.includes(lang === "ja" ? "専用のライン駆動回路1本あたり2回路入りオペアンプ1個" :
        "One dual op amp per dedicated line driver channel"));
      assert.equal(html.includes(lang === "ja" ? "別案のみ" : "alternatives only"), !base);
    }
    for (const mode of [false, true]) {
      const fixed = calculate(items(d), mode, null);
      const ledger = calculate(items(d, { includeDriver: true }), mode, null);
      assert.deepEqual(ledger.rows, fixed.rows);
      assert.equal(ledger.total, fixed.total);
    }
    assert.throws(() => fixture(paths, stages, "", [], counts, "*"), /Invalid evidence/);
  }
});

test("a shared mix may use separate stereo amps but independent mixes cannot share an amp", () => {
  const second = ["second", "Headphones", 1, null, 2, "Headphones"];
  const paths = [...io, [...second, "Parallel", "phones"]];
  const stages = [...rows.slice(0, -1), ["hp", "headphoneAmps", null, "phones,second"]];
  const counts = [assume("base:hp", 2), assume("shared:hp", 1)];
  const d = fixture(paths, stages, "", [], counts);
  assert.equal(d.headphoneAmps, 2);
  assert.equal(d.circuits.alternatives[0].counts.headphoneAmps, 1);
  for (const lang of ["en", "ja"]) {
    const html = renderEstimate(d, product, lang, { escapeHtml, sanitizeUrl });
    assert.ok(html.includes(lang === "ja" ? "ヘッドホンアンプ 2組" : "Stereo headphone amps 2"));
    assert.ok(html.includes("−$2.97"));
  }
  assert.throws(() => fixture([...io, second], stages, "", [], counts), /Invalid output circuit/);
  for (const n of [0, 3, 1.5, -1])
    assert.throws(() => fixture(paths, stages, "", [], [counts[0], assume("other:hp", n)]), /Invalid/);
});

test("a zero extra driver needs a named and driven source in each complete design", () => {
  const paths = [...io, ["send", "DB25", 1, null, 8, "Send", "Shared", "line"]];
  const stages = [...rows.slice(0, 4), ["send", "lineDrivers", null, "send"],
    ["monitor", "lineDrivers", null, "mirror"], rows[4], rows[6]];
  const counts = [assume("base:send", 8), assume("base:monitor", 0),
    assume("none:send", 0), assume("four:send", 4), assume("four:monitor", 2)];
  const d = fixture(paths, stages, "", [], counts);
  assert.deepEqual([d, ...d.circuits.alternatives.map(a => a.counts)].map(a => a.lineDrivers), [10, 2, 8]);
  const reject = (s, c = counts) => assert.throws(() => fixture(paths, s, "", [], c),
    /Invalid|incompatible|Conflicting zero/i);
  reject(stages.filter(r => r[0] !== "main"));
  reject(stages.map(r => r[0] === "front" ? ["front", "inputStages", 4, "mic"] : r));
  reject(stages.map(r => r[0] === "send" ? ["send", "lineDrivers", null, "phones"] : r));
  reject(stages.map(r => r[0] === "send" ? ["send", "lineDrivers", null] : r));
  for (const n of [-1, 0.5, 9, "0", null]) reject(stages, [...counts, assume("bad:send", n)]);
  const absent = ["absent", "lineDrivers", 0];
  reject([absent, ...stages]);
  reject([...stages, absent]);
  reject([...stages, ["extra", "lineDrivers", 0, "mirror"]]);
});

test("a traced analogue mix feeds a send without extra conversion, sockets or a priced source", () => {
  const mix = ["bus", "FX mix", 0, null, 2, "Mixer Out", "Independent", null, null];
  const send = ["fx", "TRS", 1, null, 2, "Send", "Shared", "bus"];
  const stages = [...rows, ["fx", "lineDrivers", null, "fx"]];
  const counts = [assume("base:fx", 0), assume("buffered:fx", 2)];
  const refs = [["bus", "Role"], ["fx", "Shared With"]];
  const read = (diagram, source = mix, branch = send, groups = stages) =>
    fixture([...io, source, branch], groups, "", [], counts, "Path IDs", diagram);
  const d = read(refs);
  for (const routing of ["Parallel", "Switched"]) {
    const branch = send.map((v, i) => i === 6 ? routing : v);
    assert.equal(read(refs, mix, branch).lineDrivers, 4);
  }
  const fixed = qty => fixture([...io, mix, send], [...rows, ["fx", "lineDrivers", qty, "fx"]],
    "", [], [], "Path IDs", refs);
  assert.equal(fixed(2).lineDrivers, 6);
  assert.throws(() => fixed(3), /Invalid output circuit/);
  assert.deepEqual([d.outputSockets, d.dac, d.lineDrivers], [6, 2, 4]);
  assert.equal(d.circuits.alternatives[0].counts.lineDrivers, 6);
  for (const bad of [[], [refs[0]], [refs[1]], [refs[0], ["fx", "Routing"]],
    [refs[0], [...refs[1], "other"]], [refs[0], [...refs[1], "block", new Date(86400000)]],
    [refs[0], [...refs[1], "block", diagramDay, "Other output"]]])
    assert.throws(() => read(bad), /common block diagram/);
  const change = (row, index, value) => row.map((v, i) => i === index ? value : v);
  const nested = change(change(mix, 6, "Shared"), 7, "out");
  assert.throws(() => read(refs, nested), /Invalid mixer source/);
  for (const [i, v] of [[2, 1], [3, 2], [4, 0], [4, 1], [5, "Internal Out"], [8, "bus"]])
    assert.throws(() => read(refs, change(mix, i, v)), /Invalid|Incomplete/);
  for (const [i, v] of [[5, "Line Out"], [6, "Possible"], [6, "Exclusive"], [7, "out"]])
    assert.throws(() => read(refs, mix, change(send, i, v)), /Invalid mixer/);
  for (const groups of [rows, [...stages, ["again", "lineDrivers", 2, "fx"]]])
    assert.throws(() => read(refs, mix, send, groups), /one driver stage/);
  for (const kind of stageKinds)
    assert.throws(() => read(refs, mix, send, [...stages, ["extra", kind, 1, "bus"]]), /incompatible/);
});

test("the research audit requires the mixer and send on the same diagram", () => {
  const target = { Brand: "A", Model: "B", url: "https://example.org/" };
  const fields = (record, entries) => Object.entries(entries).map(([field, value]) =>
    ({ record, field, value, source: target.url, checked: diagramDay, section: "FX", quote: "Mix to send" }));
  const observations = [
    ...stageKinds.map((Kind, i) => fields("stage:s" + i, Kind === "lineDrivers"
      ? { Kind, "Path IDs": "fx" } : { Kind, Quantity: 0 })).flat(),
    ...fields("io:bus", { Domain: "Analog", Role: "Mixer Out", Sockets: 0, "Output Channels": 2, Routing: "Independent" }),
    ...fields("io:fx", { Domain: "Analog", Role: "Send", Sockets: 1, "Socket Group": "fx",
      "Output Channels": 2, Routing: "Shared", "Shared With": "bus" }),
  ];
  const circuits = [assume("base:s4", 0), assume("pair:s4", 2)];
  const check = () => audit([target], [{ ...target, observations, circuits, status: "partial", reason: "Test" }]);
  assert.deepEqual(check().unresolvedStages, []);
  const domain = observations.find(o => o.record === "io:bus" && o.field === "Domain");
  domain.value = "Digital";
  assert.match(check().unresolvedStages[0].reason, /socket group or role/);
  domain.value = "Analog";
  observations.find(o => o.field === "Shared With").section = "Other send";
  assert.match(check().unresolvedStages[0].reason, /common block diagram/);
});

const unknownReturn = {
  Assumption: "Internal signals", Value: "Mono or stereo",
  "Reason EN": "Return <FX> uses one or two channels.", "Reason JA": "戻りは1本か2本です。",
};
const effect = ["fx", "Effect return", 0, null, null, "Internal Out", "Independent", null, null];
const returnFields = ["Role", "Interface", "Domain", "Sockets", "Routing"];
const effectStage = ["effect", "dac", null, "fx"];
function internal({ path = effect, fields = returnFields, other = [], stage = effectStage, fixed = rows,
  assumptions = [unknownReturn], pathField } = {}) {
  return fixture([...io, path, ...other], [...fixed, stage], "io:fx", ["*"], assumptions, pathField,
    fields.map(k => ["fx", k]));
}

test("one internal effect return changes only D/A demand in every input design", () => {
  const fixed = rows.map(r => r[0] === "front" ? ["front", "inputStages", null, "mic,line"] : r);
  const d = internal({ fixed, assumptions: [assume("base:front", 11), unknownReturn, assume("extra:front", 12)] });
  assert.deepEqual([d.outputSockets, d.lineDrivers, d.headphoneAmps], [5, 4, 1]);
  const alternative = { ...d, ...d.circuits.alternatives[0].counts };
  assert.deepEqual([d.inputStages, alternative.inputStages], [11, 12]);
  for (const design of [d, alternative]) {
    assert.deepEqual([design.dac, design.dacMax], [3, 4]);
    for (const dac of [3, 4]) {
      const exact = items({ ...design, dac, dacMax: undefined });
      assert.deepEqual(exact, items(design));
      for (const rate of [null, 0, 225]) {
        const price = list => calculate(list.map(l => l.part || rate == null ? l : { ...l, cents: rate }), rate != null, null);
        assert.deepEqual(price(exact), price(items(design)));
      }
    }
  }
  for (const lang of ["en", "ja"]) {
    const html = renderEstimate(d, product, lang, { escapeHtml, sanitizeUrl });
    assert.match(html, /3–4/);
    assert.match(html, lang === "en" ? /effect return.*\$0\.00/ : /内蔵エフェクトの戻り.*\$0\.00/);
    assert.ok(html.includes(lang === "en" ? "Return &lt;FX&gt;" : "戻りは1本か2本"));
  }
});

test("an unknown internal width needs a single independent return with field and path evidence", () => {
  assert.equal(internal().dacMax, 4);
  for (const patch of [
    { assumptions: [] }, { assumptions: [unknownReturn, unknownReturn] },
    { assumptions: [unknownReturn, unknownPhones] }, { assumptions: [{ ...unknownReturn, Value: "Stereo" }] },
    { assumptions: [{ ...unknownReturn, "Reason EN": " " }] },
    { assumptions: [unknownReturn, assume("base:effect", 1), assume("other:effect", 2)] },
    ...[[1, "Playback"], [2, 1], [3, 1], [4, 2], [5, "Line Out"], [8, "socket"]].map(([i, v]) => ({ path: effect.with(i, v) })),
    { path: effect.with(6, "Shared").with(7, "out") },
    { other: [effect.with(0, "second")] },
    { other: [["branch", "TRS", 1, null, 1, "Send", "Shared", "fx"]] },
    ...returnFields.map(k => ({ fields: returnFields.filter(f => f !== k) })),
    ...["*", "Output Channels", "Input Channels"].map(k => ({ fields: [...returnFields, k] })),
    { stage: ["effect", "adc", null, "fx"] }, { stage: ["effect", "dac", null, "fx,out"] },
    { stage: ["effect", "dac", 1, "fx"] }, { stage: [...effectStage, 2] },
    { fixed: [...rows, ["other", "dac", 1, "fx"]] },
    { fixed: [...rows, effectStage], stage: ["other", "dac", 1, "fx"] }, { pathField: "*" },
  ]) assert.throws(() => internal(patch), /signal|role direction|evidence|internal|circuit/i);
});

test("a chip boundary in the base or any alternative blocks internal signal uncertainty", () => {
  const playback = qty => rows.map(r => r[0] === "play" ? r.with(2, qty) : r);
  assert.equal(internal({ fixed: playback(6) }).dacMax, 8);
  assert.throws(() => internal({ fixed: playback(7) }), /AD1938/);
  assert.throws(() => internal({ fixed: playback(null), assumptions: [
    unknownReturn, assume("base:play", 6), assume("more:play", 7),
  ] }), /AD1938/);
});

test("staging retains the internal return as a path, never a measured width or chip count", () => {
  const target = { Brand: "Example", Model: "FX", url: "https://example.org/fx" };
  const observations = [];
  function add(record, fields) {
    for (const [field, value] of Object.entries(fields)) {
      if (value != null) observations.push({ record, field, value, source: target.url, checked: "2026-01-01",
        section: "Controls", quote: "Effect return" });
    }
  }
  for (const [id, Interface, Sockets, ins, outs, Role, Routing = "Independent", parent, group = id] of [...io, effect])
    add("io:" + id, { Interface, Domain: "Analog", Sockets, "Input Channels": ins, "Output Channels": outs,
      Role, Routing, "Shared With": parent, "Socket Group": group });
  for (const [id, Kind, Quantity, links] of [...rows, effectStage])
    add("stage:" + id, { Kind, Quantity, "Path IDs": links });
  const check = circuits => audit([target], [{ ...target, status: "partial", reason: "Return width unknown",
    observations, circuits }]).unresolvedStages;
  assert.deepEqual(check([unknownReturn]), []);
  assert.equal(check([]).length, 1);
  add("stage:effect", { Quantity: 1 });
  assert.equal(check([unknownReturn]).length, 1);
  observations.pop();
  add("io:fx", { "Output Channels": 2 });
  assert.equal(check([unknownReturn]).length, 1);
});
