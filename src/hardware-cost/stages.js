import { phoneComparison, phoneSend } from "./phone.js";

// A path describes a signal. Multiple paths can use one socket or one circuit.
export const stageKinds = ["mic", "inputStages", "adc", "dac", "lineDrivers", "headphoneAmps"];
const inputRoles = ["Mic", "Aux Mic", "Line In", "Instrument", "Aux In", "Return", "Other In", "Internal In"];
const outputRoles = ["Line Out", "Headphones", "Phone Send", "Click", "Send", "Other Out", "Internal Out"];
export const roles = [...inputRoles, ...outputRoles, "Insert", "Mixer Out"];

export function validStageField(field, value) {
  if (field === "Kind") return stageKinds.includes(value);
  if (field === "Quantity") return Number.isSafeInteger(value) && value >= 0;
  if (field === "Maximum Quantity") return Number.isSafeInteger(value) && value > 0;
  if (field === "Path IDs") {
    if (typeof value !== "string") return false;
    const ids = value.split(",").map(id => id.trim());
    return ids.every(id => /^[a-z0-9-]+$/.test(id)) && new Set(ids).size === ids.length;
  }
  return false;
}

function accepts(kind, role) {
  if (kind === "mic") return role === "Mic";
  if (kind === "headphoneAmps") return role === "Headphones";
  if (kind === "lineDrivers") return ["Line Out", "Phone Send", "Send"].includes(role);
  return (kind === "dac" ? outputRoles : inputRoles).includes(role);
}

// Capacity is monotone in both totals. Equal endpoints cover every intermediate split.
export function codecCount({ adc, dac, adcMax = adc, dacMax = dac, slug }) {
  const capacity = (inputs, outputs) => Math.ceil(Math.max(inputs / 4, outputs / 8));
  const chips = capacity(adc, dac);
  if (chips !== capacity(adcMax, dacMax))
    throw new Error("Converter range changes the AD1938 count for " + slug);
  return chips;
}

export const headphoneSignals = "Headphone signals";
export const internalSignals = "Internal signals";
export const guideOutput = "Guide output";

// Price one hypothetical driver on the existing listening jack. The guide
// configuration alone supplies the paths, converter counts and socket totals.
function guideDesign(paths, stages, slug, assumptions) {
  const [row] = assumptions;
  const reasons = [row["Reason EN"], row["Reason JA"]];
  const phones = [...paths].filter(([, p]) => p.Role === "Headphones");
  const [id, jack] = phones[0] ?? [];
  const outputs = [...paths].filter(([, p]) => p.Domain === "Analog" && p["Output Channels"] > 0);
  const counts = countStages(paths, stages, slug, new Set());
  if (assumptions.length !== 1 || row.Value !== 1 || reasons.some(r => typeof r !== "string" || !r.trim()) ||
      phones.length !== 1 || jack.Sockets !== 1 || jack["Output Channels"] !== 2 ||
      [...paths.values()].some(p => p["Shared With"] === id || (p !== jack && p["Socket Group"] === jack["Socket Group"])) ||
      outputs.length < 2 || outputs.some(([, p]) => p.Routing !== "Independent" || p["Shared With"] ||
        p["Input Channels"] != null || (p !== jack && (p.Role !== "Line Out" || p.Sockets !== p["Output Channels"]))) ||
      counts.adcMax != null || counts.dacMax != null)
    throw new Error("Invalid guide output configuration for " + slug);
  // A matching sum alone could hide an omitted path or an extra converter.
  for (const kind of ["dac", "lineDrivers", "headphoneAmps"]) {
    const remaining = new Map(outputs.filter(([, p]) => accepts(kind, p.Role)));
    for (const stage of stages.values()) {
      if (stage.Kind !== kind || !stage.Quantity) continue;
      let expected = 0;
      for (const key of stage["Path IDs"].split(",").map(s => s.trim())) {
        const path = remaining.get(key);
        if (!path) throw new Error("Repeated guide output path for " + slug + " " + kind);
        remaining.delete(key);
        expected += kind === "headphoneAmps" ? 1 : path["Output Channels"];
      }
      if (stage.Quantity !== expected) throw new Error("Incorrect guide output count for " + slug + " " + kind);
    }
    if (remaining.size) throw new Error("Missing guide output path for " + slug + " " + kind);
  }
  const alternative = {
    counts: { ...counts, lineDrivers: counts.lineDrivers + row.Value },
    reasons: [
      "If the unconfirmed mode needs a separate balanced line driver, add one driver for the same jack. The socket and converter counts stay the same.",
      "未確認のモードに専用のバランス出力回路が必要な場合、同じ端子に駆動回路を1本加えます。端子数と変換する信号の本数は変わりません。",
    ],
  };
  return { ...counts, guideOutput: true, circuits: { reasons, alternatives: [alternative] } };
}

// A single socketless effects return can vary only its own D/A demand.
// Resolve its bounds before pricing each circuit design, without filling in the path.
function internalRange(paths, stages, slug, rows, evidence) {
  const row = rows[0];
  const reasons = [row["Reason EN"], row["Reason JA"]];
  const unknown = [...paths].filter(([, p]) => p.Role === "Internal Out" && p["Output Channels"] == null);
  const [id, path] = unknown[0] ?? [];
  if (rows.length !== 1 || row.Value !== "Mono or stereo" ||
      reasons.some(text => typeof text !== "string" || !text.trim()) ||
      unknown.length !== 1 || path.Domain !== "Analog" || path.Interface !== "Effect return" ||
      path.Sockets !== 0 || path["Socket Group"] != null || path["Input Channels"] != null ||
      path.Routing !== "Independent" || path["Shared With"] != null ||
      [...paths.values()].some(p => p["Shared With"] === id))
    throw new Error("Invalid internal signal assumption for " + slug);

  const fields = evidence.filter(e => e.record === "io:" + id).map(e => e.field);
  const required = ["Role", "Interface", "Domain", "Sockets", "Routing"];
  if (fields.some(k => !required.includes(k)) || required.some(k => !fields.includes(k)))
    throw new Error("Expected explicit internal return evidence for " + slug);
  const linked = [...stages].filter(([, s]) => s["Path IDs"]?.split(",").some(key => key.trim() === id));
  const [key, stage] = linked[0] ?? [];
  if (linked.length !== 1 || stage.Kind !== "dac" || stage["Path IDs"] !== id ||
      stage.Quantity != null || stage["Maximum Quantity"] != null)
    throw new Error("Expected one unquantified internal dac stage for " + slug);
  const resolved = new Map(stages);
  resolved.set(key, { ...stage, Quantity: 1, "Maximum Quantity": 2 });
  return { id, resolved, reasons };
}

function headphoneRange(paths, stages, slug, assumptions, evidence) {
  const row = assumptions[0];
  const reasons = [row["Reason EN"], row["Reason JA"]];
  const outputs = [...paths].filter(([, p]) => p.Domain === "Analog" &&
    (p.Role === "Headphones" || p["Output Channels"] > 0));
  const [id, path] = outputs[0] ?? [];
  if (assumptions.length !== 1 || row.Value !== "Mono or stereo" ||
      reasons.some(text => typeof text !== "string" || !text.trim()) ||
      outputs.length !== 1 || path.Role !== "Headphones" || path.Sockets !== 1 ||
      path["Input Channels"] != null || path["Output Channels"] != null ||
      path.Routing !== "Independent" || path["Shared With"] ||
      [...paths.values()].some(p => p["Shared With"] === id || (p !== path && p["Socket Group"] === path["Socket Group"])))
    throw new Error("Invalid headphone signal assumption for " + slug);

  const fields = evidence.filter(e => e.record === "io:" + id).map(e => e.field);
  if (fields.includes("*") || fields.includes("Output Channels") ||
      ["Role", "Interface", "Domain", "Sockets", "Socket Group", "Routing"].some(k => !fields.includes(k)))
    throw new Error("Expected explicit headphone path evidence for " + slug);

  const resolved = new Map(stages);
  for (const kind of ["dac", "headphoneAmps"]) {
    const matches = [...stages].filter(([, s]) => s.Kind === kind);
    const [key, stage] = matches[0] ?? [];
    if (matches.length !== 1 || stage["Path IDs"] !== id ||
        stage.Quantity != null || stage["Maximum Quantity"] != null)
      throw new Error("Expected one unquantified " + kind + " stage for " + slug);
    resolved.set(key, { ...stage, Quantity: 1, "Maximum Quantity": kind === "dac" ? 2 : null });
  }
  const counts = countStages(paths, resolved, slug, new Set(), id);
  if (counts.lineDrivers !== 0) throw new Error("Unexpected line driver for " + slug);
  return { ...counts, headphoneSignals: reasons };
}

// Keep the simple-path calculation only for models without any stage metadata.
export function stageCounts(paths, stages, slug, assumptions = [], evidence = []) {
  checkMixerSources(paths, stages, evidence, slug);
  checkAuxiliaryMics(paths, stages, slug);
  const phone = assumptions.filter(a => a.Assumption === phoneSend);
  if (phone.length) {
    const comparison = phoneComparison(paths, stages, slug, phone, evidence);
    const designs = assumptions.filter(a => a.Assumption !== phoneSend);
    if (!designs.length) throw new Error("Missing TRRS designs for " + slug);
    return comparison.finish(countDesigns(paths, stages, slug, designs, undefined, comparison));
  }
  if (assumptions.some(a => a.Assumption === guideOutput))
    return guideDesign(paths, stages, slug, assumptions);
  if (assumptions.some(a => a.Assumption === headphoneSignals))
    return headphoneRange(paths, stages, slug, assumptions, evidence);
  const returns = assumptions.filter(a => a.Assumption === internalSignals);
  if (returns.length) {
    const { id, resolved, reasons } = internalRange(paths, stages, slug, returns, evidence);
    const designs = assumptions.filter(a => a.Assumption !== internalSignals);
    return { ...countDesigns(paths, resolved, slug, designs, id), internalSignals: reasons };
  }
  return countDesigns(paths, stages, slug, assumptions);
}

function countDesigns(paths, stages, slug, assumptions, unknownReturn, phone) {
  if (!assumptions.length) return countStages(paths, stages, slug, new Set(), unknownReturn);
  const designs = new Map();
  for (const row of assumptions) {
    const [, design, id] = /^Circuit:([a-z0-9-]+):([a-z0-9-]+)$/.exec(row.Assumption) ?? [];
    const stage = stages.get(id);
    const reasons = [row["Reason EN"], row["Reason JA"]];
    if (!stage || !stageKinds.includes(stage.Kind) ||
        stage.Quantity != null || stage["Maximum Quantity"] != null ||
        !Number.isSafeInteger(row.Value) || row.Value < (["lineDrivers", "mic"].includes(stage.Kind) ? 0 : 1) ||
        (stage.Kind === "mic" && design === "base" && row.Value !== 0) ||
        reasons.some(r => typeof r !== "string" || !r.trim()))
      throw new Error("Invalid circuit assumption for " + slug + " " + row.Assumption);
    if (!designs.has(design)) designs.set(design, { values: new Map(), reasons });
    const group = designs.get(design);
    if (group.values.has(id) || group.reasons.some((r, i) => r !== reasons[i]))
      throw new Error("Duplicate circuit or conflicting reasons for " + slug + " " + design);
    group.values.set(id, row.Value);
  }
  const base = designs.get("base");
  if (!base || designs.size < 2) throw new Error("Missing circuit base or alternative for " + slug);
  designs.delete("base");
  const varied = new Set();
  for (const { values } of designs.values()) {
    for (const [id, qty] of values) {
      if (!base.values.has(id) || base.values.get(id) === qty)
        throw new Error("Missing or unchanged circuit base for " + slug + " " + id);
      varied.add(id);
    }
  }
  if (!phone && varied.size !== base.values.size)
    throw new Error("Missing circuit alternative for " + slug);
  const assumed = new Set(base.values.keys());
  // Re-run all routing and capacity checks for each complete design, including
  // exact stages and any independent, cost-invariant converter ranges.
  function resolve(values) {
    const resolved = new Map(stages);
    for (const [id, qty] of base.values)
      resolved.set(id, { ...stages.get(id), Quantity: values.get(id) ?? qty });
    const routes = phone ? phone.resolve(resolved, values === base.values) : paths;
    return countStages(routes, resolved, slug, assumed, unknownReturn);
  }
  const counts = resolve(base.values);
  const alternatives = [...designs.values()].map(({ values, reasons }) => ({ counts: resolve(values), reasons }));
  return { ...counts, circuits: { reasons: base.reasons, alternatives } };
}

// Only the additional charge for a documented auxiliary signal can vary.
// A zero here keeps its socket and input stage, and never removes a main preamp.
function checkAuxiliaryMics(paths, stages, slug) {
  const auxiliary = [...paths].filter(([, p]) => p.Role === "Aux Mic");
  const microphones = [...stages.values()].filter(s => s.Kind === "mic");
  if (!auxiliary.length && !microphones.some(s => s.Quantity == null)) return;
  const links = stage => stage["Path IDs"]?.split(",").map(id => id.trim()) ?? [];
  const fixed = new Set(), additional = new Set();
  for (const stage of microphones) {
    const assumed = stage.Quantity == null;
    let channels = 0;
    for (const id of links(stage)) {
      const path = paths.get(id);
      const covered = assumed ? additional : fixed;
      if (path?.Role !== (assumed ? "Aux Mic" : "Mic") || covered.has(id))
        throw new Error("Invalid circuit assumption for microphone path " + slug + " " + id);
      covered.add(id);
      channels += path["Input Channels"];
    }
    if (!assumed && (!channels || stage.Quantity !== channels))
      throw new Error("Missing fixed microphone count for " + slug);
  }
  if (!fixed.size || [...paths].some(([id, p]) => p.Role === "Mic" && !fixed.has(id)))
    throw new Error("Missing fixed microphone path for " + slug);
  const inputs = new Set([...stages.values()].filter(s => s.Kind === "inputStages").flatMap(links));
  for (const [id, path] of auxiliary) {
    const group = [...paths.values()].filter(p => p["Socket Group"] === path["Socket Group"]);
    if (group.some(p => p !== path && p.Role !== "Headphones") ||
        group.reduce((n, p) => n + p.Sockets, 0) !== 1)
      throw new Error("Invalid auxiliary microphone socket for " + slug + " " + id);
    const parent = path["Shared With"];
    const switched = ["Switched", "Exclusive"].includes(path.Routing) &&
      (fixed.has(parent) || paths.get(parent)?.Role === "Internal In");
    if (!additional.has(id) || path["Input Channels"] !== 1 || !inputs.has(id) ||
        !(switched || (path.Routing === "Independent" && !parent)))
      throw new Error("Invalid auxiliary microphone path for " + slug + " " + id);
  }
}

// A reviewer traces each send on the manufacturer's block diagram. Require
// the same diagram location on both ends, even when wildcard citations exist.
function checkMixerSources(paths, stages, evidence, slug) {
  for (const [id, source] of paths) {
    if (source.Role !== "Mixer Out") continue;
    const sends = [...paths].filter(([, p]) => p["Shared With"] === id);
    if (source.Routing !== "Independent" || source["Shared With"] != null || !sends.length)
      throw new Error("Invalid mixer source for " + slug + " " + id);
    const diagrams = evidence.filter(e => e.record === "io:" + id && e.field === "Role");
    for (const [send, p] of sends) {
      if (p.Role !== "Send" || !["Shared", "Parallel", "Switched"].includes(p.Routing) ||
          p["Output Channels"] > source["Output Channels"])
        throw new Error("Invalid mixer branch for " + slug + " " + send);
      const drivers = [...stages.values()].filter(row => row.Kind === "lineDrivers" &&
        row["Path IDs"]?.split(",").some(name => name.trim() === send));
      if (drivers.length !== 1)
        throw new Error("Expected one driver stage for mixer send " + slug + " " + send);
      if (!evidence.some(e => e.record === "io:" + send && e.field === "Shared With" &&
          diagrams.some(d => d.source === e.source && d.checked === e.checked && d.section === e.section)))
        throw new Error("Missing common block diagram for " + slug + " " + send);
    }
  }
}

// Only a documented branch can reuse a drive stage. Check the source in
// this design, including overrides applied to other stages in the same design.
function checkOutputDesign(paths, stages, kind, ids, qty, slug, id) {
  const phones = kind === "headphoneAmps";
  let capacity = 0, required = 0;
  for (const path of ids) {
    const p = paths.get(path);
    const channels = p["Output Channels"] / (phones ? 2 : 1);
    capacity += channels;
    const parent = p["Shared With"];
    const source = paths.get(parent);
    const linked = ["Shared", "Parallel", "Switched", "Possible"].includes(p.Routing);
    if (!linked || !source || parent === path) {
      required += channels;
    } else if (phones) {
      if (source.Role !== "Headphones" || !ids.includes(parent)) required += channels;
    } else if (source.Role !== "Mixer Out") {
      const owner = [...stages.values()].some(row =>
        row.Quantity > 0 && ["lineDrivers", "headphoneAmps", "inputStages"].includes(row.Kind) &&
        row["Path IDs"]?.split(",").some(name => name.trim() === parent));
      if (!owner) required += channels;
    }
  }
  if (qty < required || qty > capacity)
    throw new Error("Invalid output circuit count or missing source for " + slug + " " + id);
}

function countStages(paths, stages, slug, assumed, unknownOutput) {
  const io = [...paths.values()];
  const possible = new Set([...paths].filter(([, p]) => p.Routing === "Possible").map(([id]) => id));
  if (!possible.size && !stages.size && !io.some(p => p.Role != null || p["Socket Group"] != null)) return null;
  const owners = new Map();
  for (const [id, p] of paths) {
    const group = p["Socket Group"], role = p.Role;
    if (p.Domain !== "Analog" && group == null && role == null) continue;
    const internal = role === "Internal In" || role === "Internal Out" || role === "Mixer Out";
    const validSocket = internal ? group == null && p.Sockets === 0 :
      typeof group === "string" && /^[a-z0-9-]+$/.test(group) && Number.isSafeInteger(p.Sockets) && p.Sockets >= 0;
    if (p.Domain !== "Analog" || !roles.includes(role) || !validSocket)
      throw new Error("Invalid socket group or role for " + slug + " " + id);
    const hasOutput = p["Output Channels"] > 0 || id === unknownOutput;
    if ((p["Input Channels"] > 0) !== (inputRoles.includes(role) || role === "Insert") ||
        hasOutput !== (outputRoles.includes(role) || role === "Insert" || role === "Mixer Out") ||
        (role === "Headphones" && id !== unknownOutput && p["Output Channels"] % 2 !== 0))
      throw new Error("Invalid role direction or channel count for " + slug + " " + id);
    if (!internal) owners.set(group, (owners.get(group) ?? 0) + Number(p.Sockets > 0));
  }
  for (const [group, n] of owners) {
    if (n !== 1) throw new Error("Expected one socket owner for " + slug + " " + group);
  }

  const counts = {};
  const absent = new Set();
  for (const [id, row] of stages) {
    const { Kind: kind, Quantity: qty, "Path IDs": links } = row;
    const fixedZero = qty === 0 && !assumed.has(id);
    if (!validStageField("Kind", kind) || !validStageField("Quantity", qty) ||
        (fixedZero ? links != null : !validStageField("Path IDs", links)))
      throw new Error("Incomplete or invalid stage for " + slug + " " + id);
    if (absent.has(kind) || (fixedZero && Object.hasOwn(counts, kind)))
      throw new Error("Conflicting zero stage for " + slug + " " + kind);
    if (fixedZero) absent.add(kind);
    const max = row["Maximum Quantity"];
    if (max != null && (!["adc", "dac"].includes(kind) || !qty ||
        !validStageField("Maximum Quantity", max) || max <= qty))
      throw new Error("Invalid Maximum Quantity for " + slug + " " + id);
    if (!fixedZero) {
      const ids = links.split(",").map(s => s.trim());
      const auxiliary = kind === "mic" && assumed.has(id);
      if (auxiliary && qty > ids.length) throw new Error("Excess auxiliary microphone count for " + slug);
      let mixerSend = false;
      for (const path of ids) {
        const signal = paths.get(path);
        if (auxiliary ? signal?.Role !== "Aux Mic" : !accepts(kind, signal?.Role))
          throw new Error("Missing or incompatible stage path for " + slug + " " + id + " " + path);
        const parent = signal["Shared With"];
        if (kind === "lineDrivers" && paths.get(parent)?.Role === "Mixer Out") mixerSend = true;
        if ((max != null || (assumed.has(id) && ["adc", "dac"].includes(kind))) &&
            ids.includes(parent)) possible.delete(path);
      }
      if (mixerSend || (assumed.has(id) && ["lineDrivers", "headphoneAmps"].includes(kind)))
        checkOutputDesign(paths, stages, kind, ids, qty, slug, id);
    }
    const upper = kind + "Max";
    if (max != null || counts[upper] != null) {
      counts[upper] = (counts[upper] ?? counts[kind] ?? 0) + (max ?? qty);
      if (!Number.isSafeInteger(counts[upper])) throw new Error("Invalid stage maximum for " + slug);
    }
    counts[kind] = (counts[kind] ?? 0) + qty;
    if (!Number.isSafeInteger(counts[kind])) throw new Error("Invalid stage total for " + slug);
  }
  const missing = stageKinds.filter(kind => !Object.hasOwn(counts, kind));
  if (missing.length) throw new Error("Missing stages for " + slug + " " + missing.join(", "));
  if (possible.size) throw new Error("Missing converter range for possible sharing on " + slug + " " + [...possible].join(", "));
  codecCount({ ...counts, slug });
  return counts;
}
