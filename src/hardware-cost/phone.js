// A phone's headset standard constrains the comparison, not the product's
// wiring. Resolve missing widths on a copy only, never in source observations.
export const phoneSend = "TRRS";

export function phoneComparison(paths, stages, slug, rows, evidence) {
  const [row] = rows;
  const reasons = [row["Reason EN"], row["Reason JA"]];
  const check = (condition, detail) => {
    if (!condition) throw new Error("Invalid TRRS comparison for " + slug + ": " + detail);
  };
  check(rows.length === 1 && row.Value === 1 &&
    reasons.every(r => typeof r === "string" && r.trim()), "send count or reasons");
  const analogue = [...paths].filter(([, p]) => p.Domain === "Analog");
  const select = role => analogue.filter(([, p]) => p.Role === role);
  function checkFields(id, required) {
    const fields = new Set(evidence.filter(e => e.record === "io:" + id).map(e => e.field));
    check(fields.size === required.length && required.every(k => fields.has(k)), "path evidence " + id);
  }
  const [send, jack] = select("Phone Send")[0] ?? [];
  const [speaker] = select("Line Out").find(([, p]) => p["Output Channels"] == null) ?? [];
  const [aux] = select("Aux In")[0] ?? [];
  const wireless = [...paths].filter(([, p]) => p.Interface === "Bluetooth");
  check(select("Phone Send").length === 1 && jack.Interface === "3.5 mm TRRS" &&
    jack.Sockets === (speaker ? 2 : 1), "phone outputs");
  check(select("Aux In").length === Number(!!speaker) && wireless.length === Number(!!speaker),
    "speaker, AUX and receiver must be documented together");
  if (speaker) {
    const [id, receiver] = wireless[0];
    check(receiver.Domain === "Digital" && receiver.Sockets === 0 && receiver.Routing === "Independent" &&
      receiver["Input Channels"] == null && receiver["Output Channels"] == null, "wireless receiver");
    checkFields(id, ["Interface", "Domain", "Sockets", "Routing"]);
  }

  const socketFields = ["Role", "Interface", "Domain", "Sockets", "Socket Group"];
  const inputs = [], lines = [], phones = [], mics = [];
  let inCount = 0, outCount = jack.Sockets * row.Value;
  for (const [id, p] of analogue) {
    const a = p["Input Channels"], b = p["Output Channels"];
    const conditional = id === send || id === speaker || id === aux;
    if (conditional) {
      checkFields(id, socketFields);
      check(a == null && b == null && p.Routing == null && !p["Shared With"] &&
        (id === send || (p.Sockets === 1 && p.Interface === "3.5 mm TRS")), "unknown signal " + id);
      if (id === aux) {
        inputs.push(id);
        inCount += 2;
      } else lines.push(id);
      continue;
    }
    if (p.Role === "Instrument" || p.Role === "Line In") {
      const mic = paths.get(p["Shared With"]);
      check(p.Routing === "Exclusive" && p.Sockets === 0 && mic?.Role === "Mic" &&
        p["Socket Group"] === mic["Socket Group"] && a === mic["Input Channels"], "combo switch " + id);
      inputs.push(id);
      continue;
    }
    check(!p["Shared With"] && p.Sockets > 0, "unverified sharing " + id);
    if (p.Role === "Mic") {
      check(p.Interface === "Combo" && p.Routing === "Independent" && a === p.Sockets, "mic inputs");
      inputs.push(id);
      mics.push(id);
      inCount += a;
    } else if (p.Role === "Headphones") {
      check(p.Interface === "Headphones" && p.Routing === "Independent" && p.Sockets === 2 && b === 2, "monitor pair");
      phones.push(id);
    } else {
      const camera = p.Interface === "3.5 mm TRS" && p.Sockets === 1 && p.Routing == null;
      const pair = p.Sockets === 2 && p.Routing === "Independent";
      check(!speaker && p.Role === "Line Out" && b === 2 && (pair || camera), "other output " + id);
      if (camera) checkFields(id, [...socketFields, "Output Channels"]);
      lines.push(id);
      outCount += b;
    }
  }
  check(phones.length === 1 && mics.length > 0, "main inputs and one monitor mix");
  check(speaker || (lines.length === 3 && outCount === 5 &&
    lines.some(id => paths.get(id).Sockets === 2) && lines.some(id => paths.get(id).Routing == null && id !== send)),
    "separate main and camera outputs");
  // The four totals are assumptions, even those that stay fixed in every design.
  const groups = { mic: mics, inputStages: inputs, adc: inputs, dac: [...lines, ...phones],
    lineDrivers: lines, headphoneAmps: phones };
  check(stages.size === Object.keys(groups).length, "stage groups");
  for (const [kind, ids] of Object.entries(groups)) {
    const stage = [...stages.values()].find(s => s.Kind === kind);
    const linked = stage?.["Path IDs"]?.split(",").map(id => id.trim());
    const fixed = kind === "mic" ? inCount - (aux ? 2 : 0) : kind === "headphoneAmps" ? 1 : null;
    check(linked?.length === ids.length && ids.every(id => linked.includes(id)) &&
      (stage.Quantity ?? null) === fixed && stage["Maximum Quantity"] == null, kind);
  }

  // Compare each permitted design once. A speculative return never owns a socket.
  const combinations = new Set(speaker ? ["0/2", "0/1", "2/2", "2/1"] : ["0/0", "1/0", "2/0"]);
  function resolve(resolved, base) {
    const totals = Object.fromEntries([...resolved.values()].map(s => [s.Kind, s.Quantity]));
    const extra = totals.adc - inCount, width = totals.lineDrivers - outCount;
    check(totals.inputStages === totals.adc && totals.dac === totals.lineDrivers + 2 &&
      (!base || (extra === 0 && width === (speaker ? 2 : 0))) && combinations.delete(extra + "/" + width),
      "inconsistent or repeated design");
    const projected = new Map(paths);
    projected.set(send, { ...jack, "Output Channels": jack.Sockets * row.Value });
    if (speaker) {
      projected.set(speaker, { ...paths.get(speaker), "Output Channels": width });
      projected.set(aux, { ...paths.get(aux), "Input Channels": 2 });
    }
    return projected;
  }
  function finish(counts) {
    check(!combinations.size, "missing alternative");
    return { ...counts, phoneComparison: reasons };
  }
  return { resolve, finish };
}
