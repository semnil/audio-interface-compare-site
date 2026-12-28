// tests/remove-hardware-rows.test.js
// Runs tools/remove-hardware-rows.js on data/audio_interfaces.xlsx in memory and checks that the hardware rows of the
// named models go and nothing else changes: the rows below move up with their hyperlinks, only the parts of sheets that
// lost rows change, and no relationship is left without its hyperlink. Also checks the cases that stop it, and runs the
// command line on a copy of the workbook
import { test, describe, before } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import ExcelJS from "exceljs";
import { readZip, writeZip, entryText, withText, mergeFirstSheet } from "../tools/write-first-sheet.js";
import { removeHardwareRows } from "../tools/remove-hardware-rows.js";
import { hardwareColumns } from "../src/hardware-cost/evidence.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DATA = join(ROOT, "data", "audio_interfaces.xlsx");
const SHEETS = Object.keys(hardwareColumns);
const load = async (buf) => { const wb = new ExcelJS.Workbook(); await wb.xlsx.load(buf); return wb; };
const keyOf = (row) => `${row.getCell(1).text}|${row.getCell(2).text}`;
// The rows of a sheet as [key, values], a hyperlink cell's value holding its text and its address
const table = (ws) => { const out = []; ws.eachRow((row) => out.push([keyOf(row), JSON.stringify(row.values)])); return out; };
const parts = (buf) => new Map(readZip(buf).map((e) => [e.name, e]));
const edit = (buf, name, change) => writeZip(readZip(buf).map((e) => (e.name === name ? withText(e, change(entryText(e))) : e)));

describe("remove-hardware-rows: only the named models' rows go", () => {
  let input, source, models;
  before(async () => {
    const original = readFileSync(DATA), wb = await load(original), catalog = wb.worksheets[0];
    const listed = []; // models of the Hardware sheet, in its order
    wb.getWorksheet("Hardware").eachRow((row, r) => { if (r > 1) listed.push(keyOf(row)); });
    // The first and the last model of the sheet, one whose name XML escapes and one whose model name holds the separator
    models = [...new Set([listed[0], listed.find((k) => k.includes("&")), listed.find((k) => k.split("|").length > 2), listed.at(-1)])];
    assert.ok(models.length > 2 && models.every(Boolean) && listed.length > models.length, `models with the names to test: ${models}`);
    // Take them out of the catalog, as apply-product-changes.js does before this tool runs
    catalog.eachRow((row, r) => { if (r > 1 && models.includes(keyOf(row))) row.eachCell((c) => { c.value = null; }); });
    input = mergeFirstSheet(original, Buffer.from(await wb.xlsx.writeBuffer())).buffer;
    source = await load(input);
  });

  test("the rows below move up with their hyperlinks, and every other part keeps its bytes", async () => {
    const { buffer, removed, changed } = await removeHardwareRows(input, models);
    const after = await load(buffer);
    for (const ws of source.worksheets) {
      const was = table(ws), kept = SHEETS.includes(ws.name) ? was.filter(([key]) => !models.includes(key)) : was;
      assert.deepEqual(table(after.getWorksheet(ws.name)), kept, ws.name);
      if (SHEETS.includes(ws.name)) assert.equal(removed[ws.name], was.length - kept.length, ws.name);
    }
    assert.equal(removed.Hardware, models.length);
    assert.ok(removed["Hardware Evidence"] > 0);

    const a = parts(input), b = parts(buffer);
    assert.deepEqual([...b.keys()], [...a.keys()]);
    assert.deepEqual([...b].filter(([name, e]) => !e.data.equals(a.get(name).data)).map(([name]) => name).sort(), [...changed].sort());
    for (const name of changed.filter((n) => n.startsWith("xl/worksheets/sheet"))) {
      const xml = entryText(b.get(name)), last = xml.match(/<row\b[^>]*>/g).length;
      for (const [, end] of xml.matchAll(/<(?:dimension|autoFilter) ref="[A-Z]+\d+:[A-Z]+(\d+)"/g)) assert.equal(Number(end), last, `${name}: a range ends at the last row`);
      for (const [row, r] of xml.matchAll(/<row\b[^>]*?\br="(\d+)"[\s\S]*?<\/row>/g)) assert.ok([...row.matchAll(/<c\b[^>]*?\br="[A-Z]+(\d+)"/g)].every((c) => c[1] === r), `${name}: the cells of row ${r} carry its number`);
      const refs = [...xml.matchAll(/<hyperlink ref="([A-Z]+)(\d+)"/g)];
      assert.equal(new Set(refs.map((m) => m[1] + m[2])).size, refs.length, `${name}: one hyperlink for a cell`);
      assert.ok(refs.every((m) => Number(m[2]) <= last), `${name}: no hyperlink below the last row`);
      const used = [...xml.matchAll(/<hyperlink\b[^>]*r:id="([^"]+)"/g)].map((m) => m[1]).sort();
      const rels = b.get(name.replace(/([^/]+)$/, "_rels/$1.rels"));
      const held = rels ? [...entryText(rels).matchAll(/<Relationship\b[^>]*\bId="([^"]+)"[^>]*relationships\/hyperlink"|<Relationship\b[^>]*relationships\/hyperlink"[^>]*\bId="([^"]+)"/g)].map((m) => m[1] ?? m[2]).sort() : [];
      assert.deepEqual(held, used, `${name}: a relationship for each hyperlink and no other`);
    }
  });

  test("a model that still has a catalog row stops it", async () => {
    await assert.rejects(removeHardwareRows(readFileSync(DATA), models), /still has a catalog row/);
  });

  test("a model without a hardware row stops it, also beside one that has rows", async () => {
    await assert.rejects(removeHardwareRows(input, [models[0], "No Brand|No Model"]), /no hardware row for No Brand\|No Model/);
  });

  test("content the tool does not move, and a form it does not read, stop it", async () => {
    const sheet = [...parts(input).keys()].find((n) => /worksheets\/sheet\d+\.xml$/.test(n) && entryText(parts(input).get(n)).includes("<t>Width (mm)</t>"));
    assert.ok(sheet, "the part of the Hardware sheet");
    const evidence = [...parts(input).keys()].find((n) => /worksheets\/sheet\d+\.xml$/.test(n) && entryText(parts(input).get(n)).includes("<hyperlink "));
    assert.ok(evidence, "the part of a sheet with hyperlinks");
    const cases = [
      [sheet, (xml) => xml.replace("</sheetData>", '</sheetData><mergeCells count="1"><mergeCell ref="A5:B5"/></mergeCells>'), /holds something this tool does not move/],
      [sheet, (xml) => xml.replace("</sheetData>", '</sheetData><conditionalFormatting sqref="C5"><cfRule type="notContainsBlanks" priority="1"/></conditionalFormatting>'), /holds something this tool does not move/],
      [sheet, (xml) => xml.replace(/(<autoFilter ref="[A-Z]+\d+:[A-Z]+)\d+"/, '$13"'), /the autoFilter ends at row 3/],
      [sheet, (xml) => { const at = xml.lastIndexOf('<c r="C'); return xml.slice(0, at) + xml.slice(at).replace(/^<c( r="C\d+")([^>]*)>/, "<c$2$1>"); }, /does not get the address of row/],
      [evidence, (xml) => xml.replace("<hyperlink ", '<hyperlink tooltip="x" '), /a hyperlink has a form this tool does not move/],
    ];
    for (const [part, change, message] of cases) {
      const changed = edit(input, part, change);
      assert.notEqual(entryText(parts(changed).get(part)), entryText(parts(input).get(part)), `the edit for ${message} applies`);
      await assert.rejects(removeHardwareRows(changed, models), message);
    }
  });

  test("the command line writes only with --apply, and refuses a name without a model", () => {
    // Under the repository's ignored work/ directory so that the copied script resolves exceljs from node_modules
    mkdirSync(join(ROOT, "work"), { recursive: true });
    const base = mkdtempSync(join(ROOT, "work", "test-remove-hardware-rows-"));
    try {
      for (const f of ["tools/remove-hardware-rows.js", "tools/write-first-sheet.js", "src/hardware-cost"]) cpSync(join(ROOT, f), join(base, f), { recursive: true });
      const file = join(base, "data", "audio_interfaces.xlsx");
      mkdirSync(dirname(file));
      writeFileSync(file, input);
      const run = (...args) => spawnSync(process.execPath, [join(base, "tools", "remove-hardware-rows.js"), ...args], { encoding: "utf8" });

      const usage = run(models[0].split("|")[0]);
      assert.equal(usage.status, 1);
      assert.match(usage.stderr, /^usage: /);

      const dry = run(...models);
      assert.equal(dry.status, 0, dry.stderr);
      assert.match(dry.stdout, new RegExp(`^Hardware: ${models.length} rows$`, "m"));
      assert.ok(readFileSync(file).equals(input), "a dry-run leaves the file as it is");

      const applied = run(...models, "--apply");
      assert.equal(applied.status, 0, applied.stderr);
      assert.ok(!readFileSync(file).equals(input), "--apply writes the file");
      assert.match(run(...models).stderr, /no hardware row for/);
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });
});
