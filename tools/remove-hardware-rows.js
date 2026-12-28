/**
 * remove-hardware-rows.js — removes the rows of models the catalog no longer lists from the six hardware sheets of the xlsx
 *
 * usage: node tools/remove-hardware-rows.js "<Brand>|<Model>" ["<Brand>|<Model>" ...] [--apply]
 * Without --apply it is a dry-run: it prints the number of rows each sheet would lose, and writes nothing.
 * Run it after tools/apply-product-changes.js has removed the models: it stops when a model still has a catalog row,
 * and when a model has no hardware row. The first "|" ends the brand, so a model name can hold one ("Avid|Pro Tools | Carbon").
 *
 * Only the parts of the sheets that lose rows change (and the relationships of a sheet whose hyperlinks go):
 *  - the rows below a removed row move up, and the hyperlinks move with their rows
 *  - the dimension and the filter range end at the new last row
 *  - the hyperlink of a removed row goes together with its relationship
 * Every cell of a moved row must carry the address of its new row. The result is read back with exceljs, and every sheet
 * is compared with the one before without the removed rows; a difference stops the write. It also stops on a sheet that
 * holds something this tool does not move (merged cells, conditional formatting, a drawing or a table).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ExcelJS from "exceljs";
import { readZip, writeZip, entryText, withText } from "./write-first-sheet.js";
import { hardwareColumns } from "../src/hardware-cost/evidence.js";

const HARDWARE_SHEETS = Object.keys(hardwareColumns);

const keyOf = (row) => `${row.getCell(1).text}|${row.getCell(2).text}`;

// Every row of a sheet as a string of its cells' columns, values and styles; drop leaves out the rows of the models
function rowsOf(ws, drop) {
  const out = [];
  ws.eachRow({ includeEmpty: true }, (row, r) => {
    if (drop && r > 1 && drop.has(keyOf(row))) return;
    const cells = [];
    row.eachCell({ includeEmpty: true }, (c, i) => cells.push([i, c.value, c.style]));
    out.push(JSON.stringify(cells));
  });
  return out;
}

/** models: ["Brand|Model"]. Returns { buffer, removed: {sheet: rows}, changed: [part paths] } without writing anything. */
export async function removeHardwareRows(input, models) {
  const want = new Set(models);
  const entries = readZip(input).map((e) => ({ ...e }));
  const parts = new Map(entries.map((e) => [e.name, e]));
  const text = (name) => entryText(parts.get(name));
  const changed = [];
  const put = (name, xml) => {
    Object.assign(parts.get(name), withText(parts.get(name), xml));
    changed.push(name);
  };

  const before = new ExcelJS.Workbook();
  await before.xlsx.load(input);
  before.worksheets[0].eachRow((row, r) => {
    const key = keyOf(row);
    if (r > 1 && want.has(key)) throw new Error(`${key} still has a catalog row: remove it with tools/apply-product-changes.js first`);
  });

  const sheetTags = [...text("xl/workbook.xml").matchAll(/<sheet\b[^>]*>/g)].map((m) => m[0]);
  const relTags = [...text("xl/_rels/workbook.xml.rels").matchAll(/<Relationship\b[^>]*>/g)].map((m) => m[0]);
  const partOf = (name) => {
    const id = sheetTags.find((t) => t.includes(`name="${name}"`))?.match(/r:id="([^"]+)"/)?.[1];
    const target = relTags.find((t) => t.includes(`Id="${id}"`))?.match(/Target="([^"]+)"/)?.[1];
    if (!target) throw new Error(`the workbook has no "${name}" sheet`);
    return `xl/${target.replace(/^\/xl\//, "")}`;
  };

  const removed = {}, found = new Set();
  for (const name of HARDWARE_SHEETS) {
    const part = partOf(name), xml = text(part), sheet = before.getWorksheet(name);
    const start = xml.indexOf("<sheetData>") + "<sheetData>".length, end = xml.indexOf("</sheetData>");
    const rows = xml.slice(start, end).match(/<row\b[^>]*?(?:\/>|>[\s\S]*?<\/row>)/g) ?? [];
    if (rows.join("") !== xml.slice(start, end)) throw new Error(`${name}: unexpected content between the rows`);
    const moved = new Map();
    let next = 1;
    const kept = rows.map((row, i) => {
      const r = Number(row.match(/^<row\b[^>]*?\br="(\d+)"/)?.[1]);
      if (r !== i + 1) throw new Error(`${name}: row ${r} stands at position ${i + 1}`);
      const key = keyOf(sheet.getRow(r));
      if (r > 1 && want.has(key)) { found.add(key); return ""; }
      const n = next++;
      moved.set(r, n);
      if (n === r) return row;
      const up = row.replace(/^(<row\b[^>]*?\br=")\d+/, `$1${n}`).replace(/(<c r="[A-Z]+)\d+"/g, `$1${n}"`);
      // exceljs places a cell by its row and ignores the row in the cell's address, so the comparison below cannot see this
      if ((up.match(/<c\b[^>]*>/g) ?? []).some((c) => c.match(/^<c r="[A-Z]+(\d+)"/)?.[1] !== String(n))) throw new Error(`${name}: a cell of row ${r} does not get the address of row ${n}`);
      return up;
    });
    removed[name] = rows.length - moved.size;
    if (!removed[name]) continue;

    const shrink = (s, tag) => s.replace(new RegExp(`(<${tag} ref="[A-Z]+\\d+:[A-Z]+)(\\d+)"`), (_, a, last) => {
      if (Number(last) !== rows.length) throw new Error(`${name}: the ${tag} ends at row ${last}, the sheet at ${rows.length}`);
      return `${a}${moved.size}"`;
    });
    const head = shrink(xml.slice(0, start), "dimension");
    let tail = shrink(xml.slice(end), "autoFilter");
    if (/<(mergeCell|conditionalFormatting|legacyDrawing|drawing|tablePart)\b/.test(tail)) throw new Error(`${name}: the sheet holds something this tool does not move`);
    const LINK = /<hyperlink ref="([A-Z]+)(\d+)" r:id="([^"]+)"\s*\/>/g;
    if (/<hyperlink\b/.test(tail.replace(LINK, ""))) throw new Error(`${name}: a hyperlink has a form this tool does not move`);
    const dropped = new Set();
    tail = tail.replace(LINK, (tag, column, r, id) => {
      if (!moved.has(Number(r))) { dropped.add(id); return ""; }
      return tag.replace(`ref="${column}${r}"`, `ref="${column}${moved.get(Number(r))}"`);
    });
    put(part, head + kept.join("") + tail);
    if (dropped.size) {
      const relsPart = part.replace(/([^/]+)$/, "_rels/$1.rels");
      let n = 0;
      put(relsPart, text(relsPart).replace(/<Relationship\b[^>]*\/>/g, (tag) => (dropped.has(tag.match(/\bId="([^"]+)"/)[1]) ? (n++, "") : tag)));
      if (n !== dropped.size) throw new Error(`${name}: ${dropped.size} hyperlinks go but ${n} relationships`);
    }
  }
  const missing = models.filter((m) => !found.has(m));
  if (missing.length) throw new Error(`no hardware row for ${missing.join(", ")}`);

  const buffer = writeZip(entries);
  const after = new ExcelJS.Workbook();
  await after.xlsx.load(buffer);
  for (const ws of before.worksheets) {
    const a = rowsOf(ws, HARDWARE_SHEETS.includes(ws.name) ? want : null), b = rowsOf(after.getWorksheet(ws.name));
    if (a.length !== b.length || a.some((row, i) => row !== b[i])) throw new Error(`${ws.name}: the sheet read back differs from the one before without the removed rows`);
  }
  return { buffer, removed, changed };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = join(dirname(fileURLToPath(import.meta.url)), "..", "data", "audio_interfaces.xlsx");
  const args = process.argv.slice(2), models = args.filter((a) => !a.startsWith("--"));
  if (!models.length || models.some((m) => !/^[^|]+\|.+$/.test(m))) {
    console.error('usage: node tools/remove-hardware-rows.js "<Brand>|<Model>" ["<Brand>|<Model>" ...] [--apply]');
    process.exit(1);
  }
  const { buffer, removed, changed } = await removeHardwareRows(readFileSync(file), models);
  for (const [sheet, n] of Object.entries(removed)) console.log(`${sheet}: ${n} rows`);
  console.log(`Changed parts: ${changed.join(", ")}`);
  if (args.includes("--apply")) { writeFileSync(file, buffer); console.log(`Saved: ${file}`); } else console.log("Dry-run: nothing written (add --apply to write)");
}
