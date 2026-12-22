// The build embeds this function with the shared calculation functions.
export function initHardwareCost(calculate, displayRows) {
  const region = document.getElementById("hardware-cost");
  const byId = id => document.getElementById(id);
  const all = selector => Array.from(region.querySelectorAll(selector));
  const money = cents => "$" + (cents / 100).toFixed(2);
  const entries = new Map(all(".entry").map(node => [node.dataset.key, node]));
  const slices = new Map(all("[data-slice]").map(node => [node.dataset.slice, node]));
  const components = all(".component");
  const designs = all(".design");
  const cases = all("[data-case-cents]");
  const caseSubtotal = region.querySelector("[data-assumed-case-cents]");
  const omitted = all("[data-omit-dsp]");
  const quantities = components.map(node => node.dataset.alternatives?.split(",").map(Number));
  const { missing, reference, enclosureCents } = region.querySelector(".ledger").dataset;
  const trial = byId("trial");
  const ja = document.documentElement.lang === "ja";

  const rates = all(".component input");
  const accepted = new Map(rates.map(rate => [rate, Number(rate.closest(".component").dataset.cents)]));

  // Move existing nodes so open evidence and edited rates survive a change in rank.
  function place(node, index) {
    const parent = node.parentNode;
    const next = parent.children[index];
    if (next === node) return;
    if (parent.moveBefore) {
      parent.moveBefore(node, next);
    } else {
      const active = document.activeElement;
      const restore = node.contains(active);
      parent.insertBefore(node, next);
      if (restore) active.focus({ preventScroll: true });
    }
  }

  function update() {
    const scenario = trial.checked;
    const lines = components.map(node => {
      const { group, qty, part, cents } = node.dataset;
      const rate = node.querySelector("input");
      return { group, qty: Number(qty), part,
        cents: rate && scenario ? accepted.get(rate) : Number(cents) };
    });
    const enclosure = enclosureCents ? Number(enclosureCents) : null;
    const result = calculate(lines, scenario, enclosure);
    const { rows, costs, total } = result;
    for (const node of all(".scenario")) node.hidden = !scenario;
    for (const node of all(".base")) node.hidden = scenario;
    byId("total").textContent = rows.length ? money(total) : missing;
    if (scenario && caseSubtotal) {
      caseSubtotal.textContent = money(total + Number(caseSubtotal.dataset.assumedCaseCents));
    }
    for (const node of omitted) node.textContent = money(total - Number(node.dataset.omitDsp));
    if (scenario) for (const node of cases) {
      // Replace the included shell, if any. Never add the same case twice.
      const alternative = calculate(lines, true, Number(node.dataset.caseCents));
      const share = (alternative.rows.find(r => r.key === "enclosure").tenths / 10).toFixed(1) + "%";
      const delta = money(alternative.total - total);
      node.textContent = ja ? `筐体の比率 ${share}・小計 ${money(alternative.total)}（+${delta}）`
        : `Enclosure share ${share} · Subtotal ${money(alternative.total)} (+${delta})`;
    }
    designs.forEach((node, index) => {
      let amount = total;
      if (index) {
        const variant = lines.map((line, i) => ({ ...line, qty: quantities[i]?.[index - 1] ?? line.qty }));
        amount = calculate(variant, scenario, enclosure).total;
        const diff = amount - total;
        node.querySelector(".delta").textContent = (diff < 0 ? "−" : diff > 0 ? "+" : "") + money(Math.abs(diff));
      }
      node.querySelector(".subtotal").textContent = money(amount);
    });
    region.classList.toggle("long-amounts", total >= 1000000);
    byId("count").textContent = rows.length + " / " + entries.size + (ja ? " 項目を算入" : " functions");
    if (scenario) byId("extra").textContent = money(total - Number(reference));
    components.forEach((node, i) => {
      node.hidden = costs[i] == null;
      node.querySelector("strong").textContent = node.hidden ? "" : money(costs[i]);
    });
    const ordered = displayRows([...entries.keys()], result);
    ordered.forEach(({ key, value, tenths, pct, offset }, index) => {
      const entry = entries.get(key);
      const circle = slices.get(key);
      entry.querySelector(".amount").textContent = value == null ? missing : money(value);
      entry.querySelector(".percent").textContent = value == null ? "" : (tenths / 10).toFixed(1) + "%";
      entry.querySelector(".unpriced").hidden = value != null;
      circle.setAttribute("visibility", pct ? "visible" : "hidden");
      circle.setAttribute("stroke-dasharray", pct + " 100");
      circle.setAttribute("stroke-dashoffset", -offset);
      place(entry, index);
      place(circle, index);
    });
  }

  // Drafts stay in the input. Only valid changes commit a new amount.
  function validate(rate) {
    const warning = byId(rate.getAttribute("aria-describedby"));
    const valid = rate.validity.valid;
    if (valid) {
      rate.removeAttribute("aria-invalid");
      warning.hidden = true;
      warning.textContent = "";
    } else {
      rate.setAttribute("aria-invalid", "true");
      const last = money(accepted.get(rate));
      warning.hidden = false;
      warning.textContent = ja
        ? "0〜9,999 ドルを小数第2位までで入力してください。直前の単価 " + last + " で計算しています。"
        : "Enter $0 to $9,999 with up to two decimal places. The calculation still uses " + last + ".";
    }
    return valid;
  }
  region.addEventListener("input", event => {
    if (!event.isComposing && accepted.has(event.target)) validate(event.target);
  });
  region.addEventListener("change", event => {
    const rate = event.target;
    if (accepted.has(rate)) {
      if (!validate(rate)) return;
      accepted.set(rate, Math.round(rate.valueAsNumber * 100));
    }
    update();
  });
  byId("reset").addEventListener("click", () => {
    for (const rate of rates) {
      rate.value = rate.defaultValue;
      validate(rate);
      accepted.set(rate, Math.round(rate.valueAsNumber * 100));
    }
    update();
  });
  update();
  byId("mode").hidden = false;
}
