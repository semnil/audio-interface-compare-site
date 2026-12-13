// tests/write-first-sheet.test.js
// Runs tools/write-first-sheet.js on a copy of data/audio_interfaces.xlsx and checks that a write changes only the
// first sheet's part (and the shared string table when a string is appended or the number of cells that use it
// changes, its count following the shared string cells of every sheet), that every other part keeps its
// compressed bytes, that the first sheet's string and style numbers point into the file's own tables, and that a write
// the file's tables cannot carry stops without touching the file. Also checks that no tool writes the xlsx another way
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, copyFileSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";
import ExcelJS from "exceljs";
import { readZip, entryText, writeFirstSheet } from "../tools/write-first-sheet.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DATA = join(ROOT, "data", "audio_interfaces.xlsx");
const PHANTOM = "Phantom Power (48V)";

describe("write-first-sheet: a write changes only the first sheet of the xlsx", () => {
  let base, n = 0;
  // A fresh copy of the data file, and the workbook exceljs reads from it
  const copy = async () => {
    const file = join(base, `case-${++n}.xlsx`);
    copyFileSync(DATA, file);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(file);
    return { file, wb, ws: wb.worksheets[0] };
  };
  // A copy written once with no change, so that the table's count already follows the file's cells
  const settled = async () => {
    const { file, wb } = await copy();
    await writeFirstSheet(wb, file);
    const fresh = new ExcelJS.Workbook();
    await fresh.xlsx.readFile(file);
    return { file, wb: fresh, ws: fresh.worksheets[0] };
  };
  const column = (ws, name) => {
    let col;
    ws.getRow(1).eachCell((c, i) => { if (String(c.value).trim() === name) col = i; });
    assert.ok(col, `column ${name}`);
    return col;
  };
  const firstEmptyRow = (ws, col) => {
    for (let r = 2; r <= ws.rowCount; r++) if (ws.getRow(r).getCell(col).value == null) return r;
    assert.fail("no empty cell in the column");
  };
  const reread = async (file) => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(file);
    return wb.worksheets[0];
  };
  const parts = (file) => new Map(readZip(readFileSync(file)).map((e) => [e.name, e]));
  // Names of the parts whose compressed bytes or checksum differ, and whether the part order is kept
  const diffParts = (before, after) => {
    const a = readZip(before), b = readZip(after);
    assert.deepEqual(b.map((e) => e.name), a.map((e) => e.name), "the parts and their order are kept");
    return b.filter((e, i) => !e.data.equals(a[i].data) || e.crc !== a[i].crc).map((e) => e.name);
  };

  // The shared string table's entries and attributes, and the shared string cells of every sheet
  const items = (xml) => xml.match(/<si\b[^>]*?(?:\/>|>[\s\S]*?<\/si>)/g);
  const table = (file) => {
    const all = parts(file);
    const xml = entryText(all.get("xl/sharedStrings.xml"));
    const attr = (name) => Number(xml.match(new RegExp(`<sst\\b[^>]*\\s${name}="(\\d+)"`))[1]);
    let cells = 0;
    for (const [name, e] of all) if (/^xl\/worksheets\/[^/]+\.xml$/.test(name)) cells += (entryText(e).match(/<c\b[^>]*?\st="s"/g) ?? []).length;
    return { items: items(xml), count: attr("count"), uniqueCount: attr("uniqueCount"), cells };
  };

  before(() => {
    mkdirSync(join(ROOT, "work"), { recursive: true });
    base = mkdtempSync(join(ROOT, "work", "test-write-first-sheet-"));
  });
  after(() => { if (base) rmSync(base, { recursive: true, force: true }); });

  test("a blank cell set to a string the table has keeps the table's entries and counts the cell", async () => {
    const { file, wb, ws } = await copy();
    const before = readFileSync(file), was = table(file);
    const col = column(ws, PHANTOM), row = firstEmptyRow(ws, col);
    ws.getRow(row).getCell(col).value = "Yes";
    assert.deepEqual((await writeFirstSheet(wb, file)).sort(), ["xl/sharedStrings.xml", "xl/worksheets/sheet1.xml"]);
    assert.deepEqual(diffParts(before, readFileSync(file)).sort(), ["xl/sharedStrings.xml", "xl/worksheets/sheet1.xml"]);
    const now = table(file);
    assert.deepEqual(now.items, was.items, "no entry is added or moved");
    assert.equal(now.uniqueCount, was.items.length);
    assert.equal(now.cells, was.cells + 1);
    assert.equal(now.count, now.cells, "count is the shared string cells of every sheet");
    assert.equal((await reread(file)).getRow(row).getCell(col).value, "Yes");
  });

  test("a cleared string cell lowers the table's count", async () => {
    const { file, wb, ws } = await copy();
    const was = table(file);
    const col = column(ws, "Notes");
    assert.equal(typeof ws.getRow(2).getCell(col).value, "string", "the cell holds a string");
    ws.getRow(2).getCell(col).value = null;
    await writeFirstSheet(wb, file);
    const now = table(file);
    assert.deepEqual(now.items, was.items, "the table keeps its entries");
    assert.equal(now.cells, was.cells - 1);
    assert.equal(now.count, now.cells);
    assert.equal((await reread(file)).getRow(2).getCell(col).value, null);
  });

  test("a string replaced by another string the table has changes only the first sheet's part", async () => {
    const { file, wb, ws } = await settled();
    const before = readFileSync(file);
    const col = column(ws, "Model");
    const other = ws.getRow(3).getCell(col).value;
    assert.notEqual(ws.getRow(2).getCell(col).value, other, "rows 2 and 3 have different models");
    ws.getRow(2).getCell(col).value = other;
    assert.deepEqual(await writeFirstSheet(wb, file), ["xl/worksheets/sheet1.xml"]);
    assert.deepEqual(diffParts(before, readFileSync(file)), ["xl/worksheets/sheet1.xml"]);
    const now = table(file);
    assert.equal(now.count, now.cells);
    assert.equal((await reread(file)).getRow(2).getCell(col).value, other);
  });

  test("a new string is appended to the shared string table, which keeps its earlier entries", async () => {
    const { file, wb, ws } = await copy();
    const before = readFileSync(file);
    const sstBefore = entryText(parts(file).get("xl/sharedStrings.xml"));
    const value = "write-first-sheet: a string the table does not have";
    assert.ok(!sstBefore.includes(value), "the string is new to the table");
    const col = column(ws, "Notes");
    ws.getRow(2).getCell(col).value = value;
    assert.deepEqual((await writeFirstSheet(wb, file)).sort(), ["xl/sharedStrings.xml", "xl/worksheets/sheet1.xml"]);
    assert.deepEqual(diffParts(before, readFileSync(file)).sort(), ["xl/sharedStrings.xml", "xl/worksheets/sheet1.xml"]);
    const after = parts(file);
    const sst = entryText(after.get("xl/sharedStrings.xml"));
    const old = items(sstBefore), now = items(sst);
    assert.deepEqual(now.slice(0, old.length), old, "earlier entries keep their numbers");
    assert.equal(now.length, old.length + 1);
    assert.match(sst, new RegExp(`uniqueCount="${now.length}"`));
    let refs = 0;
    for (const [name, e] of after) if (/^xl\/worksheets\/[^/]+\.xml$/.test(name)) refs += (entryText(e).match(/<c\b[^>]*?\st="s"/g) ?? []).length;
    assert.match(sst, new RegExp(`\\scount="${refs}"`));
    assert.equal((await reread(file)).getRow(2).getCell(col).value, value);
  });

  test("a style the file's table has under another number is written with the file's number", async () => {
    const { file, wb, ws } = await settled();
    const before = readFileSync(file);
    // The link style of the hardware sheets, in the file's own style table: the underlined font, centred vertically
    const styles = entryText(parts(file).get("xl/styles.xml"));
    const fonts = styles.match(/<fonts\b[\s\S]*?<\/fonts>/)[0].match(/<font\b[\s\S]*?<\/font>/g);
    const linkFont = fonts.findIndex((f) => /<u\/>/.test(f));
    const xfs = styles.match(/<cellXfs\b[\s\S]*?<\/cellXfs>/)[0].match(/<xf\b[^>]*?(?:\/>|>[\s\S]*?<\/xf>)/g);
    const want = xfs.findIndex((x) => x.includes(`fontId="${linkFont}"`) && /<alignment vertical="center"\/>/.test(x));
    assert.ok(linkFont > 0 && want > 0, "the file has the link style");
    const cell = ws.getRow(3).getCell(column(ws, "Notes"));
    // A new style object (exceljs shares one style object among cells). exceljs calls the vertical centre "middle"
    cell.style = {
      font: { underline: true, color: { argb: "FF0563C1" }, family: 2, scheme: "minor", size: 11, name: "Calibri" },
      alignment: { vertical: "middle" },
    };
    // exceljs numbers the styles in the order the sheets use them, so it gives this one another number than the file
    const own = entryText(readZip(Buffer.from(await wb.xlsx.writeBuffer())).find((e) => e.name === "xl/worksheets/sheet1.xml"));
    assert.doesNotMatch(own, new RegExp(`<c r="${cell.address}" s="${want}"`), "exceljs numbers the style differently");
    await writeFirstSheet(wb, file);
    assert.deepEqual(diffParts(before, readFileSync(file)), ["xl/worksheets/sheet1.xml"], "the style table is not touched");
    const sheet = entryText(parts(file).get("xl/worksheets/sheet1.xml"));
    assert.match(sheet, new RegExp(`<c r="${cell.address}" s="${want}"`));
    const back = (await reread(file)).getCell(cell.address);
    assert.equal(back.font.underline, true);
    assert.equal(back.font.color.argb, "FF0563C1");
    assert.equal(back.alignment.vertical, "middle");
  });

  test("a style the file's table lacks stops the write and leaves the file as it was", async () => {
    const { file, wb, ws } = await copy();
    const before = readFileSync(file);
    ws.getRow(2).getCell(1).style = { font: { bold: true, color: { argb: "FFFF0000" }, size: 31 } };
    await assert.rejects(writeFirstSheet(wb, file), /cell style the file's style table does not have/);
    assert.ok(readFileSync(file).equals(before));
  });

  test("a hyperlink in the first sheet stops the write and leaves the file as it was", async () => {
    const { file, wb, ws } = await copy();
    const before = readFileSync(file);
    ws.getRow(2).getCell(column(ws, "Notes")).value = { text: "link", hyperlink: "https://example.com/" };
    await assert.rejects(writeFirstSheet(wb, file), /first sheet has relationships/);
    assert.ok(readFileSync(file).equals(before));
  });
});

test("no tool writes the xlsx with exceljs's own writer", () => {
  const files = [];
  const walk = (dir) => {
    for (const d of readdirSync(dir, { withFileTypes: true })) {
      if (d.name === "work" || d.name === "node_modules") continue;
      const p = join(dir, d.name);
      if (d.isDirectory()) walk(p);
      else if (/\.(c|m)?js$/.test(d.name)) files.push(p);
    }
  };
  walk(join(ROOT, "tools"));
  const writers = files.filter((f) => /\.xlsx\.write(File|Buffer)\(/.test(readFileSync(f, "utf8"))).map((f) => relative(ROOT, f));
  assert.deepEqual(writers, ["tools/write-first-sheet.js"]);
});
