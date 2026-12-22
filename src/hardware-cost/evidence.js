import { isDeepStrictEqual } from "node:util";
import { phoneSend } from "./phone.js";
import { guideOutput, headphoneSignals, internalSignals, roles, stageCounts, validStageField } from "./stages.js";
import { groups, items, sheetComparison } from "./model.js";

const headers = {
  "Hardware": [
    "Brand", "Model", "Width (mm)", "Height (mm)", "Depth (mm)",
    "Case Material", "Case Finish", "Case Process", "Power Source", "Adapter Included",
    "DC Input (V)", "DC Input (A)", "Device Power (W)", "Adapter Power (W)", "Display Type",
    "Screen Size (in)", "Encoders", "Knobs", "Buttons", "Length (mm)",
  ],
  "Hardware IO": [
    "Brand", "Model", "Path ID", "Interface", "Domain",
    "Sockets", "Input Channels", "Output Channels", "Routing", "Shared With",
    "Mic Gain (dB)", "Socket Group", "Role",
  ],
  "Hardware Parts": [
    "Brand", "Model", "Part ID", "Function", "Kind",
    "Part Number", "Quantity", "Shared Functions", "ADC Channels", "DAC Channels",
    "Board Area (cm²)", "Layers",
  ],
  "Hardware Evidence": [
    "Brand", "Model", "Record", "Field", "Source URL",
    "Checked On", "Section", "Note EN", "Note JA",
  ],
  "Hardware Assumptions": ["Brand", "Model", "Assumption", "Value", "Reason EN", "Reason JA"],
  "Hardware Stages": ["Brand", "Model", "Stage ID", "Kind", "Quantity", "Path IDs", "Maximum Quantity"],
};

export const displayTypes = ["Light rings", "Light rings and meter", "Light rings and separate meter", "Meters", "Touchscreen", "LCD", "OLED", "TFT", "None", "Other"];

function isPedal(path) {
  return path.Domain === "Digital" && ["Footswitch", "Foot pedal"].includes(path.Interface);
}

export function validValue(name, value, sheet) {
  if (sheet === "Hardware Stages" && ["Kind", "Quantity", "Path IDs", "Maximum Quantity"].includes(name))
    return validStageField(name, value);
  if (name === "Socket Group") return typeof value === "string" && /^[a-z0-9-]+$/.test(value);
  const choices = {
    Role: roles,
    "Display Type": displayTypes,
    Function: Object.keys(groups),
    Domain: ["Analog", "USB", "Digital", "Media", "Video", "Power", "Clock"],
    Routing: ["Independent", "Shared", "Parallel", "Switched", "Exclusive", "Possible"],
    "Power Source": ["USB", "USB or DC", "FireWire or DC", "DC", "AC", "Battery", "Other"],
    "Adapter Included": ["Yes", "No"],
  };
  if (name === "Shared Functions")
    return typeof value === "string" && value.split(",").every(key => Object.hasOwn(groups, key.trim()));
  if (Object.hasOwn(choices, name)) return choices[name].includes(value);
  if (["Sockets", "Input Channels", "Output Channels", "ADC Channels", "DAC Channels", "Knobs", "Buttons", "Encoders"].includes(name))
    return Number.isSafeInteger(value) && value >= 0;
  if (["Layers", "Quantity"].includes(name)) return Number.isSafeInteger(value) && value > 0;
  if (name === "Mic Gain (dB)") return Number.isFinite(value) && value >= 0;
  if (name.includes("(")) return Number.isFinite(value) && value > 0;
  return typeof value === "string" && value.trim() !== "";
}

export { headers as hardwareColumns };

function records(wb, name) {
  const sheet = wb.getWorksheet(name);
  const columns = headers[name];
  if (!sheet || sheet.getRow(1).cellCount !== columns.length ||
      columns.some((key, i) => sheet.getRow(1).getCell(i + 1).value !== key))
    throw new Error("Missing sheet or header mismatch: " + name);
  const rows = [];
  sheet.eachRow((row, index) => {
    if (index === 1) return;
    const record = Object.fromEntries(columns.map((key, i) => [key, row.getCell(i + 1).value]));
    if (!record.Brand || !record.Model || row.actualCellCount > columns.length)
      throw new Error("Invalid record in " + name + " row " + index + " for " + record.Brand + " " + record.Model);
    if (["Hardware", "Hardware IO", "Hardware Parts", "Hardware Stages"].includes(name)) {
      for (const field of columns) {
        if (record[field] != null && !validValue(field, record[field], name))
          throw new Error("Invalid " + field + " for " + record.Brand + " " + record.Model);
      }
    }
    rows.push(record);
  });
  return rows;
}

function hasOutput(path, phone = false) {
  return path["Output Channels"] > 0 || path.Role === "Headphones" || path.Role === "Internal Out" ||
    (phone && (path.Role === "Phone Send" || path.Role === "Line Out"));
}

function validatePaths(paths, slug, phone) {
  for (const [id, path] of paths) {
    const conditional = phone && ["Phone Send", "Line Out", "Aux In"].includes(path.Role) && path.Routing == null;
    const linked = ["Shared", "Parallel", "Switched", "Exclusive", "Possible"].includes(path.Routing);
    if (linked !== !!path["Shared With"] || (!linked && !conditional && path.Routing !== "Independent"))
      throw new Error("Invalid routing for " + slug + " " + id);
    const seen = new Set([id]);
    let next = path["Shared With"];
    while (next) {
      if (seen.has(next) || !paths.has(next)) throw new Error("Invalid shared path for " + slug + " " + id);
      seen.add(next);
      next = paths.get(next)["Shared With"];
    }
    if (path.Sockets == null) throw new Error("Invalid Sockets for " + slug + " " + id);
    if (!path.Interface || !path.Domain || (path.Domain === "Analog" && !conditional && !path["Input Channels"] && !hasOutput(path)))
      throw new Error("Incomplete signal path for " + slug + " " + id);
    if (path.Interface === "Headphones" && path["Output Channels"] % 2 !== 0)
      throw new Error("Expected stereo headphone pairs for " + slug + " " + id);
  }
}

const shellTerms = new Map([
  ["Reinforced composite", "補強複合材"], ["Metal", "金属"], ["Steel", "鋼"], ["Metal alloy", "合金"], ["Aluminum", "アルミニウム"],
  ["Aluminum alloy + ABS", "アルミニウム合金と ABS 樹脂"],
  ["Aluminium", "アルミニウム"], ["Machined", "機械加工"], ["Machined from a block", "削り出し"], ["Extruded", "押出加工"],
  ["Sheet metal", "板金"],
]);

function checkGuideSources({ Guide: guide, Specification: spec, routes }, targets, slug) {
  if (!guide || !spec || guide.day !== spec.day || guide.document === spec.document)
    throw new Error("Expected a guide and a separate conflicting specification for " + slug);
  // Each observed path and fixed quantity must be traceable to the guide itself.
  const covered = new Set(routes.filter(r => r.document === guide.document && r.day === guide.day)
    .map(r => r.record));
  for (const name of targets.keys()) {
    if ((name.startsWith("io:") || name.startsWith("stage:")) && !covered.has(name))
      throw new Error("Missing guide citation for " + slug + " " + name);
  }
}

// Citation numbers are local to one page. Reordering worksheet rows cannot change their targets.
function citations({ product, hardware, paths, parts, stages, evidence }, size, sanitizeUrl, counts) {
  const scopedOutput = counts?.guideOutput;
  const targets = new Map([["device", headers.Hardware]]);
  const partial = size?.[1] == null;
  const deviceFields = headers.Hardware.slice(2).filter(k => hardware[k] != null);
  for (const id of paths.keys()) targets.set("io:" + id, headers["Hardware IO"]);
  for (const id of parts.keys()) targets.set("part:" + id, headers["Hardware Parts"]);
  for (const [id, stage] of stages) {
    const fields = stage.Quantity == null ? ["Path IDs"] : ["Quantity"];
    if (stage["Maximum Quantity"] != null) fields.push("Maximum Quantity");
    targets.set("stage:" + id, fields);
  }
  const functionRefs = { input: new Set(), output: new Set(), control: new Set() };
  const sources = [], facts = {}, dates = new Set(), seen = new Set(), supported = new Set();
  const sourceFields = new Map();
  const conversion = new Set(), dimensions = new Set();
  const outputSources = [], originals = new Set();
  const scope = { routes: [] };
  let reprint;
  let finish;
  for (const row of evidence) {
    const { Record: record, Field: field, Section: section } = row;
    const group = typeof record === "string" && record.startsWith("function:") ? record.slice(9) : null;
    const columns = record === "function:output" ? ["Reprint", "Guide", "Specification"] :
      group && Object.hasOwn(groups, group) ? [] : targets.get(record);
    if (!columns || (field !== "*" && !columns.includes(field)) ||
        (record.startsWith("stage:") && columns.includes("Path IDs") && field !== "Path IDs"))
      throw new Error("Invalid evidence target for " + product.slug + " " + record + " " + field);
    const link = row["Source URL"];
    const url = sanitizeUrl(link?.hyperlink ?? link);
    const date = row["Checked On"];
    if (!url || !(date instanceof Date) || !Number.isFinite(date.getTime()) || typeof section !== "string" || !section.trim()) throw new Error("Invalid source or date for " + product.slug);
    const day = date.toISOString().slice(0, 10);
    // A PDF page fragment or a download query does not identify a second manual.
    const document = url.split("#")[0].replace(/(\.pdf)\?.*$/i, "$1");
    const marker = group === "output" && (field === "Guide" || field === "Specification");
    if (marker || (scopedOutput && (record.startsWith("io:") || record.startsWith("stage:")))) {
      const { origin, pathname } = new URL(url);
      const source = { document: origin + pathname.replace(/\/$/, ""), day, record };
      if (marker) {
        if (scope[field]) throw new Error("Duplicate output scope source for " + product.slug);
        scope[field] = source;
      } else scope.routes.push(source);
    }
    if (field === "Reprint") {
      if (reprint || !/\bp\.\s*[1-9]\d*\b/i.test(section) || !/\bfig\.\s*[1-9]\d*\b/i.test(section))
        throw new Error("Expected one manual reprint with page and figure for " + product.slug);
      reprint = { document, day };
    } else {
      originals.add(document);
      if (group === "output") outputSources.push({ document, day });
    }
    const key = JSON.stringify([record, field, url, day, section]);
    if (seen.has(key)) throw new Error("Duplicate evidence for " + product.slug + " " + record);
    seen.add(key);
    dates.add(day);
    supported.add(record);
    if (partial && record === "device" && field !== "*") {
      if (!deviceFields.includes(field)) throw new Error("Unexpected device evidence for " + product.slug + " " + field);
      supported.add(record + "/" + field);
    }
    if (record.startsWith("stage:") || (record.startsWith("io:") && paths.get(record.slice(3)).Role === "Aux Mic")) {
      for (const key of field === "*" ? columns : [field]) supported.add(record + "/" + key);
    }
    let ref = sources.findIndex(([, href]) => href === url) + 1;
    if (!ref) ref = sources.push(field === "Reprint" ? [link.text || url, url, true] : [link.text || url, url]);
    if (record.startsWith("part:") || (record === "device" && field.startsWith("Case "))) {
      const id = record + "/" + field;
      if (!sourceFields.has(id)) sourceFields.set(id, new Set());
      sourceFields.get(id).add(ref);
    }
    const en = row["Note EN"], ja = row["Note JA"];
    if ([en, ja].some(note => note != null && typeof note !== "string")) throw new Error("Invalid note for " + product.slug);
    if (record === "device" && field === "*") dimensions.add(ref);
    if (record === "device" && field === "Case Finish" && en && ja) finish = [ref, en, ja];
    if (record.startsWith("io:")) {
      const path = paths.get(record.slice(3));
      if (["Analog", "Clock"].includes(path.Domain)) conversion.add(ref);
      if (isPedal(path)) functionRefs.control.add(ref);
    }
    if (record.startsWith("stage:")) {
      const { Kind: kind, Quantity: qty } = stages.get(record.slice(6));
      if (qty !== 0 && ["adc", "dac"].includes(kind)) conversion.add(ref);
      else if (qty !== 0) functionRefs[["mic", "inputStages"].includes(kind) ? "input" : "output"].add(ref);
    }
    if (group) {
      const note = facts[group] ??= [[], en, ja];
      if (!en?.trim() || !ja?.trim() || note[1] !== en || note[2] !== ja) throw new Error("Conflicting notes for " + product.slug + " " + group);
      if (!note[0].includes(ref)) note[0].push(ref);
    }
  }
  if (scopedOutput || scope.Guide || scope.Specification) {
    if (!scopedOutput || reprint)
      throw new Error("Expected a guide and a separate conflicting specification for " + product.slug);
    checkGuideSources(scope, targets, product.slug);
  }
  // Identity, missing original and agreement with the current panel and specs
  // are checked by the reviewer. Never let the copy supply a product field.
  if (reprint) {
    const host = new URL(reprint.document).hostname;
    const current = outputSources.filter(s => s.day === reprint.day && new URL(s.document).hostname !== host)
      .map(s => s.document);
    if (originals.has(reprint.document) || new Set(current).size < 2)
      throw new Error("Missing separate current sources for manual reprint for " + product.slug);
  }
  for (const target of targets.keys()) {
    if (target === "device" && !deviceFields.length) continue;
    if (!supported.has(target)) throw new Error("Missing evidence for " + product.slug + " " + target);
  }
  function requireFields(target, fields) {
    for (const key of fields) {
      if (!supported.has(target + "/" + key)) throw new Error("Missing evidence for " + product.slug + " " + target + " " + key);
    }
  }
  for (const id of stages.keys()) requireFields("stage:" + id, targets.get("stage:" + id));
  for (const [id, path] of paths) {
    if (path.Role !== "Aux Mic") continue;
    const fields = ["Role", "Interface", "Sockets", "Socket Group", "Input Channels", "Routing"];
    if (path["Shared With"]) fields.push("Shared With");
    requireFields("io:" + id, fields);
  }
  const required = ["mix", "control"];
  for (const path of paths.values()) {
    if (path.Domain === "Analog" && (path["Input Channels"] || path.Role === "Aux In")) required.push("input");
    if (path.Domain === "Analog" && !path["Input Channels"] && hasOutput(path, counts?.phoneComparison)) required.push("output");
    if (["USB", "Digital"].includes(path.Domain) && path.Sockets && !isPedal(path)) required.push("digital");
    if (path.Domain === "Media") required.push("record");
    if (path.Domain === "Video") required.push("video");
  }
  // Missing measurements must be an explicit, sourced decision, never a silent fallback.
  if (partial) {
    if (!facts.enclosure) throw new Error("Missing dimensions or explanation for " + product.slug);
    if (!paths.size) throw new Error("Missing signal paths for " + product.slug);
    for (const key of deviceFields) {
      if (key !== "Width (mm)" && key !== "Depth (mm)" && !supported.has("device/" + key))
        throw new Error("Missing reference for " + product.slug + " " + key);
    }
  }
  if (!!dimensions.size !== !!size || required.some(key => !facts[key])) throw new Error("Missing reference for " + product.slug);
  for (const [group, refs] of Object.entries(functionRefs)) {
    if (refs.size) facts[group][0] = [...new Set([...facts[group][0], ...refs])];
  }
  const refsFor = (record, field) => {
    const refs = sourceFields.get(record + "/" + field);
    if (!refs) throw new Error("Missing evidence for " + product.slug + " " + record + " " + field);
    return [...refs];
  };
  const shellFacts = [];
  for (const field of ["Case Material", "Case Process"]) {
    const value = hardware[field];
    if (value == null) continue;
    const japanese = shellTerms.get(value) ?? value;
    shellFacts.push([refsFor("device", field), field === "Case Material" ? `Enclosure material is ${value}.` : `Manufacturing process — ${value}.`,
      field === "Case Material" ? `筐体の材質は${japanese}です。` : `筐体の工法は${japanese}です。`]);
  }
  return { sources, facts, finish, shellFacts, sourceFields, dimensions: [...dimensions], conversion: [...conversion], checked: [...dates].sort().join(", ") };
}

// These inputs describe the site's model. They never establish a product specification.
function assumptionsFor(rows, slug) {
  const estimates = {};
  const enclosureRules = {
    "Lifetime Units": ["units", v => Number.isSafeInteger(v) && v > 0],
    "Tooling (USD)": ["toolingUSD", v => Number.isFinite(v) && v >= 0],
    "Rate (cents/cm²)": ["centsPerCm2", v => Number.isFinite(v) && v >= 0],
  };
  const rules = {
    ...enclosureRules,
    "Case basis": ["caseBasis", v => v === "Sheet" || v === "Comparison"],
    "DSP count": ["dspCount", v => Number.isSafeInteger(v) && v > 0],
    "Separate DSP": ["dsp", v => v === "Yes" || v === "No"],
  };
  for (const row of rows) {
    const { Assumption: name, Value: value } = row;
    const reasons = [row["Reason EN"], row["Reason JA"]];
    if (!Object.hasOwn(rules, name) || reasons.some(x => typeof x !== "string" || !x.trim()))
      throw new Error("Invalid assumption or reason for " + slug + " " + name);
    const [key, valid] = rules[name];
    if (!valid(value) || Object.hasOwn(estimates, key))
      throw new Error("Invalid or duplicate assumption for " + slug + " " + name);
    estimates[key] = { value, reasons };
  }
  const names = Object.keys(enclosureRules);
  const missing = names.filter(name => !Object.hasOwn(estimates, enclosureRules[name][0]));
  if (missing.length && missing.length < names.length)
    throw new Error("Missing enclosure assumptions for " + slug + ": " + missing.join(", "));
  if (estimates.caseBasis && estimates.units) throw new Error("Duplicate enclosure basis for " + slug);
  return estimates;
}

const families = new Map([
  ["SHARC DSP", "ADSP-21489"], ["Audio DSP", "ADAU1452"],
  ["HDX DSP", "ADAU1452"], ["Blackfin DSP", "ADAU1452"],
]);

function dedicatedProcessor(parts, assumptions, refs, slug) {
  const processors = [...parts.values()].filter(p => families.has(p.Kind));
  const { dsp, dspCount } = assumptions;
  if (!processors.length && !dspCount) return null;
  if (processors.length !== 1 || dsp) throw new Error("Ambiguous DSP basis for " + slug);
  const p = processors[0];
  if (p.Function !== "mix" || p["Shared Functions"] || (p.Quantity != null && dspCount))
    throw new Error("Invalid dedicated DSP or duplicate count for " + slug);
  const record = "part:" + p["Part ID"];
  const cited = field => refs.get(record + "/" + field) ?? refs.get(record + "/*");
  if (p.Quantity == null && (refs.has(record + "/Quantity") || (dspCount && refs.has(record + "/*"))))
    throw new Error("Unsupported DSP quantity citation for " + slug);
  const fields = ["Kind"];
  if (p["Part Number"]) fields.push("Part Number");
  if (p.Quantity != null) fields.push("Quantity");
  const citations = new Set();
  for (const field of fields) {
    if (!cited(field)) throw new Error("Missing DSP evidence for " + slug + " " + field);
    for (const ref of cited(field)) citations.add(ref);
  }
  const qty = p.Quantity ?? dspCount?.value;
  if (qty == null) return null;
  return { qty, part: families.get(p.Kind), name: p["Part Number"] ?? p.Kind, citations: [...citations] };
}

// Height is always vertical. The other two values describe an unordered footprint.
export function deviceDimensions(row, slug) {
  const width = row["Width (mm)"], height = row["Height (mm)"];
  const depth = row["Depth (mm)"], length = row["Length (mm)"];
  if (height == null && length == null) {
    if (width == null && depth == null) return { size: null };
    if (width != null && depth != null) return { size: [width, null, depth] };
  }
  if (height == null) throw new Error("Missing dimensions for " + slug);
  if (length == null) {
    if (width == null || depth == null) throw new Error("Missing dimensions for " + slug);
    return { size: [width, height, depth] };
  }
  if ((width == null) === (depth == null))
    throw new Error("Length requires exactly one of width and depth for " + slug);
  return { size: [length, height, width ?? depth], lengthWith: width != null ? "width" : "depth" };
}

function estimateInputs(entry, sanitizeUrl) {
  const { hardware, paths, parts, product: { slug, model } } = entry;
  const phone = entry.assumptions.some(row => row.Assumption === phoneSend);
  validatePaths(paths, slug, phone);
  const circuit = row => [phoneSend, guideOutput, headphoneSignals, internalSignals].includes(row.Assumption) ||
    (typeof row.Assumption === "string" && row.Assumption.startsWith("Circuit:"));
  const routingEvidence = entry.evidence
    .filter(e => typeof e.Record === "string" && e.Record.startsWith("io:"))
    .map(e => ({
      record: e.Record, field: e.Field, section: e.Section,
      source: sanitizeUrl(e["Source URL"]?.hyperlink ?? e["Source URL"]),
      checked: Number(e["Checked On"]),
    }));
  const counts = stageCounts(paths, entry.stages, slug, entry.assumptions.filter(circuit), routingEvidence);
  if (counts?.guideOutput) {
    const { hpOut, mainOut, lineOut, rcaOut } = entry.product;
    if (hpOut !== 1 || (mainOut ?? 0) + (lineOut ?? 0) + (rcaOut ?? 0) !== counts.lineDrivers)
      throw new Error("Guide outputs disagree with catalog for " + slug);
  }
  if (counts?.headphoneSignals) {
    const { hpOut, mainOut, lineOut, rcaOut } = entry.product;
    if (hpOut !== 1 || mainOut || lineOut || rcaOut)
      throw new Error("Expected one headphone jack as the only analogue output for " + slug);
  }
  const io = [...paths.values()];
  if (io.some(p => p.Role === "Aux Mic") && counts.mic !== entry.product.micPre)
    throw new Error("Fixed mic preamps disagree with catalog for " + slug);
  const dimensions = deviceDimensions(hardware, slug);
  const { sourceFields, ...refs } = citations(entry, dimensions.size, sanitizeUrl, counts);
  const sum = (rows, key = "Sockets") => rows.reduce((total, row) => total + row[key], 0);
  const sockets = domain => sum(io.filter(p => p.Domain === domain));
  const analog = io.filter(p => p.Domain === "Analog");
  const inputs = analog.filter(p => p["Input Channels"] > 0 || (phone && p.Role === "Aux In"));
  // Insert send/return sockets are already counted on the input side.
  const outputs = analog.filter(p => !p["Input Channels"] && hasOutput(p, phone));
  if (counts?.phoneComparison) {
    const { hpOut, mainOut, lineOut, micPre, comboIn, lineIn, rcaIn, rcaOut, hiZ } = entry.product;
    const mains = sum(outputs.filter(p => p.Role === "Line Out" && p.Routing === "Independent"));
    if (rcaIn || rcaOut || mains !== (mainOut ?? 0) || micPre !== counts.mic || comboIn !== counts.mic ||
        sum(inputs.filter(p => p.Role === "Instrument"), "Input Channels") !== (hiZ ?? 0) ||
        sum(inputs) !== comboIn + (lineIn ?? 0) ||
        sum(outputs.filter(p => p.Role === "Headphones")) !== hpOut ||
        sum(outputs) !== hpOut + (mainOut ?? 0) + (lineOut ?? 0))
      throw new Error("TRRS configuration disagrees with catalog for " + slug);
  }
  function simpleCounts() {
    const capture = inputs.filter(p => !p["Shared With"]);
    const phones = outputs.filter(p => p.Interface === "Headphones" && p.Routing !== "Exclusive");
    const lines = outputs.filter(p => p.Interface !== "Headphones" && !p["Shared With"]);
    const lineDrivers = sum(lines, "Output Channels");
    const adc = sum(capture, "Input Channels");
    return {
      mic: sum(capture.filter(p => ["Combo", "XLR"].includes(p.Interface)), "Input Channels"),
      inputStages: adc, adc, lineDrivers, headphoneAmps: sum(phones, "Output Channels") / 2,
      dac: lineDrivers + sum(phones.filter(p => p.Routing === "Independent"), "Output Channels"),
    };
  }
  const transformers = [...parts.values()].filter(p => p.Function === "input" && p["Part Number"] === "LL1538");
  if (transformers.some(p => !Number.isSafeInteger(p.Quantity) || p.Quantity < 1))
    throw new Error("Invalid transformer quantity for " + slug);
  const panel = {
    "Light rings": "rings",
    "Light rings and meter": "rings",
    "Light rings and separate meter": "meters",
    Touchscreen: "touch",
    Meters: "meters",
  }[hardware["Display Type"]];
  const included = hardware["Adapter Included"] === "Yes";
  const supply = {
    USB: "bus",
    "USB or DC": included ? "aux" : "bus",
    "FireWire or DC": included ? "adapter" : undefined,
    DC: included ? "adapter" : undefined,
    AC: "mains",
  }[hardware["Power Source"]];
  if ((panel && !refs.facts.panel) || (supply && !refs.facts.power)) throw new Error("Missing reference for " + slug);
  const assumptions = assumptionsFor(entry.assumptions.filter(row => !circuit(row)), slug);
  const { units, toolingUSD, centsPerCm2, dsp, caseBasis } = assumptions;
  const processor = dedicatedProcessor(parts, assumptions, sourceFields, slug);
  if ((units || caseBasis) && dimensions.size?.[1] == null) throw new Error("Enclosure assumptions require full dimensions for " + slug);
  if (caseBasis) {
    sheetComparison({ slug, ...dimensions });
    const metal = ["Metal", "Steel", "Metal alloy", "Aluminum", "Aluminium"].includes(hardware["Case Material"]);
    const supported = caseBasis.value === "Sheet"
      ? metal && (hardware["Case Process"] == null || hardware["Case Process"] === "Sheet metal")
      : hardware["Case Material"] == null && hardware["Case Process"] == null;
    if (!supported)
      throw new Error("Unsupported sheet metal basis for " + slug);
  }
  const confirmedSheet = caseBasis?.value === "Sheet" && hardware["Case Process"] === "Sheet metal";
  const enclosure = confirmedSheet ? "Sheet" : units ? {
    units: units.value, toolingUSD: toolingUSD.value, centsPerCm2: centsPerCm2.value,
  } : null;
  const pedalSockets = sum(io.filter(isPedal));
  const device = {
    slug, short: model, ...refs, ...dimensions,
    panel, supply, enclosure, assumptions, processor, dsp: dsp?.value === "Yes",
    phantom: /^yes\b/i.test(entry.product.phantom?.trim()),
    card: io.some(p => p.Domain === "Media" && /^(?:micro)?SD(?:HC|XC)?\b/i.test(p.Interface)),
    ...(counts ?? simpleCounts()),
    inputSockets: sum(inputs), outputSockets: sum(outputs),
    specialOutputs: outputs.some(p => ["Send", "Phone Send", "Click", "Other Out"].includes(p.Role)),
    usb: sockets("USB"), extraDigital: sockets("Digital") - pedalSockets, pedalSockets, clockPorts: sockets("Clock"),
    transformers: sum(transformers, "Quantity"),
  };
  // Identical charge lines guarantee identical totals and shares at any editable rate.
  if (device.headphoneSignals || device.internalSignals) {
    for (const design of [device, ...(device.circuits?.alternatives ?? []).map(a => ({ ...device, ...a.counts }))]) {
      const low = items({ ...design, adcMax: undefined, dacMax: undefined });
      const high = items({ ...design, adc: design.adcMax ?? design.adc, dac: design.dacMax,
        adcMax: undefined, dacMax: undefined });
      if (!isDeepStrictEqual(low, high) || !isDeepStrictEqual(low, items(design)))
        throw new Error("Signal count changes costs for " + slug);
    }
  }
  return device;
}

export function readHardware(wb, products, sanitizeUrl) {
  const key = (brand, model) => JSON.stringify([brand, model]);
  const catalog = new Map(products.map(p => [key(p.brand, p.model), p]));
  const entries = new Map();
  for (const hardware of records(wb, "Hardware")) {
    const id = key(hardware.Brand, hardware.Model);
    const product = catalog.get(id);
    if (!product || entries.has(id)) throw new Error("Ambiguous or missing hardware product " + id);
    entries.set(id, { hardware, product, paths: new Map(), parts: new Map(), stages: new Map(), evidence: [], assumptions: [] });
  }
  for (const name of Object.keys(headers).slice(1)) {
    for (const row of records(wb, name)) {
      const entry = entries.get(key(row.Brand, row.Model));
      if (!entry) throw new Error("Unknown hardware product in " + name + " " + row.Model);
      if (name === "Hardware Evidence") {
        entry.evidence.push(row);
        continue;
      }
      if (name === "Hardware Assumptions") {
        entry.assumptions.push(row);
        continue;
      }
      const id = row[headers[name][2]];
      const target = { "Hardware IO": entry.paths, "Hardware Parts": entry.parts, "Hardware Stages": entry.stages }[name];
      if (typeof id !== "string" || !/^[a-z0-9-]+$/.test(id) || target.has(id)) throw new Error("Invalid or duplicate ID in " + name + " " + entry.product.slug + " " + id);
      target.set(id, row);
    }
  }
  return [...entries.values()].map(entry => estimateInputs(entry, sanitizeUrl));
}
