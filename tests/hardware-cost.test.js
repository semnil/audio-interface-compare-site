import test from "node:test";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Script } from "node:vm";
import assert from "node:assert/strict";
import { _build, _productPage, _hardwareScript, _readXlsx, _escapeHtml as escapeHtml, _sanitizeUrl as sanitizeUrl } from "../src/build.js";
import ExcelJS from "exceljs";
import { hardwareFixture } from "./fixtures/hardware.js";
import { roles, stageKinds } from "../src/hardware-cost/stages.js";
import { readHardware } from "../src/hardware-cost/evidence.js";
import { areas, calculate, displayRows, enclosureCost, items, referencePricesCheckedOn, sheetComparison, toolingCharge } from "../src/hardware-cost/model.js";
import { renderEstimate } from "../src/hardware-cost/render.js";

const page = (d, p, lang) => renderEstimate(d, p, lang, { escapeHtml, sanitizeUrl });

const catalog = await _readXlsx();
const workbook = hardwareFixture(catalog);
const actual = new ExcelJS.Workbook();
await actual.xlsx.load(readFileSync(new URL("../data/audio_interfaces.xlsx", import.meta.url)));
const read = () => readHardware(workbook, catalog, sanitizeUrl);
const bySlug = new Map(read().map(d => [d.slug, d]));
const devices = [
  "focusrite-scarlett-solo-4th-gen", "focusrite-scarlett-4i4-4th-gen", "yamaha-urx44v", "focusrite-isa-c8x",
].map(slug => bySlug.get(slug));
const [solo, four, yamaha, isa] = devices;
const sum = values => values.reduce((a, b) => a + b, 0);

// Exercise workbook edits in memory, including cells that contain native Excel hyperlinks.
function withCell(sheet, match, column, value, check) {
  const ws = workbook.getWorksheet(sheet);
  const row = ws.getRows(2, ws.rowCount - 1).find(r => match(r.values));
  assert.ok(row, sheet);
  const cell = row.getCell(ws.getRow(1).values.indexOf(column));
  const saved = cell.value;
  try {
    cell.value = value;
    check();
  } finally {
    cell.value = saved;
  }
}

test("hardware validation rules cover every populated cell in their columns", () => {
  for (const sheet of actual.worksheets) {
    if (!sheet.name.startsWith("Hardware")) continue;
    sheet.getRow(1).eachCell((_, column) => {
      const rule = sheet.getCell(2, column).dataValidation;
      if (!rule) return;
      sheet.getColumn(column).eachCell((cell, row) => {
        if (row > 1) assert.deepEqual(cell.dataValidation, rule, sheet.name + "!" + cell.address);
      });
    });
  }
});

test("workbook dropdowns match the supported analogue roles and circuit kinds", () => {
  for (const [sheet, column, expected] of [["Hardware IO", "M", roles], ["Hardware Stages", "D", stageKinds]]) {
    const rule = actual.getWorksheet(sheet).getCell(column + "2").dataValidation;
    assert.equal(rule.type, "list");
    assert.deepEqual(actual.getWorksheet(sheet).getCell(column + "5000").dataValidation, rule);
    assert.deepEqual(rule.formulae, ['"' + expected.join(",") + '"']);
  }
  assert.match(actual.getWorksheet("Hardware IO").getCell("I2").dataValidation.formulae[0], /,Possible"/);
  const assumptions = actual.getWorksheet("Hardware Assumptions");
  const validation = assumptions.getCell("C2").dataValidation;
  assert.equal(validation.type, "custom");
  assert.deepEqual(validation, assumptions.getCell("C5000").dataValidation);
  assert.ok(validation.formulae[0].length <= 255);
  for (const name of ["Lifetime Units", "Tooling (USD)", "Rate (cents/cm²)", "Separate DSP", "Case basis", "DSP count", "Headphone signals", "Internal signals", "Guide output", "TRRS", "Circuit:"])
    assert.ok(validation.formulae[0].includes(name));
  const upper = actual.getWorksheet("Hardware Stages");
  assert.equal(upper.getCell("G1").value, "Maximum Quantity");
  assert.equal(upper.getCell("G2").dataValidation.type, "custom");
  assert.deepEqual(upper.getCell("G2").dataValidation, upper.getCell("G5000").dataValidation);
  for (const column of "EFGHIK")
    assert.ok(actual.getWorksheet("Hardware IO").getCell(column + "5000").dataValidation);
});

function singleProduct(slug) {
  const product = catalog.find(p => p.slug === slug);
  const book = new ExcelJS.Workbook();
  for (const sheet of actual.worksheets.filter(s => s.name.startsWith("Hardware"))) {
    const copy = book.addWorksheet(sheet.name);
    sheet.eachRow((row, i) => {
      if (i === 1 || (row.getCell(1).value === product.brand && row.getCell(2).value === product.model))
        copy.addRow(row.values.slice(1));
    });
  }
  const readOne = (p = product) => readHardware(book, [p], sanitizeUrl)[0];
  return { book, product, readOne };
}

test("a guide-only configuration prices an extra driver without inventing a socket or signal", () => {
  const { book, product, readOne } = singleProduct("ssl-alpha-8");
  const d = readOne();
  assert.ok(d.guideOutput);
  assert.deepEqual([d.outputSockets, d.adc, d.dac, d.lineDrivers, d.headphoneAmps], [9, 8, 10, 8, 1]);
  assert.equal(d.circuits.alternatives.length, 1);
  const alt = { ...d, ...d.circuits.alternatives[0].counts };
  assert.deepEqual(alt, { ...d, lineDrivers: 9 });
  const lines = items(d), other = items(alt);
  const driver = lines.find(line => line.part === "ADA4075-2");
  assert.deepEqual(other, lines.map(line => line === driver ? { ...line, qty: 9 } : line));
  for (const trial of [false, true]) {
    const total = rows => calculate(rows, trial, enclosureCost(d)).total;
    assert.equal(total(other) - total(lines), driver.cents);
  }
  for (const lang of ["ja", "en"]) {
    const html = page(d, product, lang);
    assert.match(html, lang === "ja" ? /操作ガイドで確認できる構成/ : /chart follows the user guide/);
    assert.match(html, lang === "ja" ? /設定5/ : /setting 5/);
    assert.ok(html.includes("+24 dBu"));
    assert.ok(html.includes('class="delta">+$' + (driver.cents / 100).toFixed(2)));
  }
  for (const mismatch of [{ hpOut: 2 }, { lineOut: 7 }])
    assert.throws(() => readOne({ ...product, ...mismatch }), /disagree with catalog/);

  const find = (name, match) => {
    const sheet = book.getWorksheet("Hardware " + name);
    return sheet.getRows(2, sheet.rowCount - 1).find(r => match(r.values));
  };
  const guide = find("Evidence", r => r[4] === "Guide");
  const spec = find("Evidence", r => r[4] === "Specification");
  const scope = find("Assumptions", r => r[3] === "Guide output");
  const dac = find("Stages", r => r[4] === "dac" && r[5] === 2);
  const jack = find("IO", r => r[13] === "Headphones");
  for (const [row, column, value, message] of [
    [guide, 4, "*", /separate conflicting specification/],
    [spec, 4, "*", /separate conflicting specification/],
    [spec, 4, "Guide", /Duplicate output scope/],
    [spec, 5, guide.getCell(5).value.hyperlink + "?lang=en#levels", /separate conflicting specification/],
    [spec, 6, new Date("2000-01-01"), /separate conflicting specification/],
    [spec, 9, "Different", /Conflicting notes/],
    [guide, 5, "https://example.org/unrelated", /Missing guide citation/],
    [find("Evidence", r => r[3] === "stage:" + dac.getCell(3).value), 5, spec.getCell(5).value, /Missing guide citation/],
    [scope, 3, "Lifetime Units", /separate conflicting specification/],
    [scope, 4, 0, /Invalid guide output/],
    [scope, 4, 2, /Invalid guide output/],
    [scope, 6, " ", /Invalid guide output/],
    [jack, 6, 2, /Invalid guide output/],
    [dac, 5, 3, /Incorrect guide output count/],
    [dac, 6, find("Stages", r => r[4] === "dac" && r[5] === 8).getCell(6).value, /Repeated guide output path/],
  ]) {
    const cell = row.getCell(column), saved = cell.value;
    cell.value = value;
    assert.throws(() => readOne(), message);
    cell.value = saved;
  }
  book.getWorksheet("Hardware Assumptions").addRow([product.brand, product.model, "Circuit:base:play", 8, "Extra", "別案"]);
  assert.throws(() => readOne(), /Invalid guide output/);
});

test("hardware sheets supply the calculation and the bilingual notes", () => {
  const isSolo = row => row[2] === solo.short;
  const reread = d => read().find(record => record.slug === d.slug);
  assert.equal(bySlug.size, devices.length);
  assert.deepEqual(devices.map(d => [d.adc, d.dac]), [[2,2], [4,6], [6,8], [8,16]]);
  withCell("Hardware", isSolo, "Width (mm)", 175, () => {
    const changed = reread(solo);
    assert.equal(changed.size[0], 175);
    assert.notEqual(enclosureCost(changed), enclosureCost(solo));
  });
  withCell("Hardware IO", row => isSolo(row) && row[3] === "hp1", "Sockets", 2, () => {
    const changed = reread(solo);
    assert.equal(changed.outputSockets, solo.outputSockets + 1);
    assert.equal(changed.dac, solo.dac);
  });
  withCell("Hardware Parts", row => row[2] === isa.short, "Quantity", 3, () => {
    assert.equal(items(reread(isa)).find(line => line.label[0] === "LL1538 transformer").qty, 3);
  });
  withCell("Hardware Evidence", row => isSolo(row) && row[3] === "function:mix", "Note JA", "A < B", () => {
    const product = catalog.find(p => p.slug === solo.slug);
    assert.match(page(reread(solo), product, "ja"), /A &lt; B/);
    assert.doesNotMatch(page(reread(solo), product, "en"), /A &lt; B/);
  });
});

test("dimension citations follow the device evidence even when the source uses another heading", () => {
  const model = row => row[2] === solo.short && row[3] === "device";
  const reread = () => read().find(d => d.slug === solo.slug);
  withCell("Hardware Evidence", model, "Section", "p. 8 — Physical Properties (Product)", () => {
    const device = reread();
    assert.deepEqual(device.dimensions.map(ref => device.sources[ref - 1][1]), ["https://example.org/device"]);
  });
  withCell("Hardware Evidence", model, "Field", "Power Source", () => {
    assert.throws(read, /Missing reference for focusrite-scarlett-solo-4th-gen/);
  });
});

test("workbook citations carry source locations and page numbers for PDFs", () => {
  actual.getWorksheet("Hardware Evidence").eachRow((row, number) => {
    if (number === 1) return;
    const [, brand, model, record, , link, , section] = row.values;
    const label = [brand, model, record, number].join(" ");
    if (record.startsWith("io:")) {
      for (const prefix of ["Connections / ", "Routing / "]) {
        assert.notEqual(section, prefix + record.slice(3), label);
      }
      assert.notEqual(section, "Mic gain", label);
    }
    if (/\.pdf$/i.test(new URL(link.hyperlink ?? link).pathname)) {
      assert.match(section, /\bp{1,2}\.\s*\d+\b.*\p{L}/u, label);
    }
  });
});

test("adapter charges require evidence that the adapter is supplied", () => {
  const power = device => items(read().find(d => d.slug === device.slug)).find(line => line.group === "power");
  assert.equal(power(four).cents, 500);
  assert.equal(power(yamaha).cents, 1200);
  for (const included of [null, "No"]) {
    withCell("Hardware", row => row[2] === four.short, "Adapter Included", included, () => {
      assert.deepEqual(power(four), power(solo));
    });
    withCell("Hardware", row => row[2] === yamaha.short, "Adapter Included", included, () => {
      assert.equal(power(yamaha), undefined);
    });
  }
});

test("FireWire bus power and a bundled DC supply share one adapter allowance", () => {
  const power = () => items(read().find(d => d.slug === four.slug)).filter(l => l.group === "power");
  const match = row => row[2] === four.short;
  withCell("Hardware", match, "Power Source", "FireWire or DC", () => {
    assert.deepEqual(power().map(l => [l.qty, l.cents]), [[1, 1200]]);
    for (const included of [null, "No"]) {
      withCell("Hardware", match, "Adapter Included", included, () => assert.deepEqual(power(), []));
    }
  });
  withCell("Hardware", match, "Power Source", "Other", () => assert.deepEqual(power(), []));
});

test("a separate meter replaces the ring allowance without stacking the two", () => {
  const panel = () => items(read().find(d => d.slug === four.slug)).filter(l => l.group === "panel");
  assert.deepEqual(panel().map(l => l.cents), [500]);
  withCell("Hardware", row => row[2] === four.short, "Display Type", "Light rings and separate meter", () => {
    assert.deepEqual(panel(), items(isa).filter(l => l.group === "panel"));
    assert.deepEqual(panel().map(l => [l.qty, l.cents]), [[1, 1500]]);
  });
});

test("pedal sockets move from data ports to control with their evidence and unchanged rates", () => {
  const match = row => row[2] === four.short && row[3] === "digital";
  const bill = (d, trial) => calculate(items(d), trial, enclosureCost(d));
  const cost = (d, key) => bill(d, true).rows.find(r => r.key === key).value;
  for (const name of ["Footswitch", "Foot pedal"]) {
    withCell("Hardware IO", match, "Interface", name, () => {
      const d = read().find(record => record.slug === four.slug);
      assert.deepEqual([four.extraDigital, d.extraDigital, d.pedalSockets], [2, 0, 2]);
      assert.equal(cost(d, "control") - cost(four, "control"), 300);
      assert.equal(cost(d, "digital") - cost(four, "digital"), -300);
      assert.equal(bill(d, true).total, bill(four, true).total);
      assert.deepEqual(bill(d, false).rows, bill(four, false).rows);
      const urls = d.facts.control[0].map(i => d.sources[i - 1][1]);
      assert.ok(urls.includes("https://example.org/io:digital"));
      for (const lang of ["en", "ja"]) {
        const html = page(d, catalog.find(p => p.slug === d.slug), lang);
        const control = html.split('data-key="control"')[1].split("</details>")[0];
        assert.match(control, lang === "ja" ? /フットスイッチ・ペダル端子/ : /Footswitch or pedal jacks/);
        assert.match(control, /data-qty="2" data-cents="150" data-part="" data-group="control"/);
      }
    });
  }
});

test("the workbook accepts and uses the documented power and separate meter categories", () => {
  for (const [column, value] of [["I", "FireWire or DC"], ["O", "Light rings and separate meter"]]) {
    const rule = actual.getWorksheet("Hardware").getCell(column + "2").dataValidation;
    assert.ok(rule.formulae[0].slice(1, -1).split(",").includes(value));
  }
  const audio = singleProduct("motu-audio-express").readOne();
  assert.deepEqual([audio.supply, audio.extraDigital, audio.pedalSockets], ["adapter", 5, 1]);
  for (const slug of ["universal-audio-volt-876", "focusrite-scarlett-18i20-4th-gen", "zoom-livetrak-l6"]) {
    assert.equal(singleProduct(slug).readOne().panel, "meters", slug);
  }
});

test("empty sheets are valid but a missing sheet fails validation", () => {
  const empty = new ExcelJS.Workbook();
  for (const sheet of workbook.worksheets) empty.addWorksheet(sheet.name).addRow(sheet.getRow(1).values);
  assert.deepEqual(readHardware(empty, catalog, sanitizeUrl), []);
  empty.removeWorksheet(empty.getWorksheet("Hardware IO").id);
  assert.throws(() => readHardware(empty, catalog, sanitizeUrl), /header mismatch: Hardware IO/);
});

test("invalid sheet links, duplicate IDs, cycles and broken citations fail the build", () => {
  const path = row => row[2] === solo.short && row[3] === "hp1";
  const source = row => row[2] === solo.short && row[3] === "io:hp1";
  for (const [sheet, match, field, value, reason] of [
    ["Hardware", r => r[2] === solo.short, "Model", "Unknown", /missing hardware product/],
    ["Hardware IO", path, "Path ID", "mic", /duplicate ID/],
    ["Hardware IO", path, "Shared With", "hp1", /Invalid shared path/],
    ["Hardware IO", path, "Shared With", "combo", /Invalid shared path/],
    ["Hardware IO", path, "Sockets", null, /Invalid Sockets/],
    ["Hardware Evidence", source, "Record", "io:unknown", /Invalid evidence target/],
    ["Hardware Evidence", source, "Field", "Quantity", /Invalid evidence target/],
    ["Hardware Evidence", source, "Source URL", { text: "Source", hyperlink: "javascript:void(0)" }, /Invalid source/],
  ]) {
    withCell(sheet, match, field, value, () => assert.throws(read, reason));
  }
});

test("the published-rate view excludes unpriced functions and prices whole converter packages", () => {
  const expected = [
    [1618, [332, 763, 523]],
    [2176, [664, 763, 749]],
    [4808, [1328, 1526, 1046, 908]],
    [6132, [2656, 1526, 1950]],
  ];
  for (const [i, d] of devices.entries()) {
    const lines = items(d);
    const result = calculate(lines, false, enclosureCost(d));
    assert.deepEqual([result.total, result.rows.map(r => r.value)], expected[i], d.short);
    assert.equal(result.costs.filter(n => n == null).length, lines.filter(l => !l.part).length);
    assert.deepEqual(result.rows.map(r => r.key), ["input","conversion","output", ...(d === yamaha ? ["mix"] : [])]);
  }
  assert.equal(items({ ...solo, dac: 9 }).find(l => l.part === "AD1938").qty, 2);
});

test("switched, shared and parallel connectors do not create extra amplifiers", () => {
  for (const [d, mic, line, headphone, inputSockets, outputSockets, data] of [
    [solo, 1, 2, 1, 2, 3, 1], [four, 2, 4, 1, 4, 5, 1],
    [yamaha, 4, 4, 2, 5, 7, 2], [isa, 8, 12, 2, 22, 16, 1],
  ]) {
    const lines = items(d);
    const count = part => lines.find(l => l.part === part).qty;
    assert.deepEqual([count("SSM2019"),count("ADA4075-2"),count("SSM6322")], [mic,line,headphone]);
    assert.equal(lines.find(l => l.group === "input" && !l.part).qty, inputSockets);
    assert.equal(lines.find(l => l.group === "output" && !l.part).qty, outputSockets);
    assert.equal(lines.find(l => l.group === "digital" && l.cents === 100).qty, data);
    assert.deepEqual(lines.filter(l => ["record","video"].includes(l.group)).map(l => l.group),
      d === yamaha ? ["record","video"] : []);
  }
});

test("only tooling changes with lifetime volume and all displayed shares sum to 100%", () => {
  const expected = [[4850,507],[7167,873],[15808,1658],[33668,5553]];
  for (const [i,d] of devices.entries()) {
    const lines = items(d);
    const reference = calculate(lines, true, enclosureCost(d));
    const shell = result => result.rows.find(r => r.key === "enclosure").value;
    assert.deepEqual([reference.total, shell(reference)], expected[i]);
    for (const units of [1000, 10000, 30000, 100000]) for (const toolingUSD of [0, 10000, 30000]) {
      const cost = enclosureCost(d, { units, toolingUSD, centsPerCm2: 1 });
      assert.equal(cost, Math.round(areas(d.size).shell) + Math.round(toolingUSD * 100 / units));
      for (const trial of [true, false]) {
        const result = calculate(lines, trial, cost);
        assert.equal(sum(result.rows.map(r => r.tenths)), 1000);
        assert.equal(sum(result.rows.map(r => r.value)), result.total);
        assert.equal(sum(result.costs) + (trial ? cost : 0), result.total);
        if (trial) {
          assert.equal(shell(result), cost);
          assert.equal(result.total - cost, reference.total - shell(reference));
        }
      }
    }
  }
  assert.deepEqual(areas(solo.size), { face: 137.28, shell: 496.83 });
  assert.equal(areas(isa.size).shell, 4553.32);
});

function studyDevice({ basis, material, process, documented, assumed, family, shared, role = "mix",
  fields = ["*"], legacy, duplicate, omitMaterialSource } = {}) {
  const book = hardwareFixture(catalog);
  const hw = book.getWorksheet("Hardware").getRow(2);
  const id = hw.values.slice(1, 3);
  const add = (name, ...cells) => book.getWorksheet(name).addRow([...id, ...cells]);
  const cite = (record, field) => add("Hardware Evidence", record, field,
    "https://example.org/study", new Date("2026-12-20"), "Components");
  const assume = (key, value) => add("Hardware Assumptions", key, value, "Test", "試算");
  if (!legacy) book.getWorksheet("Hardware Assumptions").spliceRows(2, 4);
  if (basis) assume("Case basis", basis);
  if (material) {
    hw.getCell(6).value = material;
    if (!omitMaterialSource) cite("device", "Case Material");
  }
  if (process) {
    hw.getCell(8).value = process;
    cite("device", "Case Process");
  }
  if (family) for (const key of duplicate ? ["dsp", "other"] : ["dsp"]) {
    add("Hardware Parts", key, role, family, null, documented, shared);
    for (const field of fields) cite("part:" + key, field);
  }
  if (assumed != null) assume("DSP count", assumed);
  return readHardware(book, catalog, sanitizeUrl).find(d => d.slug === solo.slug);
}

test("an aluminium alloy and ABS enclosure is labelled in both languages without a sheet metal charge", () => {
  const material = "Aluminum alloy + ABS";
  const device = studyDevice({ material });
  assert.equal(enclosureCost(device), null);
  assert.throws(() => studyDevice({ material, basis: "Sheet" }), /basis/);
  assert.match(page(device, { slug: device.slug }, "en"), /Aluminum alloy \+ ABS/);
  assert.match(page(device, { slug: device.slug }, "ja"), /アルミニウム合金と ABS 樹脂/);
});

test("machining alone establishes neither billet construction nor a sheet metal comparison", () => {
  const shell = { material: "Aluminum", process: "Machined" };
  const device = studyDevice(shell);
  assert.equal(enclosureCost(device), null);
  for (const basis of ["Comparison", "Sheet"])
    assert.throws(() => studyDevice({ ...shell, basis }), /Unsupported sheet metal basis/);
  const en = page(device, { slug: device.slug }, "en");
  const ja = page(device, { slug: device.slug }, "ja");
  assert.match(en, /Manufacturing process — Machined\./);
  assert.match(ja, /筐体の工法は機械加工です。/);
  assert.doesNotMatch(en, /Machined from a block|data-case-cents/);
  assert.doesNotMatch(ja, /Machined|削り出し|data-case-cents/);
});

test("sheet manufacturing assumptions have bounded scope and independent tooling examples", () => {
  const sheet = studyDevice({ basis: "Sheet", material: "Aluminum", process: "Sheet metal" });
  const example = studyDevice({ basis: "Comparison" });
  assert.equal(enclosureCost(sheet), 572);
  assert.equal(enclosureCost(example), null);
  assert.equal(sheetComparison(example), 572);
  for (const device of [sheet, example]) {
    const total = scenario => calculate(items(device), scenario, enclosureCost(device)).total;
    assert.equal(total(false), 1618);
    assert.equal(total(true), device === sheet ? 4915 : 4343);
    for (const lang of ["en", "ja"]) {
      const html = page(device, { slug: device.slug }, lang);
      assert.doesNotMatch(html, /data-assumed-case-cents/);
      assert.deepEqual([...html.matchAll(/data-case-cents="(\d+)"/g)].map(m => Number(m[1])), [1572, 672, 582]);
      if (device === sheet) assert.match(html, /Aluminum|アルミニウム/);
      else assert.match(html, /Excluded from the chart|どちらの小計にも含めません/);
    }
  }
  assert.equal(sheetComparison({ size: [30, 14, 30] }), 180);
  assert.equal(sheetComparison({ size: [300, 100, 337.5] }), 2955);
  for (const size of [[30, 13.99, 30], [300, 100, 337.51], [30, null, 30], null])
    assert.throws(() => sheetComparison({ size }), RangeError);
  for (const units of [0, 1.5, NaN]) assert.throws(() => toolingCharge(10000, units), RangeError);
  assert.equal(toolingCharge(10000, 30000), 33);
  for (const options of [{}, { material: "Plastic" }, { material: "Metal", process: "Extruded" },
    { material: "Steel", omitMaterialSource: true }, { material: "Metal", basis: "Comparison" },
    { material: "Aluminum", legacy: true }])
    assert.throws(() => studyDevice({ basis: "Sheet", ...options }), /evidence|basis/);
});

test("unconfirmed sheet fabrication has a separate trial comparison even when the metal is known", () => {
  for (const material of ["Metal", "Steel", "Metal alloy", "Aluminum", "Aluminium"]) {
    const d = studyDevice({ basis: "Sheet", material });
    assert.equal(enclosureCost(d), null);
    assert.equal(sheetComparison(d), 572);
    const lines = items(d);
    assert.equal(calculate(lines, false, enclosureCost(d)).total, 1618);
    const trial = calculate(lines, true, enclosureCost(d));
    assert.equal(trial.total, 4343);
    assert.ok(!trial.rows.some(r => r.key === "enclosure"));
    assert.equal(sum(trial.rows.map(r => r.tenths)), 1000);
    for (const lang of ["en", "ja"]) {
      const html = page(d, { slug: d.slug }, lang);
      assert.match(html, /data-enclosure-cents=""/);
      assert.doesNotMatch(html, /fixed-tag|fixed enclosure estimate|うち外装・機構の固定額/);
      const controls = html.split('class="controls scenario" hidden>')[1].split("<button")[0];
      assert.match(controls, /\+\$5\.72/);
      assert.match(controls, /data-assumed-case-cents="572"/);
      assert.match(controls, lang === "ja" ? /筐体費込みの参考小計/ : /Subtotal with enclosure/);
      assert.deepEqual([...html.matchAll(/data-case-cents="(\d+)"/g)].map(m => Number(m[1])), [1572, 672, 582]);
    }
  }
  assert.equal(enclosureCost(studyDevice({ material: "Steel" })), null);
  assert.doesNotMatch(page(studyDevice({ material: "Steel" }), solo, "en"), /data-assumed-case-cents/);
});

test("documented and assumed processors use one family rate and cannot overlap or share", () => {
  const sharc = studyDevice({ family: "SHARC DSP", documented: 4, fields: ["Kind", "Quantity"] });
  const audio = { family: "Audio DSP", fields: ["Kind"] };
  const assumed = studyDevice({ ...audio, assumed: 1 });
  assert.equal(studyDevice(audio).processor, null);
  for (const [device, part, cost] of [[sharc, "ADSP-21489", 4000], [assumed, "ADAU1452", 908]]) {
    const lines = items(device);
    assert.deepEqual(lines.filter(l => l.group === "mix").map(l => l.part), [part]);
    for (const trial of [false, true]) assert.equal(calculate(lines, trial, null).total, (trial ? 4343 : 1618) + cost);
    for (const lang of ["en", "ja"]) {
      const html = page(device, { slug: device.slug }, lang);
      assert.equal(html.includes('data-omit-dsp="908">$16.18'), device === assumed);
      assert.ok(html.includes("https://www.analog.com/en/products/" + part.toLowerCase() + ".html"));
      assert.match(html, device === assumed ? /assume a dedicated DSP count of 1|専用 DSP を1個と仮定/ : /is 4\.|搭載数は4個/);
    }
  }
  for (const bad of [{ documented: 0 }, { documented: 1.1 }, { assumed: 0 }, { assumed: 1.5 },
    { assumed: 1, fields: ["*"] }, { fields: ["Kind", "Quantity"] }, { documented: 1 },
    { documented: 1, assumed: 1, fields: ["*"] }, { assumed: 1, family: null },
    { shared: "digital" }, { role: "digital" }, { duplicate: true }, { legacy: true }])
    assert.throws(() => studyDevice({ ...audio, ...bad }), /assumption|Quantity|DSP/);
});

test("invalid inputs fail, explicit zero differs from an excluded amount", () => {
  const lines = items(isa);
  assert.equal(enclosureCost({ ...isa, enclosure: null }), null);
  for (const invalid of [{ units: 0 }, { toolingUSD: -1 }, { centsPerCm2: NaN }]) {
    assert.throws(() => enclosureCost(isa, { units: 1000, toolingUSD: 10000, centsPerCm2: 1, ...invalid }), RangeError);
  }
  assert.throws(() => calculate(lines, true, -1), RangeError);
  assert.deepEqual(calculate([], false, null), { total: 0, rows: [], costs: [] });
  assert.throws(() => areas([1,NaN,1]), RangeError);
  assert.throws(() => items({ ...solo, mic: -1 }), /Invalid cost line/);
  const index = lines.findIndex(l => l.group === "control");
  lines[index].cents = 0;
  assert.equal(calculate(lines, true, 0).costs[index], 0);
  assert.equal(calculate(lines, false, 0).costs[index], null);
  lines[index].cents = -1;
  assert.throws(() => calculate(lines, true, 0), RangeError);
});

test("table and clockwise slices rank exact shares, followed by zero and then unpriced rows", () => {
  const keys = ["mix", "input", "output", "enclosure", "conversion"];
  const lines = items(solo);
  const initial = displayRows(keys, calculate(lines, false, enclosureCost(solo)));
  assert.deepEqual(initial.map(r => r.key), ["conversion", "output", "input", "mix", "enclosure"]);
  assert.equal(initial[0].offset, 0);
  assert.equal(initial[1].offset, 100 * 763 / 1618);
  assert.equal(initial[2].offset, initial[1].offset + 100 * 523 / 1618);
  const subset = lines.filter(l => keys.includes(l.group));
  const trial = displayRows(keys, calculate(subset, true, 0));
  assert.deepEqual(trial.map(r => r.key), ["input", "output", "conversion", "enclosure", "mix"]);
  assert.equal(trial[3].tenths, 0);
  assert.equal(trial[4].tenths, undefined);
  subset.find(l => l.group === "output" && !l.part).cents = 200;
  assert.equal(displayRows(keys, calculate(subset, true, 0))[0].key, "output");
  const tied = displayRows(keys, { total: 20001, rows: [
    { key: "input", value: 10000, tenths: 500 }, { key: "output", value: 10001, tenths: 500 },
  ] });
  assert.equal(tied[0].key, "output");
});

test("trial labels name 48 V and card sockets only where supported", () => {
  const line = (d, group) => items(d).find(l => l.group === group);
  for (const d of [solo, four]) {
    const products = catalog.map(p => p.slug === d.slug ? { ...p, phantom: null } : p);
    const changed = readHardware(workbook, products, sanitizeUrl).find(p => p.slug === d.slug);
    assert.ok(line(d, "power").label.every(text => text.includes("48 V")));
    assert.ok(line(changed, "power").label.every(text => !text.includes("48 V")));
    assert.equal(line(changed, "power").cents, line(d, "power").cents);
  }
  assert.ok(line(yamaha, "record").label.every(text => /Card|カード/.test(text)));
  withCell("Hardware IO", row => row[2] === yamaha.short && row[3] === "card", "Interface", "USB-A", () => {
    const changed = read().find(p => p.slug === yamaha.slug);
    assert.ok(line(changed, "record").label.every(text => !/Card|カード/.test(text)));
    assert.equal(line(changed, "record").cents, line(yamaha, "record").cents);
  });
});

test("published estimates only use checked prices", () => {
  for (const device of readHardware(actual, catalog, sanitizeUrl)) {
    for (const { part, source } of items(device)) {
      if (part) assert.ok(["official", "findchips"].includes(source), device.slug + " " + part);
    }
  }
});

test("both method documents match the reference rates, their sources and the check date", () => {
  for (const file of ["hardware-cost.md", "hardware-cost.ja.md"]) {
    const lines = readFileSync(new URL("../docs/" + file, import.meta.url), "utf8").split(/\r?\n/);
    assert.deepEqual(lines[2].match(/\d{4}-\d{2}-\d{2}/g), [referencePricesCheckedOn], file);
    const sharc = studyDevice({ family: "SHARC DSP", documented: 1 });
    for (const { part, cents, source } of [...items(yamaha), ...items(sharc)]) {
      if (!part) continue;
      const row = lines.find(line => line.startsWith("|") && line.includes("[" + part + "]"));
      assert.ok(row.includes("|$" + (cents / 100).toFixed(2) + "|"), part);
      if (source === "findchips") assert.ok(row.includes("https://www.findchips.com/search/" + part + ")"));
      if (source === "unverified") assert.match(row, /Unverified|未確認/);
    }
  }
});

test("both translations preserve evidence, exclude catalog price from the model and disclose reference prices", () => {
  for (const d of devices) {
    const p = catalog.find(x => x.slug === d.slug);
    assert.ok(p);
    assert.throws(() => page(d, { ...p, slug: "other" }, "ja"), /Recheck evidence/);
    assert.throws(() => page({ ...d, sources: [] }, p, "en"), /Missing reference/);
    for (const lang of ["ja", "en"]) {
      const html = page(d, p, lang);
      assert.ok(html.includes(lang === "ja" ? "仮単価を加える" : "Include trial rates"));
      assert.ok(html.includes(lang === "ja" ? "固定の推定額" : "Fixed estimate"));
      assert.ok(html.includes(lang === "ja" ? "部品の単価は参考値です。" : "Component prices are for reference only."));
      assert.ok(html.includes(lang === "ja" ? "この試算は製品仕様ではありません。" : "This estimate is not a product specification."));
      for (const { part, cents, source } of items(d)) {
        if (!part) continue;
        const row = html.split('<div class="component"').find(chunk => chunk.includes("Analog Devices " + part));
        assert.ok(row.includes("https://www.analog.com/en/products/" + part.toLowerCase() + ".html"));
        assert.ok(row.includes("$" + (cents / 100).toFixed(2)));
        assert.ok(row.includes(lang === "ja" ? "比較部品です" : "for comparison only"));
        if (source === "unverified") {
          assert.ok(row.includes(lang === "ja" ? "計算例の単価（未確認）" : "Unverified example rate"));
          assert.doesNotMatch(row, /<time|Findchips|1ku List Price|公表単価/);
          continue;
        }
        const checked = lang === "ja" ? "確認日" : "Checked on";
        assert.ok(row.includes(`<time datetime="${referencePricesCheckedOn}">${checked} ${referencePricesCheckedOn}</time>`));
        if (source === "findchips") {
          assert.ok(row.includes("https://www.findchips.com/search/" + part + '"'));
          assert.ok(row.includes(lang === "ja" ? "数量1,000の参考単価" : "Reference price at 1,000 units"));
          assert.doesNotMatch(row, /1ku List Price|公表単価/);
        } else {
          assert.equal(source, "official");
          assert.ok(row.includes(lang === "ja" ? "1,000個購入時の公表単価" : "1ku List Price"));
          assert.doesNotMatch(row, /Findchips/);
        }
      }
      const heading = lang === "ja" ? "ハードウェア費の推定内訳" : "Estimated hardware cost breakdown";
      assert.ok(html.includes(`<h2 id="cost-heading">${heading}</h2>`));
      assert.ok(html.includes(`data-enclosure-cents="${enclosureCost(d)}"`));
      const enclosure = html.match(/<details [^>]*data-key="enclosure"[\s\S]*?<\/details>/)[0];
      assert.doesNotMatch(enclosure, /<input|data-cents/);
      assert.match(enclosure, /Lifetime units|累計生産台数/);
      assert.match(enclosure, /Tooling cost|金型費/);
      assert.ok(enclosure.includes(d.enclosure.units.toLocaleString("en-US")));
      assert.match(enclosure, /\$10,000/);
      assert.match(enclosure, /1 (US cents|米セント)\/cm²/);
      const note = lang === "ja"
        ? "金額が不明な部品には仮単価を使っています。各項目を開くと根拠を確認でき、一部の仮単価を変更できます。"
        : "We use trial rates for components with unknown prices. Open a row to see the evidence and edit any adjustable rates.";
      const notice = html.match(/<p class="notice">([\s\S]*?)<\/p>\s*<div class="layout">/)[1];
      assert.ok(notice.includes(`<strong class="scenario" hidden>${note}</strong>`));
      assert.equal(html.split(note).length, 2);
      const guide = html.match(/<div class="heading">([\s\S]*?)<div id="entries">/)[1];
      assert.ok(guide.includes(`<span class="base">${lang === "ja" ? "項目を開いて根拠を確認" : "Open a row to see evidence"}</span>`));
      assert.doesNotMatch(guide, /「仮単価を加える」を選ぶと|Select “Include trial rates”/);
      assert.ok(guide.includes(lang === "ja" ? "項目を開いて根拠を確認・仮単価を入力" : "Open a row to see evidence and edit trial rates"));
      for (const [, key, summary, detail] of html.matchAll(/data-key="(\w+)">\s*<summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g)) {
        const editable = detail.includes('type="number"');
        assert.equal(summary.includes(lang === "ja" ? "入力可" : "Editable"), editable, key);
        if (editable) assert.match(summary, /class="rate-tag scenario" hidden/);
      }
      const entries = [...html.matchAll(/data-key="(\w+)"/g)].map(m => m[1]);
      const slices = [...html.matchAll(/data-slice="(\w+)"/g)].map(m => m[1]);
      assert.deepEqual(slices, entries);
      const keys = calculate(items(d), false, enclosureCost(d)).rows.sort((a,b) => b.value - a.value).map(r => r.key);
      assert.deepEqual(entries.slice(0, keys.length), keys);
      const percentages = [...html.matchAll(/class="percent">([\d.]+)%/g)].map(m => Number(m[1]));
      assert.deepEqual(percentages, [...percentages].sort((a,b) => b - a));
      assert.equal((html.match(/role="alert"/g) || []).length, items(d).filter(l => !l.part).length);
      assert.doesNotMatch(html, /\s(?:on\w+|style)=|undefined|NaN/);
      for (const [,url] of d.sources) assert.ok(html.includes(url));
      assert.equal(page(d, { ...p, price: 99999, bundle: "Other" }, lang), html);
      assert.equal((html.match(/data-key="/g) || []).length, d === yamaha ? 12 : 10);
    }
  }
});

test("the estimate changes only its section and assets in both builds", async t => {
  const dir = mkdtempSync(join(tmpdir(), "estimate-output-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const variant of ["empty", "with"]) {
    const book = new ExcelJS.Workbook();
    const first = book.addWorksheet("Products");
    const selected = new Set(devices.map(d => d.short));
    const sheet = actual.worksheets[0];
    const modelIndex = sheet.getRow(1).values.indexOf("Model");
    sheet.eachRow((row, i) => {
      if (i === 1 || selected.has(row.getCell(modelIndex).value)) first.addRow(row.values);
    });
    for (const ws of workbook.worksheets) {
      const copy = book.addWorksheet(ws.name);
      ws.eachRow((row, i) => { if (i === 1 || variant === "with") copy.addRow(row.values); });
    }
    await _build(book, join(dir, variant), "2026-01-01");
  }
  const readFile = (variant, file) => readFileSync(join(dir, variant, file), "utf8");
  for (const file of ["products.json", "compare.js"])
    assert.equal(readFile("with", file), readFile("empty", file), file);
  for (const { slug } of devices) for (const prefix of ["", "ja/"]) {
    const file = prefix + "products/" + slug + "/index.html";
    const output = readFile("with", file);
    assert.match(output, /<section id="hardware-cost"/);
    assert.equal(output.replace(/<section id="hardware-cost"[^]*?<\/section>/, "")
      .replace(/<link rel="stylesheet" href="[^"]*hardware-cost\.css">/, "")
      .replace(/<script src="[^"]*hardware-cost\.js"><\/script>/, ""), readFile("empty", file), file);
  }
});

test("any model can omit signal paths, rates and assumptions", () => {
  const p = catalog.find(x => x.slug === solo.slug);
  for (const [patch, absent] of [
    [{ headphoneAmps: 0 }, "SSM6322"], [{ mic: 0 }, "SSM2019"], [{ lineDrivers: 0 }, "ADA4075-2"],
    [{ usb: 0 }, "USB audio controller"],
  ]) assert.ok(!page({ ...solo, ...patch }, p, "en").includes(absent));
  const zero = { ...solo, mic: 0, headphoneAmps: 0, lineDrivers: 0, usb: 0, adc: 0, inputStages: 0, dac: 0, inputSockets: 0, outputSockets: 0 };
  assert.doesNotMatch(page(zero, p, "en"), /NaN|Infinity|data-part="reference"/);
  const fixture = hardwareFixture(catalog);
  const sheet = fixture.getWorksheet("Hardware Assumptions");
  // Keep only the column headers.
  fixture.removeWorksheet(sheet.id);
  fixture.addWorksheet("Hardware Assumptions").addRow(workbook.getWorksheet("Hardware Assumptions").getRow(1).values);
  const row = fixture.getWorksheet("Hardware").getRow(2);
  row.getCell("I").value = "Battery";
  row.getCell("O").value = "OLED";
  const device = readHardware(fixture, catalog, sanitizeUrl).find(d => d.slug === p.slug);
  const html = page(device, p, "en");
  assert.doesNotMatch(html, /Fixed estimate|undefined|NaN|Assumed production/);
  for (const key of ["enclosure", "panel", "power"]) {
    assert.match(html.split('data-key="' + key + '"')[1].split("</details>")[0], /Unpriced/);
    assert.ok(!calculate(items(device), true, enclosureCost(device)).rows.some(r => r.key === key));
  }
});

test("a fifth product with no analogue or USB connections builds from its own records", () => {
  const p = { ...catalog.find(x => x.slug === solo.slug), brand: "Test", model: "Digital",
    slug: "test-digital", micPre: 0, hpOut: 0, lineOut: 0, mainOut: 0 };
  const book = hardwareFixture(catalog);
  book.getWorksheet("Hardware").addRow([p.brand, p.model, 100, 45, 100, null, null, null, "Battery",
    null, null, null, null, null, "Other"]);
  for (const record of ["device", "function:control", "function:mix"]) {
    book.getWorksheet("Hardware Evidence").addRow([p.brand, p.model, record, "*",
      "https://example.org/test", new Date("2026-01-01"), "Specifications", "Test", "Test"]);
  }
  const device = readHardware(book, [...catalog, p], sanitizeUrl).find(d => d.slug === p.slug);
  assert.deepEqual(items(device).map(l => l.group), ["control", "wiring"]);
  assert.doesNotThrow(() => _productPage(p, [...catalog, p], "2026-01-01", device, "ja"));
  assert.equal(enclosureCost(device), null);
});

test("the sheet sets the DSP assumption and each enclosure input independently of the slug", () => {
  const row = key => r => r[2] === solo.short && r[3] === key;
  const readSolo = () => read().find(d => d.slug === solo.slug);
  withCell("Hardware Assumptions", row("Separate DSP"), "Value", "Yes", () => {
    assert.ok(items(readSolo()).some(line => line.part === "ADAU1452"));
  });
  withCell("Hardware Assumptions", row("Lifetime Units"), "Value", 1000, () => {
    assert.equal(enclosureCost(readSolo()), enclosureCost(solo) + 990);
  });
  withCell("Hardware Assumptions", row("Tooling (USD)"), "Assumption", "Lifetime Units", () => {
    assert.throws(read, /duplicate assumption/);
  });
});

test("bad counts, routes, assumptions and field types identify the product", () => {
  const path = r => r[2] === solo.short && r[3] === "hp1";
  const enclosure = ["Lifetime Units", "Tooling (USD)", "Rate (cents/cm²)"];
  for (const one of enclosure) {
    for (const missing of [[one], enclosure.filter(name => name !== one)]) {
      const book = hardwareFixture(catalog);
      const sheet = book.getWorksheet("Hardware Assumptions");
      sheet.eachRow(row => {
        if (row.getCell(2).value === solo.short && missing.includes(row.getCell(3).value))
          row.values = [];
      });
      assert.throws(() => readHardware(book, catalog, sanitizeUrl), error => {
        assert.ok(error.message.includes(solo.slug), error.message);
        for (const name of enclosure)
          assert.equal(error.message.includes(name), missing.includes(name), error.message);
        return true;
      });
    }
  }
  const unit = r => r[2] === solo.short && r[3] === "Lifetime Units";
  for (const [sheet, match, column, value] of [
    ["Hardware IO", path, "Output Channels", 3], ["Hardware IO", path, "Sockets", -1],
    ["Hardware IO", path, "Routing", null], ["Hardware", r => r[2] === solo.short, "Width (mm)", "143"],
    ["Hardware", r => r[2] === solo.short, "Display Type", "Not a display"],
    ["Hardware Assumptions", unit, "Value", 0], ["Hardware Assumptions", unit, "Reason JA", ""],
    ["Hardware Assumptions", unit, "Assumption", "Unknown"],
  ]) withCell(sheet, match, column, value, () => assert.throws(read, /scarlett-solo|Scarlett Solo/));
});

const dist = new URL("../dist/", import.meta.url);
const built = file => readFileSync(new URL(file, dist), "utf8");

test("only products with evidence include the estimate, on both existing detail pages", { skip: !existsSync(dist) }, () => {
  const products = JSON.parse(built("products.json"));
  const covered = new Map(readHardware(actual, catalog, sanitizeUrl).map(d => [d.slug, d]));
  for (const file of ["hardware-cost.js", "hardware-cost.css"]) {
    assert.equal(existsSync(new URL(file, dist)), covered.size > 0);
  }
  for (const prefix of ["", "ja/"]) {
    for (const p of products) {
      const output = built(prefix + "products/" + p.slug + "/index.html");
      const has = covered.has(p.slug);
      for (const token of ['id="hardware-cost"', 'hardware-cost.js"', 'hardware-cost.css"']) {
        assert.equal(output.includes(token), has, p.slug + " " + token);
      }
      assert.ok(!output.includes('href="#hardware-cost"'), p.slug);
      const device = covered.get(p.slug);
      assert.equal(output.includes("data-case-cents="), !!device?.assumptions.caseBasis, p.slug);
      const assumed = device?.assumptions.caseBasis?.value === "Sheet" && !device.enclosure;
      assert.equal(output.includes("data-assumed-case-cents="), assumed, p.slug);
      if (assumed) assert.ok(output.includes(`data-assumed-case-cents="${sheetComparison(device)}"`), p.slug);
      assert.equal(output.includes("data-omit-dsp="), !!device?.assumptions.dspCount, p.slug);
      if (device?.processor) {
        const line = items(device).find(l => l.group === "mix");
        assert.ok(output.includes("Analog Devices " + line.part), p.slug);
        assert.ok(output.includes('data-qty="' + line.qty + '" data-cents="' + line.cents + '" data-part="reference" data-group="mix"'), p.slug);
      }
      assert.equal(output.includes('id="circuits-heading"'), !!device?.circuits, p.slug);
      if (device?.phoneComparison) {
        const notice = output.split('class="notice">')[1].split("</p>")[0];
        assert.ok(notice.includes(escapeHtml(device.phoneComparison[prefix ? 1 : 0])));
        assert.ok(notice.includes("source.android.com/docs/core/interaction/accessories/headset/plug-headset-spec"));
      }
      if (device?.guideOutput) {
        const notice = output.split('class="notice">')[1].split("</p>")[0];
        assert.match(notice, /\[\d+\]<\/a>(?:\s|&ensp;)+<a href="#circuits-heading">/, p.slug);
      }
      const reasons = device?.headphoneSignals ?? device?.internalSignals;
      if (reasons) {
        assert.ok(output.includes(prefix ? "モノラルかステレオかは未確認" : "may be mono or stereo"));
        assert.ok(output.includes(escapeHtml(reasons[prefix ? 1 : 0])));
        assert.ok(output.includes(device.dac + "–" + device.dacMax));
      }
      if (device?.circuits) {
        const amounts = [device, ...device.circuits.alternatives.map(({ counts }) => ({ ...device, ...counts }))]
          .map(design => calculate(items(design), false, null).total);
        const deltas = amounts.slice(1).map(n => (n < amounts[0] ? "−" : n > amounts[0] ? "+" : "") +
          "$" + (Math.abs(n - amounts[0]) / 100).toFixed(2));
        assert.deepEqual([...output.matchAll(/class="delta">([^<]+)/g)].map(m => m[1]), deltas, p.slug);
        assert.ok(output.includes(prefix ? "回路数の仮定と設計条件による差額" : "Circuit assumptions and cost differences"));
      }
      const example = bySlug.get(p.slug);
      if (!example) continue;
      const html = _productPage(p, products, "2026-01-01", example, prefix ? "ja" : "en");
      assert.ok(html.indexOf('class="spec-table"') < html.indexOf('id="hardware-cost"'));
      assert.ok(html.indexOf('id="hardware-cost"') < html.indexOf('class="compare-links"'));
      const section = html.split('id="hardware-cost"')[1].split("</section>")[0];
      assert.ok(section.includes(prefix ? "ハードウェア費の推定内訳" : "Estimated hardware cost breakdown"));
      assert.ok(!section.includes(prefix ? "Include trial rates" : "仮単価を加える"));
      const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
      assert.equal(ids.length, new Set(ids).size, p.slug);
      for (const [,id] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(id), id);
      for (const [,id] of section.matchAll(/aria-describedby="([^"]+)"/g)) assert.ok(ids.includes(id), id);
    }
    assert.doesNotMatch(built(prefix + "index.html"), /hardware-cost/);
  }
  if (covered.size) assert.equal(built("hardware-cost.js"), _hardwareScript());
});

test("the reference subtotal follows edits and reset without adding the case to the chart or tooling twice", () => {
  const events = {};
  const listen = (event, fn) => { events[event] = fn; };
  const trial = { checked: false };
  const rate = {
    defaultValue: "1.50", value: "1.50",
    get valueAsNumber() { return Number(this.value); },
    get validity() { return { valid: this.valueAsNumber >= 0 }; },
    closest: () => component, getAttribute: () => "warning", setAttribute() {}, removeAttribute() {},
  };
  const component = {
    dataset: { group: "input", qty: "2", cents: "150", part: "" },
    querySelector: s => s === "input" ? rate : {},
  };
  const reference = { dataset: { assumedCaseCents: "572" } };
  const tooling = { dataset: { caseCents: "672" } };
  const region = {
    classList: { toggle() {} }, addEventListener: listen,
    querySelector: s => s === "[data-assumed-case-cents]" ? reference :
      { dataset: { reference: "0", enclosureCents: "", missing: "Unpriced" } },
    querySelectorAll: s => ({ ".component": [component], ".component input": [rate],
      "[data-case-cents]": [tooling] })[s] || [],
  };
  const ids = { "hardware-cost": region, trial, warning: {}, mode: {}, count: {}, total: {}, extra: {},
    reset: { addEventListener: listen } };
  const document = { documentElement: { lang: "en" }, getElementById: id => ids[id] };
  new Script(_hardwareScript()).runInNewContext({ document });
  const check = (subtotal, inclusive, alternative) => {
    assert.equal(ids.total.textContent, subtotal);
    assert.equal(ids.extra.textContent, subtotal);
    assert.equal(reference.textContent, inclusive);
    assert.ok(tooling.textContent.includes("Subtotal " + alternative + " (+$6.72)"));
  };
  assert.equal(ids.total.textContent, "Unpriced");
  trial.checked = true;
  events.change({ target: trial });
  check("$3.00", "$8.72", "$9.72");
  rate.value = "4";
  events.change({ target: rate });
  check("$8.00", "$13.72", "$14.72");
  rate.value = "-1";
  events.change({ target: rate });
  check("$8.00", "$13.72", "$14.72");
  trial.checked = false;
  events.change({ target: trial });
  assert.equal(ids.total.textContent, "Unpriced");
  trial.checked = true;
  events.change({ target: trial });
  check("$8.00", "$13.72", "$14.72");
  rate.value = "0";
  events.change({ target: rate });
  check("$0.00", "$5.72", "$6.72");
  events.click();
  check("$3.00", "$8.72", "$9.72");
});

// Exercise the emitted script against one reference component and one editable line.
test("an invalid draft preserves the last accepted rate across mode changes until correction or reset", { skip: !existsSync(dist) }, () => {
  const events = {};
  const warning = {};
  const trial = { checked: false };
  const attrs = new Map([["aria-describedby", "message"]]);
  const rate = {
    value: "1.50", defaultValue: "1.50",
    get valueAsNumber() { return Number(this.value); },
    get validity() { return { valid: ["1.50", "30.00", "0"].includes(this.value) }; },
    getAttribute: key => attrs.get(key),
    setAttribute: (key, value) => attrs.set(key, value),
    removeAttribute: key => attrs.delete(key),
    closest: () => editable,
  };
  const amount = {};
  const editable = {
    dataset: { group: "input", qty: "1", cents: "150", part: "", alternatives: "3,1" },
    querySelector: selector => selector === "input" ? rate : amount,
  };
  const fixed = {
    dataset: { group: "input", qty: "1", cents: "332", part: "reference", alternatives: "1,2" },
    querySelector: selector => selector === "input" ? null : {},
  };
  const designs = [0, 1, 2].map(() => ({
    subtotal: {}, delta: {},
    querySelector(selector) { return this[selector.slice(1)]; },
  }));
  const alternative = { dataset: { caseCents: "607" } };
  const omitted = { dataset: { omitDsp: "332" } };
  const region = {
    classList: { toggle() {} },
    addEventListener: (event, fn) => { events[event] = fn; },
    querySelector: s => s === ".ledger" ? { dataset: { reference: "332", enclosureCents: "507" } } : null,
    querySelectorAll: selector => ({ ".component": [fixed, editable], ".component input": [rate], ".design": designs,
      "[data-case-cents]": [alternative], "[data-omit-dsp]": [omitted] })[selector] || [],
  };
  const ids = {
    "hardware-cost": region, trial, message: warning, mode: {}, extra: {}, total: {}, count: {},
    reset: { addEventListener: (event, fn) => { events[event] = fn; } },
  };
  const document = { documentElement: { lang: "ja" }, getElementById: id => ids[id] };
  new Script(_hardwareScript()).runInNewContext({ document });
  const change = value => {
    rate.value = value;
    events.input({ target: rate });
    events.change({ target: rate });
  };
  const checkDesigns = diff => {
    assert.equal(designs[0].subtotal.textContent, ids.total.textContent);
    assert.equal(designs[1].delta.textContent, diff);
    assert.equal(designs[2].delta.textContent, "+$3.32");
  };
  assert.equal(ids.total.textContent, "$3.32");
  checkDesigns("$0.00");
  trial.checked = true;
  events.change({ target: trial });
  assert.equal(ids.total.textContent, "$9.89");
  assert.equal(omitted.textContent, "$6.57");
  assert.equal(alternative.textContent, "筐体の比率 55.7%・小計 $10.89（+$1.00）");
  checkDesigns("+$3.00");
  change("30.00");
  assert.equal(ids.total.textContent, "$38.39");
  assert.equal(omitted.textContent, "$35.07");
  assert.equal(alternative.textContent, "筐体の比率 15.4%・小計 $39.39（+$1.00）");
  checkDesigns("+$60.00");
  change("1.234");
  assert.equal(rate.value, "1.234");
  assert.equal(attrs.get("aria-invalid"), "true");
  assert.equal(warning.hidden, false);
  assert.match(warning.textContent, /\$30\.00/);
  assert.equal(ids.total.textContent, "$38.39");
  checkDesigns("+$60.00");
  trial.checked = false;
  events.change({ target: trial });
  assert.equal(ids.total.textContent, "$3.32");
  checkDesigns("$0.00");
  trial.checked = true;
  events.change({ target: trial });
  assert.equal(amount.textContent, "$30.00");
  checkDesigns("+$60.00");
  change("0");
  checkDesigns("$0.00");
  assert.equal(amount.textContent, "$0.00");
  assert.ok(warning.hidden);
  assert.equal(attrs.has("aria-invalid"), false);
  change("-1");
  events.click();
  assert.ok(warning.hidden && trial.checked);
  assert.equal(rate.value, "1.50");
  assert.equal(ids.total.textContent, "$9.89");
  assert.equal(alternative.textContent, "筐体の比率 55.7%・小計 $10.89（+$1.00）");
  checkDesigns("+$3.00");
});

test("the optional Length column has a positive decimal rule", () => {
  const sheet = actual.getWorksheet("Hardware");
  assert.equal(sheet.getCell("T1").value, "Length (mm)");
  const rule = sheet.getCell("T2").dataValidation;
  assert.equal(rule.type, "decimal");
  assert.equal(rule.operator, "greaterThan");
  assert.deepEqual(rule.formulae, [0]);
  assert.ok(rule.allowBlank);
  assert.deepEqual(sheet.getCell("T500").dataValidation, rule);
});

test("length preserves the published pair and prices without assigning a front edge", () => {
  const book = hardwareFixture(catalog);
  const row = book.getWorksheet("Hardware").getRow(2);
  const product = catalog.find(p => p.slug === solo.slug);
  const readFirst = () => readHardware(book, catalog, sanitizeUrl)[0];
  const before = readFirst();
  assert.equal(before.slug, solo.slug);
  const [width, height, depth] = before.size;
  const costs = d => [false, true].map(mode => calculate(items(d), mode, enclosureCost(d)));
  const expected = costs(before);
  for (const [c, e, length, en, ja] of [
    [depth, null, width, "Length 143\u00a0mm, width 96\u00a0mm", "長さ 143\u00a0mm、幅 96\u00a0mm"],
    [null, width, depth, "Length 96\u00a0mm, depth 143\u00a0mm", "長さ 96\u00a0mm、奥行き 143\u00a0mm"],
  ]) {
    row.getCell("C").value = c;
    row.getCell("E").value = e;
    row.getCell("T").value = length;
    const device = readFirst();
    assert.deepEqual(areas(device.size), areas(before.size));
    assert.deepEqual(costs(device), expected);
    assert.deepEqual(device.dimensions, before.dimensions);
    for (const [lang, label] of [["en", en], ["ja", ja]]) {
      const output = page(device, product, lang);
      assert.ok(output.includes(label));
      assert.ok(output.includes(lang === "en" ? "height 46.5\u00a0mm" : "高さ 46.5\u00a0mm"));
      assert.doesNotMatch(output, /Width × height × depth|幅 × 高さ × 奥行き/);
      assert.match(output, /137\.28 cm²/);
    }
  }
  for (const [c, d, e, t] of [
    [width, height, depth, width], [width, null, null, depth], [null, height, null, depth],
    [null, height, depth, 0], [null, height, depth, -1], [width, height, null, "96"],
    [width, height, null, null],
  ]) {
    for (const [i, value] of [c, d, e].entries()) row.getCell(i + 3).value = value;
    row.getCell("T").value = t;
    assert.throws(readFirst, /dimensions|Length/);
  }
});

test("partial dimensions require a cited reason and exclude only unsupported costs", () => {
  const book = hardwareFixture(catalog);
  const hardware = book.getWorksheet("Hardware").getRow(2);
  const evidence = book.getWorksheet("Hardware Evidence");
  const readFirst = () => readHardware(book, catalog, sanitizeUrl)[0];
  const product = catalog.find(p => p.slug === solo.slug);
  const cost = (device, trial) => calculate(items(device), trial, enclosureCost(device));
  const reference = cost(solo, false);
  const board = items(solo).find(line => line.group === "wiring");
  const trialWithoutCase = calculate(items(solo), true, null).total;
  hardware.getCell("D").value = null;
  assert.throws(readFirst, /dimensions/);
  const reason = evidence.addRow([product.brand, product.model, "function:enclosure", "*",
    "https://example.org/gap", evidence.getCell("F2").value, "Physical properties",
    "Two drawings disagree.", "図面の値が一致しません。"]);
  assert.throws(readFirst, /Missing reference.*Power Source/);
  for (const key of ["Power Source", "Display Type"]) {
    evidence.addRow([product.brand, product.model, "device", key, "https://example.org/device",
      evidence.getCell("F2").value, "Specifications"]);
  }
  assert.throws(readFirst, /enclosure assumptions/i);
  book.getWorksheet("Hardware Assumptions").spliceRows(2, 3);
  const footprint = readFirst();
  assert.deepEqual(areas(footprint.size), { face: 137.28, shell: null });
  assert.deepEqual(items(footprint), items(solo));
  assert.equal(cost(footprint, true).total, trialWithoutCase);
  assert.throws(() => enclosureCost(footprint, solo.enclosure), /dimensions/);
  reason.getCell("I").value = " ";
  assert.throws(readFirst, /notes/);
  reason.getCell("I").value = "図面の値が一致しません。";
  hardware.getCell("C").value = null;
  assert.throws(readFirst, /dimensions/);
  hardware.getCell("E").value = null;
  assert.throws(readFirst, /reference/);
  evidence.getCell("D2").value = "Height (mm)";
  assert.throws(readFirst, /Unexpected device evidence/);
  evidence.spliceRows(2, 1);
  const unknown = readFirst();
  assert.deepEqual(areas(unknown.size), { face: null, shell: null });
  assert.equal(cost(unknown, true).total, trialWithoutCase - Math.round(board.qty * board.cents));
  assert.ok(!items(unknown).some(line => line.group === "wiring"));
  for (const d of [footprint, unknown]) {
    assert.equal(enclosureCost(d), null);
    assert.throws(() => enclosureCost(d, solo.enclosure), /dimensions/);
    assert.equal(cost(d, false).total, reference.total);
    assert.deepEqual(cost(d, false).rows, reference.rows);
    for (const mode of [false, true]) {
      const result = cost(d, mode);
      const priced = key => result.rows.some(r => r.key === key);
      assert.equal(priced("wiring"), mode && d === footprint);
      assert.equal(priced("enclosure"), false);
      assert.equal(sum(result.rows.map(r => r.tenths)), 1000);
    }
    for (const lang of ["ja", "en"]) {
      const html = page(d, product, lang);
      const row = key => html.split('data-key="' + key + '"')[1].split("</details>")[0];
      assert.doesNotMatch(html, /null mm|undefined|NaN|Width × height × depth|幅 × 高さ × 奥行き|split fixed/);
      assert.match(row("enclosure"), lang === "ja" ? /図面の値/ : /Two drawings/);
      assert.ok(row("enclosure").includes('href="#ref-' + d.facts.enclosure[0][0] + '"'));
      assert.doesNotMatch(row("enclosure"), /No applicable rate|適用できる単価/);
      assert.equal(row("wiring").includes('type="number"'), d === footprint);
      assert.equal(row("wiring").includes("137.28 cm²"), d === footprint);
      assert.ok(row("wiring").includes(lang === "ja" ? "未算入" : "Unpriced"));
      assert.ok(html.includes(lang === "ja" ? "筐体費" : "enclosure cost"));
    }
  }
  hardware.getCell("D").value = 10;
  assert.throws(readFirst, /dimensions/);
  for (const size of [[0, null, 20], [10, undefined, 50], [10, null, NaN], [null, null, null]]) {
    assert.throws(() => areas(size), RangeError);
  }
});

test("an earlier manual can only supplement two current output sources and is labelled in both languages", () => {
  function readCopy({ record = "function:output", section = "p. 9 — Outputs / Fig. 2.10",
    panel = "https://example.org/panel", date = "2026-01-01", duplicate = false, reuse = false } = {}) {
    const book = hardwareFixture(catalog);
    const sheet = book.getWorksheet("Hardware Evidence");
    const source = "https://copies.example.org/manual.pdf";
    const soloProduct = catalog.find(p => p.slug === solo.slug);
    const add = (...cells) => sheet.addRow([soloProduct.brand, soloProduct.model, ...cells, "Example", "Example JA"]);
    add(record, "Reprint", source + "#page=9", new Date(date), section);
    if (panel) add("function:output", "*", panel, new Date("2026-01-01"), "Panel");
    if (duplicate) add(record, "Reprint", source, new Date(date), section);
    if (reuse) add("device", "*", source + reuse, new Date(date), "Dimensions");
    return readHardware(book, catalog, sanitizeUrl).find(d => d.slug === solo.slug);
  }
  const device = readCopy();
  const p = catalog.find(p => p.slug === solo.slug);
  assert.match(page(device, p, "ja"), /旧版説明書の転載/);
  assert.match(page(device, p, "en"), /reprint of an earlier manual/);
  for (const options of [
    { record: "function:input" }, { record: "device" }, { section: "p. 9 — Outputs" }, { section: "Fig. 2.10" },
    { date: "2026-01-02" }, { panel: null }, { panel: "https://example.org/function:output#panel" },
    { duplicate: true }, { reuse: "#page=14" }, { reuse: "?download=1" },
    { panel: "https://copies.example.org/other" }, { section: "p. 0 — Fig. 2" }, { section: "p. 9 — Fig. 0" },
  ]) assert.throws(() => readCopy(options), /evidence target|manual reprint/);
});

test("phone comparisons keep unknown channels blank and charge each physical connector once", () => {
  for (const [slug, sockets, expected] of [
    ["maono-p1", [2, 4], [[2, 2, 2, 2, 1], [2, 2, 2, 4, 1]]],
    ["maono-p2", [2, 6], [[2, 2, 7, 5, 2], [3, 3, 7, 5, 2], [4, 4, 7, 5, 2]]],
    ["maono-maonocaster-e2", [3, 5], [[4, 4, 6, 4, 2], [4, 4, 5, 3, 2], [6, 6, 6, 4, 2], [6, 6, 5, 3, 2]]],
    ["roland-go-mixer-pro-x", [7, 1], [[11, 2, 2, 1, 1], [11, 11, 3, 1, 1], [11, 2, 2, 1, 2], [11, 11, 3, 1, 2]]],
  ]) {
    const { book, readOne, product } = singleProduct(slug);
    const device = readOne();
    const scoped = slug === "maono-p2" || slug === "maono-maonocaster-e2";
    assert.equal(!!device.phoneComparison, scoped);
    assert.deepEqual([device.inputSockets, device.outputSockets], sockets);
    if (scoped) {
      for (const mismatch of [{ micPre: 1 }, { hpOut: 1 }, { comboIn: 1 }, { lineOut: 0 }, { hiZ: 0 },
        { mainOut: 1, lineOut: product.lineOut + (product.mainOut ?? 0) - 1 }, { rcaIn: 1 }, { rcaOut: 1 }])
        assert.throws(() => readOne({ ...product, ...mismatch }), /catalog/);
      book.getWorksheet("Hardware IO").eachRow(row => {
        if (row.getCell(13).value === "Phone Send")
          for (const n of [7, 8, 9, 10]) assert.equal(row.getCell(n).value, null);
      });
    }
    const designs = [device, ...device.circuits.alternatives.map(a => ({ ...device, ...a.counts }))];
    assert.deepEqual(designs.map(d => [d.inputStages, d.adc, d.dac, d.lineDrivers, d.mic]), expected);
    for (const [i, d] of designs.entries()) {
      assert.equal(d.headphoneAmps, 1);
      const [inputs, adc, dac, drivers, mic] = expected[i];
      const lines = items(d);
      assert.equal(lines.find(l => l.part === "AD1938").qty, Math.ceil(Math.max(adc / 4, dac / 8)));
      for (const price of [0, 225, 150]) {
        const total = rows => calculate(rows.map(l => l.group === "input" && !l.part && l.cents === 150
          ? { ...l, cents: price } : l), true, null).total;
        const cost = (part, n) => n * lines.find(l => l.part === part).cents;
        const chips = (a, b) => Math.ceil(Math.max(a / 4, b / 8));
        const change = price * (inputs - device.inputStages) + cost("ADA4075-2", drivers - device.lineDrivers) +
          cost("SSM2019", mic - device.mic) + cost("AD1938", chips(adc, dac) - chips(device.adc, device.dac));
        assert.equal(total(lines) - total(items(device)), change);
      }
    }
  }
});

test("the TRRS exception rejects invented widths, sharing and incomplete or inconsistent designs", () => {
  for (const slug of ["maono-p2", "maono-maonocaster-e2"]) {
    const { book, readOne } = singleProduct(slug);
    const row = (name, predicate) => {
      const sheet = book.getWorksheet("Hardware " + name);
      return sheet.getRows(2, sheet.rowCount - 1).find(r => predicate(r.values));
    };
    const assumption = key => row("Assumptions", v => v[3] === key);
    const phone = row("IO", v => v[13] === "Phone Send");
    const id = phone.getCell(3).value;
    const marker = assumption("TRRS");
    const invalid = [
      [marker, 4, 2], [marker, 5, " "], [marker, 6, null],
      [phone, 4, "Headphones"], [phone, 6, 0], [phone, 7, 1], [phone, 8, 1], [phone, 9, "Independent"],
      [row("IO", v => v[13] === "Mic"), 4, "XLR"],
      [row("IO", v => v[13] === "Headphones"), 4, "Combo"],
      [row("Evidence", v => v[3] === "io:" + id && v[4] === "Role"), 4, "*"],
      [row("Stages", v => v[4] === "adc"), 5, 2],
      [row("Stages", v => v[4] === "dac"), 6, id],
      [row("Stages", v => v[4] === "dac"), 7, 8],
      [assumption("Circuit:base:drivers"), 4, 0], [assumption("Circuit:base:dac"), 4, 9],
    ];
    if (slug === "maono-p2") {
      invalid.push([assumption("Circuit:mono:in"), 4, 4], [assumption("Circuit:stereo:adc"), 4, 5],
        [row("Evidence", v => v[3] === "io:camera" && v[4] === "Output Channels"), 4, "*"],
        [row("IO", v => v[3] === "camera"), 9, "Independent"]);
    } else {
      invalid.push([row("IO", v => v[4] === "Bluetooth"), 6, 1],
        [row("Evidence", v => v[3] === "io:music" && v[4] === "Domain"), 4, "*"],
        [row("IO", v => v[13] === "Aux In"), 7, 2],
        [row("IO", v => v[13] === "Line Out"), 8, 2],
        [assumption("Circuit:mono:drivers"), 4, 2], [assumption("Circuit:wireless:adc"), 4, 5]);
    }
    for (const [r, column, replacement] of invalid) {
      const cell = r.getCell(column), saved = cell.value;
      cell.value = replacement;
      assert.throws(() => readOne(), /TRRS|circuit|signal path|routing/);
      cell.value = saved;
    }
    assert.ok(readOne().phoneComparison);
    const duplicated = ["in", "adc"].map(k => assumption("Circuit:" + (slug === "maono-p2" ? "stereo:" : "both:") + k).getCell(4));
    const original = duplicated.map(c => c.value);
    for (const cell of duplicated) cell.value = slug === "maono-p2" ? 3 : 4;
    assert.throws(() => readOne(), /repeated design|unchanged circuit/);
    duplicated.forEach((c,i) => { c.value = original[i]; });
    const sheet = book.getWorksheet("Hardware Assumptions");
    const drop = slug === "maono-p2" ? "stereo" : "both";
    for (let i = sheet.rowCount; i > 1; i--)
      if (sheet.getRow(i).getCell(3).value.startsWith("Circuit:" + drop + ":")) sheet.getRow(i).values = [];
    assert.throws(() => readOne(), /missing alternative/);
  }
});
