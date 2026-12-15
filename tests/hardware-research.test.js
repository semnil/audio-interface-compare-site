import test from "node:test";
import assert from "node:assert/strict";
import { audit } from "../tools/hardware.js";

const target = { Brand: "Example", Model: "One", url: "https://example.org/one" };
const width = { record: "device", field: "Width (mm)", value: 120, source: target.url,
  checked: "2026-01-01", section: "Size", quote: "Width 120 mm" };
const row = { ...target, status: "partial", reason: "Missing height", observations: [width] };
const check = observations => audit([target], [{ ...row, observations }]);

test("hardware coverage distinguishes candidates, absent products and refusals", () => {
  const missing = { ...target, Model: "Two" };
  const refused = { ...target, Model: "Three", status: "refused", reason: "403", observations: [] };
  const report = audit([target, missing, refused], [row, refused]);
  assert.deepEqual(report.missingProducts, [missing]);
  assert.deepEqual(report.counts, { partial: 1, refused: 1 });
  assert.equal(report.withValues, 1);
  assert.ok(report.incomplete[0].missing.includes("Height (mm)"));
  assert.throws(() => audit([target], [row, row]), /duplicate product/);
  assert.throws(() => audit([target], [{ ...row, url: "https://example.org/other" }]), /URL changed/);
});

test("hardware candidates retain competing sources and reject broken evidence and routes", () => {
  assert.equal(check([width, { ...width, value: 121, source: target.url + "/guide" }]).conflicts.length, 1);
  assert.throws(() => check([width, width]), /duplicate evidence/);
  for (const patch of [{ value: "120" }, { checked: "2026-02-30" }, { source: "file:///a" },
      { field: "Price" }, { quote: "" }, { record: "io:front", field: "Sockets", value: 1.5 }]) {
    assert.throws(() => check([{ ...width, ...patch }]));
  }
  const shared = { ...width, record: "io:front", field: "Shared With", value: "rear" };
  assert.throws(() => check([shared]), /shared path/);
  const paths = [shared, { ...shared, field: "Routing", value: "Shared" },
    { ...shared, record: "io:rear", field: "Sockets", value: 1 }];
  assert.equal(check(paths).candidates, 3);
  assert.throws(() => check([...paths, { ...shared, record: "io:rear", value: "front" }]), /cyclic/);
});

test("hardware research uses the workbook display types and excludes site assumptions", () => {
  assert.equal(check([{ ...width, field: "Display Type", value: "OLED" }]).candidates, 1);
  assert.throws(() => check([{ ...width, field: "Display Type", value: "Quote" }]), /invalid value/);
  assert.throws(() => check([{ ...width, field: "Lifetime Units" }]), /unknown record or field/);
});

test("length needs a documented height and exactly one companion on the same specification", () => {
  const length = { ...width, field: "Length (mm)", value: 201 };
  const depth = { ...width, field: "Depth (mm)", value: 92 };
  const height = { ...width, field: "Height (mm)", value: 38 };
  for (const side of [width, depth]) {
    const report = check([length, height, side]);
    assert.equal(report.unresolvedDimensions.length, 0);
    assert.ok(!report.incomplete[0].missing.some(name => name.endsWith("(mm)")));
  }
  assert.ok(!check([width, height, depth]).incomplete[0].missing.includes(length.field));
  for (const observations of [[length], [length, height], [length, width, depth],
    [length, width, height, depth], [length, width, { ...height, section: "Packed" }],
    [length, width, { ...height, source: target.url + "/other" }],
    [length, width, { ...height, checked: "2026-01-02" }]]) {
    assert.equal(check(observations).unresolvedDimensions.length, 1);
  }
  const noHeight = check([length, width]);
  assert.match(noHeight.unresolvedDimensions[0].reason, /Missing dimensions/);
  assert.deepEqual(noHeight.incomplete[0].missing.filter(name => name.endsWith("(mm)")), [height.field]);
  const second = { ...height, section: "Dimensions" };
  assert.match(check([length, width, second]).unresolvedDimensions[0].reason, /common source/);
  assert.deepEqual(check([length, width, second, height]).unresolvedDimensions, []);
  assert.equal(check([length, width, height, { ...second, value: 39 }]).conflicts.length, 1);
  assert.throws(() => check([{ ...length, value: "201" }]), /invalid value/);
});

test("a footprint without height requires both axes from one source location", () => {
  const depth = { ...width, field: "Depth (mm)", value: 90 };
  const report = check([width, depth]);
  assert.deepEqual(report.unresolvedDimensions, []);
  assert.ok(report.incomplete[0].missing.includes("Height (mm)"));
  for (const change of [{ section: "Box" }, { source: target.url + "/other" }, { checked: "2026-01-02" }]) {
    assert.match(check([width, { ...depth, ...change }]).unresolvedDimensions[0].reason, /common source/);
  }
  assert.equal(check([width, depth, { ...depth, value: 88 }]).conflicts.length, 1);
});
