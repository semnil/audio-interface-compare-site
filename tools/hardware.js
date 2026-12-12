// Read-only staging for hardware research. Keep proposals independent of first-sheet verification results.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { _readXlsx, _sanitizeUrl } from "../src/build.js";
import { hardwareColumns } from "../src/hardware-cost/evidence.js";

const key = row => JSON.stringify([row.Brand, row.Model]);
const fields = {
  device: hardwareColumns.Hardware.slice(2),
  io: hardwareColumns["Hardware IO"].slice(3),
  part: hardwareColumns["Hardware Parts"].slice(3),
};

function validValue(name, value) {
  const choices = {
    Domain: ["Analog", "USB", "Digital", "Media", "Video", "Power", "Clock"],
    Routing: ["Independent", "Shared", "Parallel", "Switched", "Exclusive"],
    "Power Source": ["USB", "USB or DC", "DC", "AC", "Battery", "Other"],
    "Adapter Included": ["Yes", "No"],
  };
  if (Object.hasOwn(choices, name)) return choices[name].includes(value);
  if (["Sockets", "Input Channels", "Output Channels", "ADC Channels", "DAC Channels", "Knobs", "Buttons", "Encoders"].includes(name))
    return Number.isSafeInteger(value) && value >= 0;
  if (["Layers", "Quantity"].includes(name)) return Number.isSafeInteger(value) && value > 0;
  if (name === "Mic Gain (dB)") return Number.isFinite(value) && value >= 0;
  if (name.includes("(")) return Number.isFinite(value) && value > 0;
  return typeof value === "string" && value.trim() !== "";
}

export function audit(targets, batch) {
  const known = new Map(targets.map(t => [key(t), t]));
  const seen = new Set(), counts = {}, conflicts = [], incomplete = [];
  let candidates = 0, withValues = 0;
  for (const row of batch) {
    const id = key(row);
    const fail = reason => { throw new Error(id + ": " + reason); };
    if (!known.has(id) || seen.has(id)) fail("unknown or duplicate product");
    seen.add(id);
    if (row.url !== known.get(id).url) fail("product URL changed");
    const { status, observations, reason } = row;
    if (!["partial", "not_stated", "unavailable", "refused"].includes(status) || !reason ||
        !Array.isArray(observations) || (status === "partial") !== (observations.length > 0))
      fail("invalid outcome");
    counts[status] = (counts[status] || 0) + 1;
    if (observations.length) withValues++;
    const values = new Map(), paths = new Map(), evidence = new Set();
    for (const item of observations) {
      const { record, field, value, source, checked, section, quote } = item;
      if (!/^(device|(io|part):[a-z0-9-]+)$/.test(record) || !fields[record.split(":")[0]].includes(field))
        fail("unknown record or field " + record + " " + field);
      if (!validValue(field, value)) fail("invalid value for " + field);
      if (!_sanitizeUrl(source) || !/^\d{4}-\d{2}-\d{2}$/.test(checked) || !Number.isFinite(Date.parse(checked)) ||
          new Date(checked).toISOString().slice(0, 10) !== checked || !section?.trim() || !quote?.trim()) fail("missing or invalid evidence");
      const signature = JSON.stringify([record, field, source, checked, section, value]);
      if (evidence.has(signature)) fail("duplicate evidence");
      evidence.add(signature);
      const name = record + "/" + field;
      if (values.has(name) && values.get(name) !== value) conflicts.push([row.Brand, row.Model, name]);
      values.set(name, value);
      if (record.startsWith("io:")) paths.set(record.slice(3), values.get(record + "/Shared With"));
      candidates++;
    }
    for (const [path, parent] of paths) {
      const visited = new Set([path]);
      for (let p = parent; p; p = paths.get(p)) {
        if (!paths.has(p) || visited.has(p)) fail("missing or cyclic shared path " + p);
        visited.add(p);
      }
      const routing = values.get("io:" + path + "/Routing");
      if (!!parent !== (!!routing && routing !== "Independent")) fail("inconsistent routing " + path);
    }
    const missing = fields.device.filter(field => !values.has("device/" + field));
    if (missing.length) incomplete.push({ Brand: row.Brand, Model: row.Model, missing });
  }
  const missingProducts = targets.filter(t => !seen.has(key(t)));
  return { products: seen.size, withValues, candidates, counts, missingProducts, conflicts, incomplete };
}

async function main() {
  const [mode, file] = process.argv.slice(2);
  const targets = (await _readXlsx()).map(p => ({ Brand: p.brand, Model: p.model, url: p.url, slug: p.slug }));
  if (mode === "targets") return console.log(JSON.stringify({ fields, targets }, null, 2));
  if (mode !== "check" || !file) throw new Error("Usage: node tools/hardware.js targets | check <batch.json>");
  const report = audit(targets, JSON.parse(readFileSync(file, "utf8")));
  console.log(JSON.stringify(report, null, 2));
  if (report.missingProducts.length || report.conflicts.length) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
