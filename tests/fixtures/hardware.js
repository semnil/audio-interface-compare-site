import ExcelJS from "exceljs";
import { hardwareColumns } from "../../src/hardware-cost/evidence.js";

// Synthetic workbook rows exercise routing and cost arithmetic without publishing an estimate.
export function hardwareFixture(products) {
  const book = new ExcelJS.Workbook();
  for (const [name, columns] of Object.entries(hardwareColumns)) book.addWorksheet(name).addRow(columns);
  const shapes = [
    ["focusrite-scarlett-solo-4th-gen", 143, 46.5, 96, "Light rings", "USB"],
    ["focusrite-scarlett-4i4-4th-gen", 180, 60, 130, "Light rings and meter", "USB or DC", "Yes"],
    ["yamaha-urx44v", 245, 78, 182, "Touchscreen", "DC", "Yes"],
    ["focusrite-isa-c8x", 482, 88, 325, "Meters", "AC"],
  ];
  for (const [index, [slug, width, height, depth, display, power, adapter]] of shapes.entries()) {
    const { brand, model } = products.find(p => p.slug === slug);
    const add = (name, ...values) => book.getWorksheet(name).addRow([brand, model, ...values]);
    function cite(id, section = "Test") {
      add("Hardware Evidence", id, "*", { text: "Example", hyperlink: "https://example.org/" + id },
        new Date("2026-01-01T00:00:00Z"), section, "Example", "Example JA");
    }
    function path(id, name, sockets, inputs, outputs, route, parent, domain = "Analog", gain) {
      add("Hardware IO", id, name, domain, sockets, inputs, outputs, route ?? "Independent", parent, gain);
      cite("io:" + id);
    }
    const port = (domain, count) => path(domain.toLowerCase(), domain, count, null, null, null, null, domain);
    add("Hardware", width, height, depth, null, null, null, power, adapter, null, null, null, null, display);
    cite("device", "Specifications");
    for (const [key, value, en, ja] of [
      ["Lifetime Units", [100000, 30000, 10000, 1000][index], "Example production volume", "試算用の生産台数"],
      ["Tooling (USD)", 10000, "One tooling budget per model", "機種ごとに金型を用意する想定"],
      ["Rate (cents/cm²)", 1, "Uniform cost across the shell", "外装の各面に同じ単価を適用"],
      ["Separate DSP", index === 2 ? "Yes" : "No", "Example processing architecture", "試算用に設定した処理回路の構成"],
    ]) add("Hardware Assumptions", key, value, en, ja);
    for (const key of ["input", "output", "mix", "control", "digital", "panel", "power"]) cite("function:" + key);
    if (index === 3) {
      path("mic1-2", "XLR", 2, 2, null, null, null, "Analog", 79);
      path("mic3-8", "XLR", 6, 6, null, null, null, "Analog", 69);
      path("line-a", "Line", 2, 2, null, "Switched", "mic1-2");
      path("line-b", "Line", 6, 6, null, "Switched", "mic3-8");
      path("inst", "Hi-Z", 2, 2, null, "Switched", "mic1-2");
      path("insert", "Insert", 4, 2, 2, "Shared", "mic1-2");
      path("parallel", "XLR", 2, null, 2, "Parallel", "out");
      port("Digital", 8);
      port("Clock", 2);
      add("Hardware Parts", "trafo", "input", "Transformer", "LL1538", 2);
      cite("part:trafo");
    } else {
      const mics = [1, 2, 4][index];
      path("mic", "Combo", mics, mics);
      path("line", "Line", index === 1 ? 2 : 1, index === 0 ? 1 : 2);
      if (index === 1) port("Digital", 2);
    }
    if (index === 2) {
      path("headset", "Headset", 1, null, 2, "Exclusive", "hp1");
      path("main", "USB MAIN", 1, 18, 18, null, null, "USB");
      path("sub", "USB SUB", 1, 2, 2, null, null, "USB");
      path("card", "microSD", 1, 16, 2, null, null, "Media");
      port("Video", 2);
      cite("function:record");
      cite("function:video");
    } else port("USB", 1);
    const lines = [2, 4, 4, 12][index], phones = index < 2 ? 1 : 2;
    path("out", "Line", lines, null, lines, "Independent");
    path("hp1", "Headphones", phones, null, phones * 2, ["Shared", "Independent", null, null][index], index === 0 ? "out" : null);
  }
  return book;
}
