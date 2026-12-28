/**
 * write-first-sheet.js — writes the first sheet of a workbook exceljs edited back into the xlsx, leaving every other part as it is
 *
 * The tools that go through this file change only the first sheet of data/audio_interfaces.xlsx, but exceljs's writeFile
 * writes every part of the workbook again: the strings of the hardware sheets move into the shared string table, the style table
 * is reordered and the XML of every sheet changes. writeFirstSheet(workbook, file) takes the first sheet's XML from
 * what exceljs writes and puts it into the file as it is on disk:
 *  - every other part keeps its bytes, compressed bytes included, and the parts keep their order
 *  - the shared string and style numbers in the first sheet are renumbered into the file's own tables. A string the
 *    file's table lacks is appended to it, so the strings already there keep their numbers; a style the file's table
 *    lacks stops the write
 *  - the shared string table's count is set to the shared string cells of every sheet, so the table changes when the
 *    first sheet gains or loses such a cell, as well as when a string is appended
 *  - the result is read back with exceljs, and every cell of its first sheet, value and style, is compared with the
 *    first sheet exceljs wrote; a difference stops the write
 * It also stops without writing when the first sheet has relationships (hyperlinks, comments, drawings), when a defined
 * name that refers to the first sheet differs from the one exceljs writes, or when the first sheet's name differs.
 * The zip is read and written with node:zlib (no zip64, no encryption).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { inflateRawSync, deflateRawSync } from "node:zlib";
import { posix } from "node:path";
import ExcelJS from "exceljs";

// ── zip ──

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// Entries in central directory order: { name, method, crc, compressedSize, size, data (compressed), ... }
export function readZip(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 0xffff); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("not a zip file (no end of central directory)");
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  if (count === 0xffff || p === 0xffffffff) throw new Error("zip64 is not supported");
  const entries = [];
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error("zip central directory is damaged");
    const nameLen = buf.readUInt16LE(p + 28), extraLen = buf.readUInt16LE(p + 30), commentLen = buf.readUInt16LE(p + 32);
    const e = {
      versionMadeBy: buf.readUInt16LE(p + 4),
      versionNeeded: buf.readUInt16LE(p + 6),
      flags: buf.readUInt16LE(p + 8),
      method: buf.readUInt16LE(p + 10),
      time: buf.readUInt16LE(p + 12),
      date: buf.readUInt16LE(p + 14),
      crc: buf.readUInt32LE(p + 16),
      compressedSize: buf.readUInt32LE(p + 20),
      size: buf.readUInt32LE(p + 24),
      internalAttr: buf.readUInt16LE(p + 36),
      externalAttr: buf.readUInt32LE(p + 38),
      name: buf.toString("utf8", p + 46, p + 46 + nameLen),
      extra: buf.subarray(p + 46 + nameLen, p + 46 + nameLen + extraLen),
      comment: buf.subarray(p + 46 + nameLen + extraLen, p + 46 + nameLen + extraLen + commentLen),
    };
    if (e.flags & 1) throw new Error(`zip entry ${e.name} is encrypted`);
    if (e.compressedSize === 0xffffffff || e.size === 0xffffffff) throw new Error("zip64 is not supported");
    const local = buf.readUInt32LE(p + 42);
    if (buf.readUInt32LE(local) !== 0x04034b50) throw new Error(`zip local header of ${e.name} is damaged`);
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    e.data = buf.subarray(start, start + e.compressedSize);
    entries.push(e);
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

export function entryText(e) {
  if (e.method === 0) return e.data.toString("utf8");
  if (e.method === 8) return inflateRawSync(e.data).toString("utf8");
  throw new Error(`zip entry ${e.name} uses compression method ${e.method}`);
}

// An entry with new content, keeping the name, times and attributes of e
export function withText(e, text) {
  const raw = Buffer.from(text, "utf8");
  const data = deflateRawSync(raw);
  return { ...e, method: 8, versionNeeded: Math.max(e.versionNeeded, 20), flags: e.flags & ~0x8, crc: crc32(raw), size: raw.length, compressedSize: data.length, data };
}

// Sizes go in the local headers, so no entry carries a data descriptor (flag bit 3 is cleared)
export function writeZip(entries) {
  const locals = [], centrals = [];
  let offset = 0;
  for (const e of entries) {
    const name = Buffer.from(e.name, "utf8");
    const flags = e.flags & ~0x8;
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(e.versionNeeded, 4);
    lh.writeUInt16LE(flags, 6);
    lh.writeUInt16LE(e.method, 8);
    lh.writeUInt16LE(e.time, 10);
    lh.writeUInt16LE(e.date, 12);
    lh.writeUInt32LE(e.crc, 14);
    lh.writeUInt32LE(e.compressedSize, 18);
    lh.writeUInt32LE(e.size, 22);
    lh.writeUInt16LE(name.length, 26);
    lh.writeUInt16LE(0, 28);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(e.versionMadeBy, 4);
    ch.writeUInt16LE(e.versionNeeded, 6);
    ch.writeUInt16LE(flags, 8);
    ch.writeUInt16LE(e.method, 10);
    ch.writeUInt16LE(e.time, 12);
    ch.writeUInt16LE(e.date, 14);
    ch.writeUInt32LE(e.crc, 16);
    ch.writeUInt32LE(e.compressedSize, 20);
    ch.writeUInt32LE(e.size, 24);
    ch.writeUInt16LE(name.length, 28);
    ch.writeUInt16LE(e.extra.length, 30);
    ch.writeUInt16LE(e.comment.length, 32);
    ch.writeUInt16LE(0, 34);
    ch.writeUInt16LE(e.internalAttr, 36);
    ch.writeUInt32LE(e.externalAttr, 38);
    ch.writeUInt32LE(offset, 42);
    locals.push(lh, name, e.data);
    centrals.push(ch, name, e.extra, e.comment);
    offset += lh.length + name.length + e.data.length;
  }
  const central = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(central.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, central, end]);
}

// ── XML ──

const decode = (s) => s.replace(/&(lt|gt|quot|apos|amp);/g, (_, n) => ({ lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" })[n]);

function attrsOf(s) {
  const out = {};
  for (const m of s.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) out[m[1]] = decode(m[2] ?? m[3]);
  return out;
}

// Element tree of an XML document; text is kept per node
function parseXml(xml) {
  const root = { name: "", attrs: {}, children: [], text: "" };
  const stack = [root];
  for (const m of xml.matchAll(/<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|<\?[\s\S]*?\?>|<!--[\s\S]*?-->|([^<]+)/g)) {
    const top = stack[stack.length - 1];
    if (m[5] !== undefined) { top.text += m[5]; continue; }
    if (m[2] === undefined) continue;
    if (m[1]) { stack.pop(); continue; }
    const node = { name: m[2], attrs: attrsOf(m[3]), children: [], text: "" };
    top.children.push(node);
    if (!m[4]) stack.push(node);
  }
  return root;
}
const child = (node, name) => node?.children.find((c) => c.name === name);
const kids = (node, name) => node ? node.children.filter((c) => c.name === name) : [];

// The same element written by two writers (attribute and child order differ) gives the same string
function canon(node) {
  if (!node) return "";
  const attrs = Object.keys(node.attrs).sort().map((k) => `${k}=${JSON.stringify(node.attrs[k])}`).join(" ");
  return `<${node.name} ${attrs}>${node.text.trim()}${node.children.map(canon).sort().join("")}</${node.name}>`;
}

// One key per cellXfs entry: number format, font, fill, border and the alignment / protection children
function styleKeys(stylesXml) {
  const sheet = child(parseXml(stylesXml), "styleSheet");
  const fmts = new Map(kids(child(sheet, "numFmts"), "numFmt").map((n) => [Number(n.attrs.numFmtId), n.attrs.formatCode]));
  const fonts = kids(child(sheet, "fonts"), "font");
  const fills = kids(child(sheet, "fills"), "fill");
  const borders = kids(child(sheet, "borders"), "border");
  return kids(child(sheet, "cellXfs"), "xf").map((xf) => {
    const a = xf.attrs, id = Number(a.numFmtId ?? 0);
    return [
      fmts.has(id) ? `code:${fmts.get(id)}` : `id:${id}`,
      canon(fonts[Number(a.fontId ?? 0)]),
      canon(fills[Number(a.fillId ?? 0)]),
      canon(borders[Number(a.borderId ?? 0)]),
      xf.children.map(canon).sort().join(""),
    ].join("|");
  });
}

const sharedItems = (sstXml) => sstXml.match(/<si\b[^>]*?(?:\/>|>[\s\S]*?<\/si>)/g) ?? [];

function setAttr(tag, name, value) {
  const re = new RegExp(`(\\s${name}\\s*=\\s*)(?:"[^"]*"|'[^']*')`);
  return re.test(tag) ? tag.replace(re, `$1"${value}"`) : tag;
}

// ── workbook parts ──

// Path of the first sheet's part and its name, from xl/workbook.xml and its relationships
function firstSheet(parts) {
  const wb = parseXml(parts.get("xl/workbook.xml"));
  const sheet = kids(child(child(wb, "workbook"), "sheets"), "sheet")[0];
  if (!sheet) throw new Error("the workbook has no sheet");
  const rid = Object.entries(sheet.attrs).find(([k]) => /(^|:)id$/.test(k))?.[1];
  const rels = parseXml(parts.get("xl/_rels/workbook.xml.rels"));
  const rel = kids(child(rels, "Relationships"), "Relationship").find((r) => r.attrs.Id === rid);
  if (!rel) throw new Error(`the first sheet's relationship ${rid} is missing`);
  const target = rel.attrs.Target;
  const path = target.startsWith("/") ? target.slice(1) : posix.normalize(posix.join("xl", target));
  return { name: sheet.attrs.name, path };
}

// Defined names that refer to the first sheet (by name or by localSheetId 0), decoded
function namesOf(workbookXml, sheetName) {
  const wb = parseXml(workbookXml);
  return kids(child(child(wb, "workbook"), "definedNames"), "definedName")
    .map((d) => ({ attrs: canon({ ...d, text: "", children: [] }), text: decode(d.text).trim(), local: d.attrs.localSheetId }))
    .filter((d) => d.local === "0" || d.text.includes(`'${sheetName}'!`) || d.text.includes(`${sheetName}!`))
    .map((d) => `${d.attrs}${d.text}`)
    .sort();
}

const relsPath = (path) => `${posix.dirname(path)}/_rels/${posix.basename(path)}.rels`;

/**
 * The bytes of original with its first sheet replaced by the first sheet of generated (both whole xlsx files).
 * Returns { buffer, changed: [part paths whose content changed] }.
 */
export function mergeFirstSheet(original, generated) {
  const origEntries = readZip(original);
  const genEntries = readZip(generated);
  const text = (entries) => new Map(entries.filter((e) => e.name.endsWith(".xml") || e.name.endsWith(".rels")).map((e) => [e.name, entryText(e)]));
  const orig = text(origEntries), gen = text(genEntries);

  const o = firstSheet(orig), g = firstSheet(gen);
  if (o.name !== g.name) throw new Error(`the first sheet is "${o.name}" in the file but "${g.name}" in the workbook`);
  if (orig.has(relsPath(o.path)) || gen.has(relsPath(g.path))) {
    throw new Error("the first sheet has relationships (hyperlinks, comments or drawings), which this writer does not carry");
  }
  if (namesOf(orig.get("xl/workbook.xml"), o.name).join("\n") !== namesOf(gen.get("xl/workbook.xml"), g.name).join("\n")) {
    throw new Error("a defined name that refers to the first sheet differs from the one exceljs writes");
  }

  // Shared strings: generated number → number in the file's table, appending what the table lacks
  const sstPath = "xl/sharedStrings.xml";
  const origItems = orig.has(sstPath) ? sharedItems(orig.get(sstPath)) : null;
  const genItems = gen.has(sstPath) ? sharedItems(gen.get(sstPath)) : [];
  const itemIndex = new Map();
  (origItems ?? []).forEach((s, i) => { if (!itemIndex.has(s)) itemIndex.set(s, i); });
  const appended = [];
  const stringNumber = (n) => {
    const item = genItems[Number(n)];
    if (item === undefined) throw new Error(`the first sheet refers to shared string ${n}, which exceljs did not write`);
    if (!origItems) throw new Error("the file has no shared string table");
    if (!itemIndex.has(item)) { itemIndex.set(item, origItems.length + appended.length); appended.push(item); }
    return itemIndex.get(item);
  };

  // Styles: generated number → a number in the file's table with the same format, font, fill, border and alignment
  const origKeys = styleKeys(orig.get("xl/styles.xml"));
  const genKeys = styleKeys(gen.get("xl/styles.xml"));
  const styleNumber = (n) => {
    const key = genKeys[Number(n)];
    if (key === undefined) throw new Error(`the first sheet refers to style ${n}, which exceljs did not write`);
    if (origKeys[Number(n)] === key) return Number(n);
    const i = origKeys.indexOf(key);
    if (i < 0) throw new Error(`the first sheet uses a cell style the file's style table does not have (exceljs style ${n})`);
    return i;
  };

  let sheetXml = gen.get(g.path)
    .replace(/<c\b([^>]*?)(\/>|>([\s\S]*?)<\/c>)/g, (m, attrs, tail, body) => {
      const a = attrsOf(attrs);
      let start = a.s !== undefined ? setAttr(`<c${attrs}`, "s", styleNumber(a.s)) : `<c${attrs}`;
      if (a.t === "s" && body !== undefined) body = body.replace(/<v>(\d+)<\/v>/, (_, n) => `<v>${stringNumber(n)}</v>`);
      return body !== undefined ? `${start}>${body}</c>` : `${start}${tail}`;
    })
    .replace(/<row\b[^>]*>/g, (tag) => { const a = attrsOf(tag); return a.s !== undefined ? setAttr(tag, "s", styleNumber(a.s)) : tag; })
    .replace(/<col\b[^>]*>/g, (tag) => { const a = attrsOf(tag); return a.style !== undefined ? setAttr(tag, "style", styleNumber(a.style)) : tag; });

  const replaced = new Map([[o.path, sheetXml]]);
  if (origItems) {
    const sst = orig.get(sstPath);
    const items = origItems.length + appended.length;
    // count is the number of shared string cells in every sheet of the result: it changes whenever the first sheet
    // gains or loses such a cell, whether or not a string is appended
    let refs = 0;
    for (const [name, xml] of orig) {
      if (!/^xl\/worksheets\/[^/]+\.xml$/.test(name)) continue;
      refs += ((name === o.path ? sheetXml : xml).match(/<c\b[^>]*?\st\s*=\s*["']s["']/g) ?? []).length;
    }
    const close = sst.lastIndexOf("</sst>");
    let out = appended.length ? sst.slice(0, close) + appended.join("") + sst.slice(close) : sst;
    out = out.replace(/<sst\b[^>]*>/, (tag) => setAttr(setAttr(tag, "uniqueCount", items), "count", refs));
    replaced.set(sstPath, out);
  }

  const changed = [];
  const entries = origEntries.map((e) => {
    if (!replaced.has(e.name)) return e;
    const next = replaced.get(e.name);
    if (next === orig.get(e.name)) return e;
    changed.push(e.name);
    return withText(e, next);
  });
  return { buffer: writeZip(entries), changed };
}

// Sorted-key JSON, so that two objects with the same content give the same string
function stable(v) {
  if (v instanceof Date) return JSON.stringify(v.toISOString());
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  if (v && typeof v === "object") return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(",")}}`;
  return JSON.stringify(v ?? null);
}

async function firstSheetCells(buf) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const ws = wb.worksheets[0];
  const cells = [];
  ws.eachRow({ includeEmpty: true }, (row, r) => {
    row.eachCell({ includeEmpty: true }, (cell, c) => cells.push([r, c, cell.value, cell.style]));
  });
  return stable({ name: ws.name, rows: ws.rowCount, cols: ws.columnCount, cells });
}

/**
 * Writes the first sheet of workbook (an exceljs Workbook read from file) into file. Returns the part paths that changed.
 * Throws, writing nothing, when the result would not read back as the first sheet exceljs writes.
 */
export async function writeFirstSheet(workbook, file) {
  const original = readFileSync(file);
  const generated = Buffer.from(await workbook.xlsx.writeBuffer());
  const { buffer, changed } = mergeFirstSheet(original, generated);
  if (await firstSheetCells(buffer) !== await firstSheetCells(generated)) {
    throw new Error("the merged file does not read back as the first sheet exceljs wrote; nothing was written");
  }
  writeFileSync(file, buffer);
  return changed;
}
