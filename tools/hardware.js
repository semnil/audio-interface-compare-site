// Read-only staging for hardware research. Keep proposals independent of first-sheet verification results.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { _readXlsx, _sanitizeUrl } from "../src/build.js";
import { deviceDimensions, hardwareColumns, validValue } from "../src/hardware-cost/evidence.js";

import { stageCounts } from "../src/hardware-cost/stages.js";

const key = row => JSON.stringify([row.Brand, row.Model]);
const circuitFields = hardwareColumns["Hardware Assumptions"].slice(2);
const fields = {
  device: hardwareColumns.Hardware.slice(2),
  io: hardwareColumns["Hardware IO"].slice(3),
  stage: hardwareColumns["Hardware Stages"].slice(3),
  part: hardwareColumns["Hardware Parts"].slice(3),
};

function checkDimensionEvidence(device, observations, model) {
  const { lengthWith } = deviceDimensions(device, model);
  const required = lengthWith
    ? ["Length (mm)", "Height (mm)", lengthWith === "width" ? "Width (mm)" : "Depth (mm)"]
    : ["Width (mm)", "Depth (mm)"];
  const locations = new Map();
  for (const { record, field, source, checked, section } of observations) {
    if (record !== "device" || !required.includes(field)) continue;
    const location = JSON.stringify([source, checked, section]);
    if (!locations.has(location)) locations.set(location, new Set());
    const found = locations.get(location);
    found.add(field);
    if (found.size === required.length) return;
  }
  throw new Error("Missing common source for dimensions");
}

export function audit(targets, batch) {
  const known = new Map(targets.map(t => [key(t), t]));
  const seen = new Set(), counts = {}, conflicts = [], incomplete = [];
  const unresolvedStages = [], unresolvedDimensions = [];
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
    const io = new Map(), stages = new Map();
    const values = new Map(), paths = new Map(), evidence = new Set();
    for (const item of observations) {
      const { record, field, value, source, checked, section, quote } = item;
      if (!/^(device|(io|part|stage):[a-z0-9-]+)$/.test(record) || !fields[record.split(":")[0]].includes(field))
        fail("unknown record or field " + record + " " + field);
      if (!validValue(field, value, record.startsWith("stage:") ? "Hardware Stages" : undefined)) fail("invalid value for " + field);
      if (!_sanitizeUrl(source) || !/^\d{4}-\d{2}-\d{2}$/.test(checked) || !Number.isFinite(Date.parse(checked)) ||
          new Date(checked).toISOString().slice(0, 10) !== checked || !section?.trim() || !quote?.trim()) fail("missing or invalid evidence");
      const signature = JSON.stringify([record, field, source, checked, section, value]);
      if (evidence.has(signature)) fail("duplicate evidence");
      evidence.add(signature);
      const name = record + "/" + field;
      if (values.has(name) && values.get(name) !== value) conflicts.push([row.Brand, row.Model, name]);
      values.set(name, value);
      if (record.startsWith("io:")) paths.set(record.slice(3), values.get(record + "/Shared With"));
      const [type, localId] = record.split(":");
      if (type === "stage" || type === "io") {
        const records = type === "stage" ? stages : io;
        if (!records.has(localId)) records.set(localId, {});
        records.get(localId)[field] = value;
      }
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
    try {
      if (row.circuits !== undefined && (!Array.isArray(row.circuits) || row.circuits.some(c =>
        !c || Object.keys(c).some(key => !circuitFields.includes(key)))))
        throw new Error("Expected a separate array of circuit counts and reasons only");
      stageCounts(io, stages, row.Model, row.circuits, observations);
    } catch (error) {
      unresolvedStages.push({ Brand: row.Brand, Model: row.Model, reason: error.message });
    }
    const device = Object.fromEntries(fields.device.map(field => [field, values.get("device/" + field)]));
    const hasLength = device["Length (mm)"] != null;
    const footprintOnly = device["Height (mm)"] == null && device["Width (mm)"] != null && device["Depth (mm)"] != null;
    if (hasLength || footprintOnly) {
      try {
        checkDimensionEvidence(device, observations, row.Model);
      } catch (error) {
        unresolvedDimensions.push({ Brand: row.Brand, Model: row.Model, reason: error.message });
      }
    }
    // A length set needs one horizontal companion. A missing pair is reported above.
    const missing = fields.device.filter(field => device[field] == null && field !== "Length (mm)" &&
      !(hasLength && (field === "Width (mm)" || field === "Depth (mm)")));
    if (missing.length) incomplete.push({ Brand: row.Brand, Model: row.Model, missing });
  }
  const missingProducts = targets.filter(t => !seen.has(key(t)));
  return { products: seen.size, withValues, candidates, counts, missingProducts, conflicts, incomplete, unresolvedStages, unresolvedDimensions };
}

async function main() {
  const [mode, file] = process.argv.slice(2);
  const targets = (await _readXlsx()).map(p => ({ Brand: p.brand, Model: p.model, url: p.url, slug: p.slug }));
  if (mode === "targets") return console.log(JSON.stringify({ fields, targets }, null, 2));
  if (mode !== "check" || !file) throw new Error("Usage: node tools/hardware.js targets | check <batch.json>");
  const report = audit(targets, JSON.parse(readFileSync(file, "utf8")));
  console.log(JSON.stringify(report, null, 2));
  if (report.missingProducts.length || report.conflicts.length || report.unresolvedStages.length || report.unresolvedDimensions.length) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
