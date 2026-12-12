import { groups } from "./model.js";

const headers = {
  "Hardware": [
    "Brand", "Model", "Width (mm)", "Height (mm)", "Depth (mm)",
    "Case Material", "Case Finish", "Case Process", "Power Source", "Adapter Included",
    "DC Input (V)", "DC Input (A)", "Device Power (W)", "Adapter Power (W)", "Display Type",
    "Screen Size (in)", "Encoders", "Knobs", "Buttons",
  ],
  "Hardware IO": [
    "Brand", "Model", "Path ID", "Interface", "Domain",
    "Sockets", "Input Channels", "Output Channels", "Routing", "Shared With",
    "Mic Gain (dB)",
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
};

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
      throw new Error("Invalid record in " + name + " row " + index);
    rows.push(record);
  });
  return rows;
}

function validatePaths(paths, slug) {
  for (const [id, path] of paths) {
    const linked = ["Shared", "Parallel", "Switched", "Exclusive"].includes(path.Routing);
    if (linked !== !!path["Shared With"] || (!linked && path.Routing && path.Routing !== "Independent"))
      throw new Error("Invalid routing for " + slug + " " + id);
    const seen = new Set([id]);
    let next = path["Shared With"];
    while (next) {
      if (seen.has(next) || !paths.has(next)) throw new Error("Invalid shared path for " + slug + " " + id);
      seen.add(next);
      next = paths.get(next)["Shared With"];
    }
    for (const key of ["Sockets", "Input Channels", "Output Channels"]) {
      if (path[key] == null && key !== "Sockets") continue;
      if (!Number.isSafeInteger(path[key]) || path[key] < 0) throw new Error("Invalid " + key + " for " + slug + " " + id);
    }
    if (!["Analog", "USB", "Digital", "Media", "Video", "Power", "Clock"].includes(path.Domain) ||
        (path.Domain === "Analog" && !path["Input Channels"] && !path["Output Channels"]))
      throw new Error("Incomplete signal path for " + slug + " " + id);
  }
}

// Citation numbers are local to one page. Reordering worksheet rows cannot change their targets.
function citations({ product, paths, parts, evidence }, sanitizeUrl) {
  const targets = new Map([["device", headers.Hardware]]);
  for (const id of paths.keys()) targets.set("io:" + id, headers["Hardware IO"]);
  for (const id of parts.keys()) targets.set("part:" + id, headers["Hardware Parts"]);
  const sources = [], facts = {}, dates = new Set(), seen = new Set(), supported = new Set();
  const conversion = new Set();
  let dimensions, finish;
  for (const row of evidence) {
    const { Record: record, Field: field, Section: section } = row;
    const group = record?.startsWith("function:") ? record.slice(9) : null;
    const columns = group && Object.hasOwn(groups, group) ? [] : targets.get(record);
    if (!columns || (field !== "*" && !columns.includes(field)))
      throw new Error("Invalid evidence target for " + product.slug + " " + record + " " + field);
    const link = row["Source URL"];
    const url = sanitizeUrl(link?.hyperlink ?? link);
    const date = row["Checked On"];
    if (!url || !(date instanceof Date) || !section) throw new Error("Invalid source or date for " + product.slug);
    const day = date.toISOString().slice(0, 10);
    const key = JSON.stringify([record, field, url, day, section]);
    if (seen.has(key)) throw new Error("Duplicate evidence for " + product.slug + " " + record);
    seen.add(key);
    dates.add(day);
    supported.add(record);
    let ref = sources.findIndex(([, href]) => href === url) + 1;
    if (!ref) ref = sources.push([link.text || url, url]);
    const en = row["Note EN"], ja = row["Note JA"];
    if (record === "device" && section === "Specifications") dimensions = ref;
    if (record === "device" && field === "Case Finish") finish = [ref, en, ja];
    if (record.startsWith("io:") && ["Analog", "Clock"].includes(paths.get(record.slice(3)).Domain))
      conversion.add(ref);
    if (group) {
      const note = facts[group] ??= [[], en, ja];
      if (!en || !ja || note[1] !== en || note[2] !== ja) throw new Error("Conflicting notes for " + product.slug + " " + group);
      if (!note[0].includes(ref)) note[0].push(ref);
    }
  }
  for (const target of targets.keys()) {
    if (!supported.has(target)) throw new Error("Missing evidence for " + product.slug + " " + target);
  }
  const required = ["input", "output", "mix", "digital", "control", "power", "panel"];
  for (const path of paths.values()) {
    if (path.Domain === "Media") required.push("record");
    if (path.Domain === "Video") required.push("video");
  }
  if (!dimensions || required.some(key => !facts[key])) throw new Error("Missing reference for " + product.slug);
  return { sources, facts, finish, dimensions, conversion: [...conversion], checked: [...dates].sort().join(", ") };
}

function specificationDetail(slug, paths, source) {
  const number = (id, key) => {
    const value = paths.get(id)?.[key];
    if (!Number.isFinite(value) || value < 0) throw new Error("Missing " + key + " for " + slug + " " + id);
    return value;
  };
  if (slug === "focusrite-isa-c8x") {
    const first = number("mic1-2", "Mic Gain (dB)"), rest = number("mic3-8", "Mic Gain (dB)");
    return {
      key: "gainRange", source, catalogValue: rest,
      en: `${first} for mic inputs 1–2, ${rest} for mic inputs 3–8`,
      ja: `マイク入力1・2は${first}、マイク入力3〜8は${rest}`,
    };
  }
  if (slug === "yamaha-urx44v") {
    const [main, sub, rec] = ["main", "sub", "card"].map(id => number(id, "Input Channels"));
    const play = number("card", "Output Channels");
    if (main !== number("main", "Output Channels") || sub !== number("sub", "Output Channels"))
      throw new Error("Recheck USB recording and playback wording for " + slug);
    return {
      key: "notes", source, replaces: "18-track record/play",
      en: `USB MAIN records and plays ${main} tracks. USB SUB records and plays ${sub}. Recording to microSD supports up to ${rec} tracks, with ${play} for playback.`,
      ja: `USB MAIN は録音・再生ともに${main}トラック、USB SUB は録音・再生ともに${sub}トラック。microSD は録音最大${rec}トラック、再生${play}トラックです。`,
    };
  }
}

function estimateInputs(entry, sanitizeUrl) {
  const { hardware, paths, parts, product: { slug, model } } = entry;
  validatePaths(paths, slug);
  const refs = citations(entry, sanitizeUrl);
  const io = [...paths.values()];
  const sum = (rows, key = "Sockets") => rows.reduce((total, row) => total + row[key], 0);
  const sockets = domain => sum(io.filter(p => p.Domain === domain));
  const analog = io.filter(p => p.Domain === "Analog");
  const inputs = analog.filter(p => p["Input Channels"] > 0);
  // Insert send/return sockets are already counted on the input side.
  const outputs = analog.filter(p => !p["Input Channels"] && p["Output Channels"] > 0);
  const capture = inputs.filter(p => !p["Shared With"]);
  const phones = outputs.filter(p => p.Interface === "Headphones" && p.Routing !== "Exclusive");
  const lines = outputs.filter(p => p.Interface !== "Headphones" && !p["Shared With"]);
  const line = sum(lines, "Output Channels");
  // Assume separate playback for URX44V phones. ISA C8X phone conversion is unresolved.
  const separate = phones.filter(p => p.Routing === "Independent" || (!p.Routing && slug === "yamaha-urx44v"));
  const transformers = [...parts.values()].filter(p => p.Function === "input" && p["Part Number"] === "LL1538");
  if (transformers.some(p => !Number.isSafeInteger(p.Quantity) || p.Quantity < 1))
    throw new Error("Invalid transformer quantity for " + slug);
  const panel = { "Light rings": "rings", "Light rings and meter": "rings", Touchscreen: "touch", Meters: "meters" }[hardware["Display Type"]];
  const supply = { USB: "bus", "USB or DC": "aux", DC: "adapter", AC: "mains" }[hardware["Power Source"]];
  if (!panel || !supply) throw new Error("Missing display or power estimate for " + slug);
  return {
    slug, short: model, ...refs, specDetail: specificationDetail(slug, paths, refs.dimensions),
    size: ["Width (mm)", "Height (mm)", "Depth (mm)"].map(k => hardware[k]),
    panel, supply, dsp: slug === "yamaha-urx44v",
    mic: sum(capture.filter(p => ["Combo", "XLR"].includes(p.Interface)), "Input Channels"),
    hp: sum(phones, "Output Channels") / 2, line,
    capture: sum(capture, "Input Channels"), playback: line + sum(separate, "Output Channels"),
    inputSockets: sum(inputs), outputSockets: sum(outputs),
    usb: sockets("USB"), extraDigital: sockets("Digital"), clockPorts: sockets("Clock"),
    transformers: sum(transformers, "Quantity"),
  };
}

export function readHardware(wb, products, sanitizeUrl) {
  const key = (brand, model) => JSON.stringify([brand, model]);
  const catalog = new Map(products.map(p => [key(p.brand, p.model), p]));
  const entries = new Map();
  for (const hardware of records(wb, "Hardware")) {
    const id = key(hardware.Brand, hardware.Model);
    const product = catalog.get(id);
    if (!product || entries.has(id)) throw new Error("Ambiguous or missing hardware product " + id);
    entries.set(id, { hardware, product, paths: new Map(), parts: new Map(), evidence: [] });
  }
  for (const name of ["Hardware IO", "Hardware Parts", "Hardware Evidence"]) {
    for (const row of records(wb, name)) {
      const entry = entries.get(key(row.Brand, row.Model));
      if (!entry) throw new Error("Unknown hardware product in " + name + " " + row.Model);
      if (name === "Hardware Evidence") {
        entry.evidence.push(row);
        continue;
      }
      const isPath = name === "Hardware IO";
      const id = row[isPath ? "Path ID" : "Part ID"];
      const target = isPath ? entry.paths : entry.parts;
      if (!id || !/^[a-z0-9-]+$/.test(id) || target.has(id)) throw new Error("Invalid or duplicate ID in " + name + " " + id);
      target.set(id, row);
    }
  }
  return [...entries.values()].map(entry => estimateInputs(entry, sanitizeUrl));
}
