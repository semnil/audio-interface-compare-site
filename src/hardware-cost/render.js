import { areas, calculate, displayRows, enclosureCost, groups, items } from "./model.js";

const usd = cents => "$" + (cents / 100).toFixed(2);
const number = n => n.toLocaleString("en-US");

export function costHeading(lang) {
  return lang === "ja" ? "ハードウェア費の推定内訳" : "Estimated hardware cost breakdown";
}

export function renderEstimate(d, p, lang, { escapeHtml: esc, sanitizeUrl }) {
  function link(url, label) {
    const href = sanitizeUrl(url);
    if (!href) throw new Error("Invalid source link");
    return `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(label)}<span aria-hidden="true"> ↗</span><span class="sr-only" data-i18n="extSite"> (external site)</span></a>`;
  }
  if (p?.slug !== d.slug || p.micPre !== d.mic || p.hpOut !== d.hp ||
      p.mainOut + (p.lineOut ?? 0) !== d.line)
    throw new Error("Recheck evidence against catalog for " + d.slug);

  const ja = lang === "ja";
  const t = (en, jp) => ja ? jp : en;
  const lines = items(d);
  const heading = costHeading(lang);
  const enclosureCents = enclosureCost(d);
  const first = calculate(lines, false, enclosureCents);
  const { face } = areas(d.size);
  const size = d.size.join(" × ") + " mm";
  const fact = ([refs, en, jp]) => esc(t(en, jp)) + " " + [refs].flat().map(i => {
    if (!d.sources[i - 1]) throw new Error("Missing reference for " + d.slug);
    return `<a class="cite" href="#ref-${i}" aria-label="${t("Product source", "製品仕様の資料")} ${i}">[${i}]</a>`;
  }).join(" ");
  const observation = key => {
    if (key === "enclosure") return fact([d.dimensions, `Width × height × depth: ${size}.`, `幅 × 高さ × 奥行きは ${size}。`]) +
      (d.finish ? " " + fact(d.finish) : "") +
      `<span class="scenario fixed-cost" hidden>${t("This fixed estimate is included even when all editable rates are zero.", "この項目は変更できない推定額です。入力できる仮単価をすべて0にしても、小計に含まれます。")}</span>`;
    if (key === "wiring") return fact([d.dimensions, `The footprint is ${number(face)} cm². Board area and layer count are unknown.`,
      `底面積は ${number(face)} cm²。基板の面積と層数は不明。`]);
    if (key === "conversion") return fact([d.conversion,
      `Modelled capacity is ${d.capture} inputs and ${d.playback} outputs. Divide by 4 and 8 respectively, take the larger value and round up. This compares channel capacity only.`,
      `比較用に入力 ${d.capture} 本、出力 ${d.playback} 本を想定。入力を4、出力を8で割り、大きい方を切り上げる。比較するのはチャンネル数だけ。`]) +
      (d.clockPorts ? t(` Clock I/O uses ${d.clockPorts} BNC sockets.`, ` 同期信号の入出力に BNC 端子${d.clockPorts}個を使う。`) : "");
    return fact(d.facts[key]);
  };
  const assumptions = t("Trial rate (USD)", "仮単価（米ドル）");
  function line(item, i) {
    const { part, qty, cents, label } = item;
    const name = t(...label);
    const price = part ? `${t("Reference rate", "参考単価")} ${usd(cents)}` :
      `<label>${assumptions} <input aria-label="${esc(name + " " + assumptions)}" aria-describedby="rate-error-${i}" type="number" inputmode="decimal" min="0" max="9999" step="0.01" required value="${(cents/100).toFixed(2)}"></label>`;
    return `<div class="component" data-qty="${qty}" data-cents="${cents}" data-part="${part ? "reference" : ""}" data-group="${item.group}"${part ? "" : " hidden"}>
      <span>${esc(name)}<br>${price}<span class="quantity">× ${number(qty)}${item.group === "wiring" ? " cm²" : ""}</span></span>
      <strong>${part ? usd(first.costs[i]) : ""}</strong>
      ${part ? "" : `<span class="warning" id="rate-error-${i}" role="alert" hidden></span>`}</div>`;
  }

  const keys = Object.keys(groups).filter(k => d.facts[k] || ["conversion","wiring","enclosure"].includes(k));
  const missing = t("Unpriced", "未算入");
  const ordered = displayRows(keys, first);
  const slices = ordered.map(({ key, pct, offset }) =>
    `<circle class="${key}" data-slice="${key}" cx="100" cy="100" r="82" pathLength="100" stroke-dasharray="${pct} 100" stroke-dashoffset="-${offset}"${!pct ? ' visibility="hidden"' : ""}/>`
  ).join("");
  const breakdown = ordered.map(({ key: k, value, tenths }) => {
    const charges = lines.map((l, i) => l.group === k ? line(l, i) : "").join("");
    const trialOnly = charges || k === "enclosure";
    const rateTag = lines.some(l => l.group === k && !l.part)
      ? `<span class="rate-tag scenario" hidden>${t("Editable", "入力可")}</span>`
      : k === "enclosure" ? `<span class="fixed-tag scenario" hidden>${t("Fixed estimate", "固定の推定額")}</span>` : "";
    return `<details class="entry ${k}" data-key="${k}">
      <summary><span class="dot"></span><span class="function-name">${t(...groups[k])}${rateTag}</span>
        <span class="percent">${value != null ? (tenths / 10).toFixed(1) + "%" : ""}</span>
        <strong class="amount">${value != null ? usd(value) : missing}</strong></summary>
      <div class="evidence"><p>${observation(k)}</p>${charges}
        <p class="unpriced"${value != null ? " hidden" : ""}>${trialOnly ? t("Only trial rates are available for this function.", "この項目は仮単価を使う試算でのみ金額を表示します。") :
          t("No separate hardware cost established. Excluded in both views.", "専用部品の金額を特定できないため、どちらの集計からも除外します。")}</p>
      </div></details>`;
  }).join("");
  return `<section id="hardware-cost" class="hardware-cost" aria-labelledby="cost-heading">
  <div class="bar">
    <h2 id="cost-heading">${heading}</h2>
    <fieldset id="mode" hidden><legend class="sr-only">${t("Calculation scope","集計範囲")}</legend>
      <label><input type="radio" name="mode" value="parts" checked><span>${t("List prices only","公開単価のみ")}</span></label>
      <label><input type="radio" name="mode" id="trial" value="scenario"><span>${t("Include trial rates","仮単価を加える")}</span></label>
    </fieldset>
  </div>
  <p class="notice">${t("The chart estimates the share of each function using published specifications and reference parts. Actual costs and the split of the selling price are unknown. Bundled software is excluded.",
    "公開仕様と比較用部品の単価から、機能ごとの費用の割合を試算しました。実際の原価や販売価格の内訳は不明です。付属ソフトは除いています。")}
    <strong class="scenario" hidden>${t("We use trial rates for components with unknown prices. Open a row to see the evidence and edit any adjustable rates.",
      "金額が不明な部品には仮単価を使っています。各項目を開くと根拠を確認でき、一部の仮単価を変更できます。")}</strong></p>
  <div class="layout">
    <div class="visual">
      <div class="ring">
        <svg viewBox="0 0 200 200" aria-hidden="true"><g transform="rotate(-90 100 100)">${slices}</g></svg>
        <div role="status"><span class="base">${t("Reference parts","比較用部品の小計")}</span><span class="scenario" hidden>${t("Trial subtotal","仮単価込みの小計")}</span>
        <strong id="total">${usd(first.total)}</strong><span id="count">${first.rows.length} / ${keys.length} ${t("functions","項目を算入")}</span></div>
      </div>
      <div class="controls scenario" hidden>
        <div class="split"><span>${t("Reference parts","比較用部品")}</span><b>${usd(first.total)}</b></div>
        <div class="split"><span>${t("Added estimates","仮単価で加えた分")}</span><b id="extra"></b></div>
        <div class="split fixed"><span>${t("Of which, fixed enclosure estimate", "うち外装・機構の固定額")}</span><span>${usd(enclosureCents)}</span></div>
        <button type="button" id="reset">${t("Reset trial rates","仮単価を初期値に戻す")}</button>
      </div>
      <p class="note">${t("Component prices are for reference only. They vary by date and quantity. The sources below describe the product. Actual parts and quantities may differ.",
      "部品の単価は参考値です。購入時期や数量によって変わります。実機の部品や個数は試算と異なる場合があります。")}</p>
      <a href="#sources">${t("Product specification sources","製品仕様の根拠資料")} ↓</a>
    </div>
    <div class="ledger" data-enclosure-cents="${enclosureCents}" data-reference="${first.total}" data-missing="${missing}">
      <div class="heading">
        <span class="action">
          <span class="base">${t("Open a row to see evidence","項目を開いて根拠を確認")}</span>
          <span class="scenario" hidden>${t("Open a row to see evidence and edit trial rates","項目を開いて根拠を確認・仮単価を入力")}</span>
        </span>
        <span>${t("Share","比率")} ↓</span><span>${t("Per unit","1台分")}</span>
      </div>
      <div id="entries">${breakdown}</div>
      <p class="note">${t("Unpriced functions are outside the subtotal. The cost of a shared chip appears only once. Reference parts represent selected functions only.",
      "未算入の項目は小計の対象外です。複数の機能を持つ部品は1回だけ数えます。金額のある項目も、対象は明細にある部品だけです。")}</p>
    </div>
  </div>
  <noscript>${t("Enable JavaScript to change assumptions.","仮単価での試算には JavaScript が必要です。")}</noscript>
  <div id="sources" class="sources">
    <h3>${t("Product specification sources","製品仕様の根拠資料")}</h3>
    <span>${t("Checked on","確認日")} ${esc(d.checked)}</span>
    <ol>${d.sources.map(([label,url],i)=>`<li id="ref-${i+1}">${link(url,label)}</li>`).join("")}</ol>
  </div>
</section>`;
}
