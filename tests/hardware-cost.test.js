import test from "node:test";
import { existsSync, readFileSync } from "node:fs";
import { Script } from "node:vm";
import assert from "node:assert/strict";
import { _productPage, _hardwareScript, _readXlsx, _escapeHtml as escapeHtml, _sanitizeUrl as sanitizeUrl } from "../src/build.js";
import ExcelJS from "exceljs";
import { hardwareFixture } from "./fixtures/hardware.js";
import { readHardware } from "../src/hardware-cost/evidence.js";
import { areas, calculate, displayRows, enclosureCost, items } from "../src/hardware-cost/model.js";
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

test("all four hardware sheets supply the calculation and the bilingual notes", () => {
  const isSolo = row => row[2] === solo.short;
  const reread = d => read().find(record => record.slug === d.slug);
  assert.equal(bySlug.size, devices.length);
  assert.deepEqual(devices.map(d => [d.capture, d.playback]), [[2,2], [4,6], [6,8], [8,12]]);
  withCell("Hardware", isSolo, "Width (mm)", 175, () => {
    const changed = reread(solo);
    assert.equal(changed.size[0], 175);
    assert.notEqual(enclosureCost(changed), enclosureCost(solo));
  });
  withCell("Hardware IO", row => isSolo(row) && row[3] === "hp1", "Sockets", 2, () => {
    const changed = reread(solo);
    assert.equal(changed.outputSockets, solo.outputSockets + 1);
    assert.equal(changed.playback, solo.playback);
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
  assert.equal(items({ ...solo, playback: 9 }).find(l => l.part === "AD1938").qty, 2);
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

test("invalid inputs fail, explicit zero differs from an excluded amount", () => {
  const lines = items(isa);
  assert.throws(() => enclosureCost({ ...isa, slug: "unknown" }), /Missing enclosure estimate/);
  for (const invalid of [{ units: 0 }, { toolingUSD: -1 }, { centsPerCm2: NaN }]) {
    assert.throws(() => enclosureCost(isa, { units: 1000, toolingUSD: 10000, centsPerCm2: 1, ...invalid }), RangeError);
  }
  assert.throws(() => calculate(lines, true, -1), RangeError);
  assert.throws(() => calculate([], false, 0), RangeError);
  assert.throws(() => areas([1,NaN,1]), RangeError);
  assert.throws(() => items({ ...solo, mic: 0 }), /Invalid cost line/);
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

test("both translations preserve evidence, exclude catalog price from the model and fail on catalog drift", () => {
  for (const d of devices) {
    const p = catalog.find(x => x.slug === d.slug);
    assert.ok(p);
    assert.throws(() => page(d, { ...p, micPre: 99 }, "ja"), /Recheck evidence/);
    assert.throws(() => page({ ...d, sources: [] }, p, "en"), /Missing reference/);
    for (const lang of ["ja", "en"]) {
      const html = page(d, p, lang);
      assert.ok(html.includes(lang === "ja" ? "仮単価を加える" : "Include trial rates"));
      assert.ok(html.includes(lang === "ja" ? "固定の推定額" : "Fixed estimate"));
      assert.ok(html.includes(lang === "ja" ? "部品の単価は参考値です。" : "Component prices are for reference only."));
      assert.doesNotMatch(html, /analog\.com|Analog Devices|1,000個購入|1,000 pieces|component price links/i);
      for (const { part } of items(d)) {
        if (part) assert.ok(!html.includes(part), `Unexpected pricing reference: ${part}`);
      }
      const heading = lang === "ja" ? "ハードウェア費の推定内訳" : "Estimated hardware cost breakdown";
      assert.ok(html.includes(`<h2 id="cost-heading">${heading}</h2>`));
      assert.ok(html.includes(`data-enclosure-cents="${enclosureCost(d)}"`));
      assert.doesNotMatch(html, /<select|Enclosure assumptions|Tooling|Lifetime units|筐体費の仮定|金型|生産台数/i);
      const enclosure = html.match(/<details [^>]*data-key="enclosure"[\s\S]*?<\/details>/)[0];
      assert.doesNotMatch(enclosure, /<input|data-cents|cm²/);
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

const dist = new URL("../dist/", import.meta.url);
const built = file => readFileSync(new URL(file, dist), "utf8");

test("only products with evidence include the estimate, on both existing detail pages", { skip: !existsSync(dist) }, () => {
  const products = JSON.parse(built("products.json"));
  const covered = new Set(readHardware(actual, catalog, sanitizeUrl).map(d => d.slug));
  for (const file of ["hardware-cost.js", "hardware-cost.css"]) {
    assert.equal(existsSync(new URL(file, dist)), covered.size > 0);
  }
  for (const prefix of ["", "ja/"]) {
    for (const p of products) {
      const output = built(prefix + "products/" + p.slug + "/index.html");
      const has = covered.has(p.slug);
      for (const token of ['id="hardware-cost"', 'href="#hardware-cost"', 'hardware-cost.js"', 'hardware-cost.css"']) {
        assert.equal(output.includes(token), has, p.slug + " " + token);
      }
      assert.equal(output.includes('class="product-links"'), has, p.slug);
      const example = bySlug.get(p.slug);
      if (!example) continue;
      const html = _productPage(p, products, "2026-01-01", example, prefix ? "ja" : "en");
      assert.match(html, /<div class="product-links"><a class="ext-link"[^>]+>[^<]+<\/a><a class="estimate-link" href="#hardware-cost">/);
      assert.ok(html.indexOf('class="spec-table"') < html.indexOf('id="hardware-cost"'));
      assert.ok(html.indexOf('id="hardware-cost"') < html.indexOf('class="compare-links"'));
      const section = html.split('id="hardware-cost"')[1].split("</section>")[0];
      assert.ok(section.includes(prefix ? "ハードウェア費の推定内訳" : "Estimated hardware cost breakdown"));
      assert.ok(!section.includes(prefix ? "Include trial rates" : "仮単価を加える"));
      assert.doesNotMatch(section, /SSM2019|AD1938|Analog Devices|toolingUSD|1,000個購入|生産台数/);
      const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
      assert.equal(ids.length, new Set(ids).size, p.slug);
      for (const [,id] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(id), id);
      for (const [,id] of section.matchAll(/aria-describedby="([^"]+)"/g)) assert.ok(ids.includes(id), id);
      const table = html.split('<table class="spec-table">')[1].split("</table>")[0];
      if (p.slug === yamaha.slug) {
        assert.doesNotMatch(table, /18-track record\/play/);
        assert.ok(table.includes("HDMI IN/THRU"));
        assert.ok(table.includes(prefix ? "USB MAIN は録音・再生ともに18トラック" : "USB MAIN records and plays 18 tracks"));
        assert.ok(table.includes(prefix ? "microSD は録音最大16トラック、再生2トラック" : "Recording to microSD supports up to 16 tracks, with 2 for playback."));
      }
      if (p.slug === isa.slug) {
        const gain = table.split("Preamp Gain Range (dB)</th>")[1].split("</td>")[0];
        assert.ok(gain.includes(prefix ? "マイク入力1・2は79" : "79 for mic inputs 1–2"));
        assert.ok(gain.includes(prefix ? "マイク入力3〜8は69" : "69 for mic inputs 3–8"));
      }
    }
    assert.doesNotMatch(built(prefix + "index.html"), /hardware-cost/);
  }
  if (covered.size) assert.equal(built("hardware-cost.js"), _hardwareScript());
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
    dataset: { group: "control", qty: "1", cents: "150", part: "" },
    querySelector: selector => selector === "input" ? rate : amount,
  };
  const fixed = {
    dataset: { group: "input", qty: "1", cents: "332", part: "reference" },
    querySelector: selector => selector === "input" ? null : {},
  };
  const region = {
    classList: { toggle() {} },
    addEventListener: (event, fn) => { events[event] = fn; },
    querySelector: () => ({ dataset: { reference: "332", enclosureCents: "507" } }),
    querySelectorAll: selector => ({ ".component": [fixed, editable], ".component input": [rate] })[selector] || [],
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
  assert.equal(ids.total.textContent, "$3.32");
  trial.checked = true;
  events.change({ target: trial });
  assert.equal(ids.total.textContent, "$9.89");
  change("30.00");
  assert.equal(ids.total.textContent, "$38.39");
  change("1.234");
  assert.equal(rate.value, "1.234");
  assert.equal(attrs.get("aria-invalid"), "true");
  assert.equal(warning.hidden, false);
  assert.match(warning.textContent, /\$30\.00/);
  assert.equal(ids.total.textContent, "$38.39");
  trial.checked = false;
  events.change({ target: trial });
  assert.equal(ids.total.textContent, "$3.32");
  trial.checked = true;
  events.change({ target: trial });
  assert.equal(amount.textContent, "$30.00");
  change("0");
  assert.equal(amount.textContent, "$0.00");
  assert.ok(warning.hidden);
  assert.equal(attrs.has("aria-invalid"), false);
  change("-1");
  events.click();
  assert.ok(warning.hidden && trial.checked);
  assert.equal(rate.value, "1.50");
  assert.equal(ids.total.textContent, "$9.89");
});
