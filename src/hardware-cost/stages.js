// A path describes a signal. Multiple paths can use one socket or one circuit.
export const stageKinds = ["mic", "inputStages", "adc", "dac", "lineDrivers", "headphoneAmps"];
const inputRoles = ["Mic", "Line In", "Instrument", "Aux In", "Return", "Other In", "Internal In"];
const outputRoles = ["Line Out", "Headphones", "Phone Send", "Click", "Send", "Other Out", "Internal Out"];
export const roles = [...inputRoles, ...outputRoles, "Insert"];

export function validStageField(field, value) {
  if (field === "Kind") return stageKinds.includes(value);
  if (field === "Quantity") return Number.isSafeInteger(value) && value >= 0;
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

// Keep the simple-path calculation only for models without any stage metadata.
export function stageCounts(paths, stages, slug) {
  const io = [...paths.values()];
  if (!stages.size && !io.some(p => p.Role != null || p["Socket Group"] != null)) return null;
  const owners = new Map();
  for (const [id, p] of paths) {
    const group = p["Socket Group"], role = p.Role;
    if (p.Domain !== "Analog" && group == null && role == null) continue;
    const internal = role === "Internal In" || role === "Internal Out";
    const validSocket = internal ? group == null && p.Sockets === 0 :
      typeof group === "string" && /^[a-z0-9-]+$/.test(group) && Number.isSafeInteger(p.Sockets) && p.Sockets >= 0;
    if (p.Domain !== "Analog" || !roles.includes(role) || !validSocket)
      throw new Error("Invalid socket group or role for " + slug + " " + id);
    if ((p["Input Channels"] > 0) !== (inputRoles.includes(role) || role === "Insert") ||
        (p["Output Channels"] > 0) !== (outputRoles.includes(role) || role === "Insert") ||
        (role === "Headphones" && p["Output Channels"] % 2 !== 0))
      throw new Error("Invalid role direction or channel count for " + slug + " " + id);
    if (!internal) owners.set(group, (owners.get(group) ?? 0) + Number(p.Sockets > 0));
  }
  for (const [group, n] of owners) {
    if (n !== 1) throw new Error("Expected one socket owner for " + slug + " " + group);
  }

  const counts = {};
  for (const [id, row] of stages) {
    const { Kind: kind, Quantity: qty, "Path IDs": links } = row;
    if (!validStageField("Kind", kind) || !validStageField("Quantity", qty) ||
        (qty === 0 ? links != null : !validStageField("Path IDs", links)))
      throw new Error("Incomplete or invalid stage for " + slug + " " + id);
    if (Object.hasOwn(counts, kind) && (!qty || !counts[kind]))
      throw new Error("Conflicting zero stage for " + slug + " " + kind);
    if (qty) {
      for (const path of links.split(",").map(s => s.trim())) {
        if (!accepts(kind, paths.get(path)?.Role))
          throw new Error("Missing or incompatible stage path for " + slug + " " + id + " " + path);
      }
    }
    counts[kind] = (counts[kind] ?? 0) + qty;
    if (!Number.isSafeInteger(counts[kind])) throw new Error("Invalid stage total for " + slug);
  }
  const missing = stageKinds.filter(kind => !Object.hasOwn(counts, kind));
  if (missing.length) throw new Error("Missing stages for " + slug + " " + missing.join(", "));
  return counts;
}
