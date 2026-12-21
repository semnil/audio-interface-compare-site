import { codecCount } from "./stages.js";

// English, Japanese. Keys describe functions, never a physical part or a pricing source.
export const groups = {
  input: ["Analogue input", "アナログ入力"],
  conversion: ["Conversion & clock", "音声変換・同期"],
  output: ["Analogue output", "アナログ出力"],
  mix: ["Processing & mixing", "音声処理・ミキシング"],
  digital: ["Digital connections", "デジタル接続"],
  control: ["Device control", "本体制御"],
  panel: ["Controls & display", "操作・表示"],
  power: ["Power supply", "電源供給"],
  wiring: ["Boards & wiring", "内部接続・配線"],
  enclosure: ["Enclosure & fittings", "外装・機構"],
  record: ["Onboard recording", "本体録音・再生"],
  video: ["Video I/O", "映像入出力"],
};

// The date applies only to rates checked in this run. See discover-products step 4c.
export const referencePricesCheckedOn = "2026-12-22";

// US cents per piece, price source, English and Japanese labels.
const references = {
  SSM2019: [332, "official", "Mic preamp", "マイクプリアンプ"],
  AD1938: [763, "official", "4 ADC / 8 DAC codec with clock", "変換チップ（入力4・出力8、同期機能付き）"],
  "ADA4075-2": [113, "official", "One dual op amp per dedicated line driver channel", "専用のライン駆動回路1本あたり2回路入りオペアンプ1個"],
  SSM6322: [297, "official", "Stereo headphone amp", "ステレオヘッドホンアンプ"],
  ADAU1452: [908, "official", "Audio DSP", "音声処理用 DSP"],
  "ADSP-21489": [1000, "official", "SHARC DSP", "SHARC 系 DSP"],
};

// Rate scale is illustrative. The reference case series bounds the usable area.
export const sheetMetal = { baseCents: 150, centsPerCm2: 0.85, minArea: 34.8, maxArea: 3300 };

export function sheetComparison(d) {
  const { shell } = areas(d.size);
  const { baseCents, centsPerCm2, minArea, maxArea } = sheetMetal;
  if (shell == null || shell < minArea || shell > maxArea)
    throw new RangeError("Sheet comparison outside area range for " + d.slug);
  return Math.round(baseCents + shell * centsPerCm2);
}

export function toolingCharge(toolingUSD, units) {
  if (!Number.isSafeInteger(units) || units < 1 || !Number.isFinite(toolingUSD) || toolingUSD < 0)
    throw new RangeError("Invalid tooling allocation");
  const cents = Math.round(toolingUSD * 100 / units);
  if (!Number.isSafeInteger(cents)) throw new RangeError("Invalid tooling amount");
  return cents;
}

export function enclosureCost(d, rates = d.enclosure) {
  if (rates === "Sheet") return sheetComparison(d);
  if (rates == null) return null;
  const { units, toolingUSD, centsPerCm2 } = rates;
  if (!Number.isFinite(centsPerCm2) || centsPerCm2 < 0) throw new RangeError("Invalid enclosure rates for " + d.slug);
  const { shell } = areas(d.size);
  if (shell == null) throw new RangeError("Enclosure cost requires full dimensions for " + d.slug);
  return Math.round(shell * centsPerCm2) + toolingCharge(toolingUSD, units);
}

export function areas(size) {
  if (size === null) return { face: null, shell: null };
  const [sideA, height, sideB] = size;
  const positive = v => Number.isFinite(v) && v > 0;
  if (!positive(sideA) || !positive(sideB) || (height !== null && !positive(height)))
    throw new RangeError("Invalid enclosure dimensions");
  const base = sideA * sideB;
  const face = base / 100;
  const shell = height === null ? null : 2 * (sideA * height + height * sideB + base) / 100;
  if (!positive(face) || (shell !== null && !positive(shell))) throw new RangeError("Invalid enclosure area");
  return { face, shell };
}

export function items(d, { includeDriver = false } = {}) {
  const { face } = areas(d.size);
  const lines = [];
  function add(group, qty, cents, label, part, source) {
    // Keep a reference line for a driver fitted only in another design.
    if (qty === 0 && !(includeDriver && part === "ADA4075-2")) return;
    if (!Object.hasOwn(groups, group) || !(Number.isFinite(qty) && qty >= 0) ||
        !(Number.isSafeInteger(cents) && cents > 0)) throw new Error("Invalid cost line in " + d.slug);
    lines.push({ group, qty, cents, label, part, source });
  }
  function chip(group, qty, part) {
    const [rate, source, ...label] = references[part];
    add(group, qty, rate, label, part, source);
  }
  chip("input", d.mic, "SSM2019");
  chip("conversion", codecCount(d), "AD1938");
  chip("output", d.lineDrivers, "ADA4075-2");
  chip("output", d.headphoneAmps, "SSM6322");
  if (d.processor) chip("mix", d.processor.qty, d.processor.part);
  else if (d.dsp) chip("mix", 1, "ADAU1452");

  // Round-number examples for exploring sensitivity only. All can be edited.
  add("input", d.inputSockets, 100, ["Analogue input & insert sockets", "入力と外部機器の送受信端子"]);
  add("input", d.inputStages, 150, ["Switching, input buffers and passives per input", "入力ごとの切替・信号を受ける回路・抵抗など"]);
  if (d.transformers) add("input", d.transformers, 4000, ["LL1538 transformer", "LL1538 トランス"]);
  if (d.clockPorts) add("conversion", d.clockPorts, 150, ["Word clock BNC socket", "機器間の同期用 BNC 端子"]);
  add("output", d.outputSockets, 100, d.specialOutputs ? ["Analogue output sockets", "アナログ出力端子"] :
    ["Line and headphone sockets", "ラインとヘッドホンの端子"]);
  if (d.usb) add("digital", 1, 600, ["USB audio controller", "USB 音声の転送を担う制御回路"]);
  add("digital", d.usb, 100, ["Data port and signal protection", "通信用端子と信号線の保護回路"]);
  const portCents = 150;
  if (d.extraDigital) add("digital", d.extraDigital, portCents, ["Other data ports and interface circuits", "その他のデジタル端子と接続回路"]);
  add("control", 1, 150, ["Settings memory and control I/O", "設定の保存と操作信号の入出力"]);
  if (d.pedalSockets) add("control", d.pedalSockets, portCents, ["Footswitch or pedal jacks", "フットスイッチ・ペダル端子"]);
  const panel = {
    rings: [500, "Knobs, buttons and light rings", "つまみ・ボタン・光のリング"],
    meters: [1500, "Knobs, switches and meter panel", "つまみ・スイッチ・メーター部"],
    touch: [2500, "Touch panel and encoders", "タッチ画面とエンコーダー"],
  }[d.panel];
  if (panel) add("panel", 1, panel[0], panel.slice(1));
  const supply = {
    bus: d.phantom
      ? [300, "USB power conversion and 48 V supply", "USB の電圧変換と 48 V 供給"]
      : [300, "USB power conversion", "USB の電圧変換"],
    aux: d.phantom
      ? [500, "Adapter, power inlet, regulation and 48 V supply", "アダプターと給電端子・電圧調整・48 V 供給"]
      : [500, "Adapter, power inlet and regulation", "アダプターと給電端子・電圧調整"],
    mains: [2000, "Mains supply and DC regulation", "交流から直流への変換と電圧調整"],
    adapter: [1200, "External adapter and DC regulation", "外部アダプターと電圧調整"],
  }[d.supply];
  if (supply) add("power", 1, supply[0], supply.slice(1));
  if (face != null) add("wiring", face, 2, ["Board allowance per cm² of footprint", "底面積 1 cm² あたりの基板費"]);
  if (d.facts.record) add("record", 1, 200, d.card
    ? ["Card socket and local circuitry", "カード端子と周辺回路"]
    : ["Recording media connector and local circuitry", "記録媒体の接続端子と周辺回路"]);
  if (d.facts.video) add("video", 1, 1500, ["HDMI ports and capture circuitry", "HDMI 端子と映像取り込み回路"]);
  return lines;
}

// Product pages and the client-side calculator use the same calculation.
// Amounts are rounded per line to cents. Allocate spare tenths by largest remainder.
export function calculate(lines, scenario, enclosureCents) {
  const amounts = {};
  const costs = lines.map(({ group, qty, cents, part }) => {
    if (!part && !scenario) return null;
    if (qty === 0) return 0;
    const cost = Math.round(qty * cents);
    if (!Number.isSafeInteger(cost) || cost < 0) throw new RangeError("Invalid line amount");
    amounts[group] = (amounts[group] ?? 0) + cost;
    return cost;
  });
  if (scenario && enclosureCents != null) {
    if (!Number.isSafeInteger(enclosureCents) || enclosureCents < 0) throw new RangeError("Invalid enclosure amount");
    amounts.enclosure = enclosureCents;
  }
  const rows = Object.entries(amounts).map(([key, value]) => ({ key, value }));
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  if (!Number.isSafeInteger(total) || total < 0) throw new RangeError("Invalid subtotal");
  if (!total) return { total, rows: rows.map(r => ({ ...r, tenths: 0 })), costs };
  let spare = 1000;
  for (const r of rows) {
    r.tenths = Math.floor(r.value * 1000 / total);
    spare -= r.tenths;
  }
  const remainder = r => r.value * 1000 % total;
  for (const r of [...rows].sort((a, b) => remainder(b) - remainder(a)).slice(0, spare)) r.tenths++;
  return { total, rows, costs };
}

// The exact share and amount have the same order. Keep unpriced functions after explicit zeros.
export function displayRows(keys, { rows, total }) {
  const priced = new Map(rows.map(r => [r.key, r]));
  const ordered = keys.map(key => priced.get(key) ?? { key });
  ordered.sort((a, b) => (b.value ?? -1) - (a.value ?? -1) || (b.tenths ?? 0) - (a.tenths ?? 0));
  let offset = 0;
  return ordered.map(row => {
    const pct = total ? 100 * (row.value ?? 0) / total : 0;
    const result = { ...row, pct, offset };
    offset += pct;
    return result;
  });
}
