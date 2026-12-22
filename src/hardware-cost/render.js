import { areas, calculate, displayRows, enclosureCost, groups, items, referencePricesCheckedOn, sheetComparison, sheetMetal, toolingCharge } from "./model.js";

const usd = cents => "$" + (cents / 100).toFixed(2);
const number = n => n.toLocaleString("en-US", { maximumFractionDigits: 12 });

function costHeading(lang) {
  return lang === "ja" ? "ハードウェア費の推定内訳" : "Estimated hardware cost breakdown";
}

export function renderEstimate(d, p, lang, { escapeHtml: esc, sanitizeUrl }) {
  function link(url, label) {
    const href = sanitizeUrl(url);
    if (!href) throw new Error("Invalid source link");
    return `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(label)}<span aria-hidden="true"> ↗</span><span class="sr-only" data-i18n="extSite"> (external site)</span></a>`;
  }
  if (p?.slug !== d.slug) throw new Error("Recheck evidence against catalog for " + d.slug);

  const ja = lang === "ja";
  const t = (en, jp) => ja ? jp : en;
  const alternatives = d.circuits?.alternatives ?? [];
  const varies = key => alternatives.some(({ counts }) => counts[key] !== d[key]);
  const drivers = varies("lineDrivers"), amps = varies("headphoneAmps");
  const options = { includeDriver: drivers };
  const lines = items(d, options);
  const channels = (key, counts = d) => counts[key + "Max"] == null ? counts[key] : counts[key] + "–" + counts[key + "Max"];
  const signalReason = d.headphoneSignals ?? d.internalSignals;
  const designs = alternatives.map(({ counts, reasons }) => ({
    counts, reasons, lines: items({ ...d, ...counts }, options),
  }));
  const heading = costHeading(lang);
  const enclosureCents = enclosureCost(d);
  const assumedSheet = d.assumptions.caseBasis?.value === "Sheet" && enclosureCents == null;
  const sheetCents = d.assumptions.caseBasis ? sheetComparison(d) : null;
  const first = calculate(lines, false, enclosureCents);
  const { face, shell } = areas(d.size);
  const excluded = face == null
    ? t("The footprint is unknown. Both subtotals exclude board and enclosure costs.",
      "底面積が不明なため、どちらの小計にも基板費と筐体費を含めていません。")
    : shell == null ? t("The height is unknown. Both subtotals exclude the enclosure cost.",
      "高さが不明なため、どちらの小計にも筐体費を含めていません。") : "";
  const reason = key => esc(t(...d.assumptions[key].reasons));
  function circuitDetails() {
    if (!designs.length) return "";
    const inputs = varies("inputStages"), mics = varies("mic");
    function row({ counts, reasons, lines }, index) {
      const amount = calculate(lines, false, enclosureCents).total;
      const diff = amount - first.total;
      const delta = (diff < 0 ? "−" : diff > 0 ? "+" : "") + usd(Math.abs(diff));
      const label = index ? t("Alternative ", "別案") + index : t("Chart basis", "基準案");
      const stages = [
        mics && t(`Mic preamp equivalents ${counts.mic}`, `マイク増幅 ${counts.mic}本相当`),
        inputs && t(`Input stages ${counts.inputStages}`, `入力段 ${counts.inputStages}`),
        drivers && t(`Line drivers ${counts.lineDrivers}`, `ライン駆動回路 ${counts.lineDrivers}本`),
        amps && t(`Stereo headphone amps ${counts.headphoneAmps}`, `ヘッドホンアンプ ${counts.headphoneAmps}組`),
      ].filter(Boolean).map(text => ` <span class="stage-count">· ${text}</span>`).join("");
      return `<li class="design">
        <div><b>${label}</b> <span>A/D ${channels("adc", counts)} · D/A ${channels("dac", counts)}${stages}</span>
          <p>${esc(t(...reasons))}</p></div>
        <div class="comparison"><b class="subtotal">${usd(amount)}</b>${index ? `<span>${t("Difference", "差額")} <span class="delta">${delta}</span></span>` : ""}</div>
      </li>`;
    }
    const base = { counts: d, reasons: d.circuits.reasons, lines };
    return `<section class="circuits" aria-labelledby="circuits-heading">
      <h3 id="circuits-heading">${t("Circuit assumptions and cost differences", "回路数の仮定と設計条件による差額")}</h3>
      <p>${t("The chart uses the first design. A/D and D/A count channels converted to digital and back to analogue. Each alternative uses the same rates and shows its subtotal and difference from the chart.",
        "グラフと表には基準案を使います。A/D はデジタルに、D/A はアナログに変換する信号の本数です。別案も同じ単価で計算し、小計と基準案との差額を示します。")}</p>
      ${mics ? `<p>${t("Each design keeps the main mic preamps. For an auxiliary mic, we compare the cost with and without a separate SSM2019 equivalent. The actual circuit and part cost are unknown.",
        "主入力のマイクプリアンプ数は全案で共通です。補助マイクの増幅費を別に加える場合は、1本につき SSM2019 1個分で換算します。実際の回路と部品の価格は不明です。")}</p>` : ""}
      ${inputs ? `<p>${t("Input stages receive the analogue signals. Their cost is included only with trial rates.",
        "入力段はアナログ信号を受ける回路です。費用は「仮単価を加える」でのみ算入します。")}</p>` : ""}
      <ul aria-live="polite">${[base, ...designs].map(row).join("")}</ul>
    </section>`;
  }
  function enclosureDetails() {
    if (sheetCents != null) {
      const base = usd(sheetMetal.baseCents);
      const rate = number(sheetMetal.centsPerCm2);
      const area = number(shell);
      const comparison = enclosureCents == null;
      const title = comparison ? t("Sheet metal example only", "板金を仮定した場合の参考額")
        : t("Enclosure assumptions set by this site", "このサイトで設定した筐体費の仮定");
      const scope = assumedSheet
        ? t("The chart and table exclude the enclosure. Select “Include trial rates” to see a separate subtotal with the enclosure below the chart.",
          "グラフと表の小計には筐体費を含めません。「仮単価を加える」を選ぶと、グラフの下に筐体費込みの参考小計を表示します。")
        : comparison ? t("Excluded from the chart and both subtotals.", "グラフにも、どちらの小計にも含めません。")
        : t("Included only with trial rates.", "「仮単価を加える」でのみ小計に含めます。");
      const budget = 10000;
      const examples = [1000, 10000, 100000].map(units => {
        const allocation = toolingCharge(budget, units);
        const amount = sheetCents + allocation;
        const label = t(`${number(units)} units · ${usd(allocation)} for tooling`,
          `${number(units)}台・金型などの負担額 ${usd(allocation)}`);
        return `<li>${label}<br>${t("Enclosure", "筐体費")} ${usd(amount)}
          <span class="scenario" hidden> · <span data-case-cents="${amount}"></span></span></li>`;
      });
      return `<div class="assumptions"><b>${title}</b>
        <p>${reason("caseBasis")} ${scope}</p>
        <p>${t(`Base ${base} + ${area} cm² × ${rate} US cents/cm² = ${usd(sheetCents)} per unit.`,
          `基本額 ${base} ＋ 表面積 ${area} cm² × ${rate} 米セント/cm² ＝ 1台あたり ${usd(sheetCents)}。`)}</p>
        <p>${t(`Tooling cost and production volume are unknown. The examples below split $${number(budget)} across the units sharing the tools. They do not change the chart.`,
          `金型・治具の費用と生産台数は不明です。以下は総額を ${number(budget)} ドルと仮定し、同じ型を使う累計台数で割った例です。グラフには含めません。`)}</p>
        <ul>${examples.join("")}</ul></div>`;
    }
    if (!d.enclosure) {
      if (shell != null && (shell < sheetMetal.minArea || shell > sheetMetal.maxArea)) {
        const range = number(sheetMetal.minArea) + "–" + number(sheetMetal.maxArea) + " cm²";
        return `<p>${t(`The surface area of ${number(shell)} cm² falls outside the sheet metal comparison range (${range}).`,
          `表面積 ${number(shell)} cm² は板金の比較式を使える範囲（${range}）外です。`)}</p>`;
      }
      return "";
    }
    const { units, toolingUSD, centsPerCm2 } = d.enclosure;
    const row = (key, label, value) => `<li>${label} <b>${value}</b> · ${reason(key)}</li>`;
    const rows = [
      row("units", t("Lifetime units", "累計生産台数"), number(units)),
      row("toolingUSD", t("Tooling cost", "金型費"), "$" + number(toolingUSD)),
      row("centsPerCm2", t("Surface rate", "面積単価"), number(centsPerCm2) + t(" US cents/cm²", " 米セント/cm²")),
    ];
    const formula = t(
      `Surface area (${number(shell)} cm²) × rate + tooling cost ÷ lifetime units. The result is fixed at ${usd(enclosureCents)} per unit in the trial view.`,
      `表面積（${number(shell)} cm²）× 面積単価に、金型費を累計生産台数で割った額を加えます。仮単価での試算では1台あたり ${usd(enclosureCents)} で固定します。`
    );
    return `<div class="assumptions"><b>${t("Enclosure assumptions set by this site", "このサイトで設定した筐体費の仮定")}</b><ul>${rows.join("")}</ul>${formula}</div>`;
  }
  function sizeDescription() {
    if (face == null) return d.facts.enclosure;
    if (shell == null) {
      const [width, , depth] = d.size;
      return [d.dimensions, `Width ${width} mm, depth ${depth} mm.`, `幅 ${width} mm、奥行き ${depth} mm。`];
    }
    if (!d.lengthWith) {
      const size = d.size.join(" × ") + " mm";
      return [d.dimensions, `Width × height × depth: ${size}.`, `幅 × 高さ × 奥行きは ${size}。`];
    }
    const [length, height, side] = d.size;
    const mm = value => `${value}\u00a0mm`;
    const label = d.lengthWith === "width" ? "幅" : "奥行き";
    return [d.dimensions,
      `Length ${mm(length)}, ${d.lengthWith} ${mm(side)}, height ${mm(height)}. The source does not identify the front edge.`,
      `長さ ${mm(length)}、${label} ${mm(side)}、高さ ${mm(height)}。どちらの辺が正面かは不明です。`];
  }
  const fact = ([refs, en, jp]) => esc(t(en, jp)) + " " + [refs].flat().map(i => {
    if (!d.sources[i - 1]) throw new Error("Missing reference for " + d.slug);
    return `<a class="cite" href="#ref-${i}" aria-label="${t("Product source", "製品仕様の資料")} ${i}">[${i}]</a>`;
  }).join(" ");
  const observation = key => {
    if (key === "enclosure") return fact(sizeDescription()) +
      (face != null && d.facts.enclosure ? " " + fact(d.facts.enclosure) : "") +
      (d.shellFacts ?? []).map(data => " " + fact(data)).join("") +
      (d.finish ? " " + fact(d.finish) : "");
    if (key === "wiring" && face == null) return fact(d.facts.enclosure);
    if (key === "wiring") return fact([d.dimensions, `The footprint is ${number(face)} cm². Board area and layer count are unknown.`,
      `底面積は ${number(face)} cm²。基板の面積と層数は不明。`]);
    if (key === "conversion") return fact([d.conversion,
      `Modelled capacity is ${channels("adc")} inputs and ${channels("dac")} outputs. Divide by 4 and 8 respectively, take the larger value and round up. This compares channel capacity only.`,
      `比較用に入力 ${channels("adc")} 本、出力 ${channels("dac")} 本を想定。入力を4、出力を8で割り、大きい方を切り上げる。比較するのはチャンネル数だけ。`]) +
      (signalReason ? " " + esc(t(...signalReason)) : d.adcMax || d.dacMax ? t(" The exact channel count is unknown. Both ends of the range require the same number of comparison chips.",
        " 正確な変換数は不明です。下限と上限のどちらで計算しても比較用チップの個数は同じです。") : "") +
      (d.clockPorts ? t(` Clock I/O uses ${d.clockPorts} BNC sockets.`, ` 同期信号の入出力に BNC 端子${d.clockPorts}個を使う。`) : "");
    const note = d.facts[key] ? fact(d.facts[key]) : "";
    if (key === "mix" && d.processor) {
      const { qty, citations } = d.processor;
      const name = d.processor.name === "Audio DSP" ? t("Audio DSP", "音声処理用 DSP") : d.processor.name;
      if (!d.assumptions.dspCount) return note + " " + fact([citations,
        `The documented count for ${name} is ${qty}.`, `${name} の搭載数は${qty}個です。`]);
      const cost = first.costs[lines.findIndex(line => line.group === "mix" && line.part)];
      const delta = usd(cost);
      return note + " " + fact([citations, `The exact ${name} count is unknown.`,
        `${name} の正確な搭載数は不明です。`]) +
        ` <span class="assumptions">${reason("dspCount")} ${t(
          `<br>Subtotal excluding the DSP (−${delta})`,
          `<br>専用 DSP を除く小計（−${delta}）`)} <b data-omit-dsp="${cost}">${usd(first.total - cost)}</b></span>`;
    }
    if (key !== "mix" || !d.assumptions.dsp) return note;
    const message = d.dsp ? t("This site assumes a separate DSP.", "このサイトでは専用の DSP を1個使うと仮定します。")
      : t("This site assumes no separate DSP.", "このサイトでは専用の DSP を使わないと仮定します。");
    return `${note} <span class="assumptions">${message} ${reason("dsp")}</span>`;
  };
  const assumptions = t("Trial rate (USD)", "仮単価（米ドル）");
  function priceBasis({ part, source }) {
    if (source === "unverified") return t("Unverified example rate", "計算例の単価（未確認）");
    const date = `<time datetime="${referencePricesCheckedOn}">${t("Checked on", "確認日")} ${referencePricesCheckedOn}</time>`;
    if (source === "official") return t("Analog Devices 1ku List Price", "Analog Devices の1,000個購入時の公表単価") + " · " + date;
    if (source !== "findchips") throw new Error("Unknown reference price source for " + part);
    const listing = link("https://www.findchips.com/search/" + part, t("Findchips manufacturer listing", "Findchips のメーカー直販欄"));
    return `${listing} · ${t("Reference price at 1,000 units", "数量1,000の参考単価")} · ${date}`;
  }
  function line(item, i) {
    const { part, qty, cents, label } = item;
    const name = t(...label) + (qty === 0 ? t(" (alternatives only)", "（別案のみ）") : "");
    const price = part ? `${t("Reference rate", "参考単価")} ${usd(cents)}` :
      `<label>${assumptions} <input aria-label="${esc(name + " " + assumptions)}" aria-describedby="rate-error-${i}" type="number" inputmode="decimal" min="0" max="9999" step="0.01" required value="${(cents/100).toFixed(2)}"></label>`;
    const reference = part ? `<span class="reference-source">
      ${link("https://www.analog.com/en/products/" + part.toLowerCase() + ".html", "Analog Devices " + part)}
      <span>${priceBasis(item)}</span>
      <span>${t("This part is for comparison only. Its use in this product is unverified.", "試算用の比較部品です。実機への搭載は確認していません。")}</span></span>` : "";
    // Bind before grouping and sorting, including a zero-quantity driver.
    const quantities = designs.map(design => design.lines[i].qty);
    const variants = quantities.some(n => n !== qty) ? ` data-alternatives="${quantities.join(",")}"` : "";
    return `<div class="component" data-qty="${qty}"${variants} data-cents="${cents}" data-part="${part ? "reference" : ""}" data-group="${item.group}"${part ? "" : " hidden"}>
      <span>${esc(name)}<br>${price}<span class="quantity">× ${number(qty)}${item.group === "wiring" ? " cm²" : ""}</span></span>
      <strong>${part ? usd(first.costs[i]) : ""}</strong>
      ${reference}${part ? "" : `<span class="warning" id="rate-error-${i}" role="alert" hidden></span>`}</div>`;
  }

  const keys = Object.keys(groups).filter(k => d.facts[k] || lines.some(l => l.group === k) || ["conversion","wiring","enclosure","power","panel"].includes(k));
  const missing = t("Unpriced", "未算入");
  const ordered = displayRows(keys, first);
  const slices = ordered.map(({ key, pct, offset }) =>
    `<circle class="${key}" data-slice="${key}" cx="100" cy="100" r="82" pathLength="100" stroke-dasharray="${pct} 100" stroke-dashoffset="-${offset}"${!pct ? ' visibility="hidden"' : ""}/>`
  ).join("");
  const breakdown = ordered.map(({ key: k, value, tenths }) => {
    const charges = lines.map((l, i) => l.group === k ? line(l, i) : "").join("");
    const fixed = k === "enclosure" && enclosureCents != null;
    const trialOnly = charges || fixed;
    const missingSize = (k === "wiring" && face == null) || (k === "enclosure" && shell == null);
    const rateTag = lines.some(l => l.group === k && !l.part)
      ? `<span class="rate-tag scenario" hidden>${t("Editable", "入力可")}</span>`
      : fixed ? `<span class="fixed-tag scenario" hidden>${t("Fixed estimate", "固定の推定額")}</span>` : "";
    return `<details class="entry ${k}" data-key="${k}">
      <summary><span class="dot"></span><span class="function-name">${t(...groups[k])}${rateTag}</span>
        <span class="percent">${value != null ? (tenths / 10).toFixed(1) + "%" : ""}</span>
        <strong class="amount">${value != null ? usd(value) : missing}</strong></summary>
      <div class="evidence"><p>${observation(k)}</p>${k === "enclosure" ? enclosureDetails() : ""}${charges}
        <p class="unpriced"${value != null ? " hidden" : ""}>${k === "enclosure" && d.assumptions.caseBasis ? "" :
          missingSize ? excluded : trialOnly ? t("Only trial rates are available for this function.", "この項目は仮単価を使う試算でのみ金額を表示します。") :
          t("No applicable rate or assumption. Excluded from both subtotals.", "適用できる単価や仮定がないため、どちらの小計にも含めません。")}</p>
      </div></details>`;
  }).join("");
  return `<section id="hardware-cost" class="hardware-cost" aria-labelledby="cost-heading">
  <div class="bar">
    <h2 id="cost-heading">${heading}</h2>
    <fieldset id="mode" hidden><legend class="sr-only">${t("Calculation scope","集計範囲")}</legend>
      <label><input type="radio" name="mode" value="parts" checked><span>${t("Published prices only","公開単価のみ")}</span></label>
      <label><input type="radio" name="mode" id="trial" value="scenario"><span>${t("Include trial rates","仮単価を加える")}</span></label>
    </fieldset>
  </div>
  <p class="notice">${t("This estimate is not a product specification. The chart estimates the share of each function using published specifications and reference parts. Actual costs and the split of the selling price are unknown. Bundled software is excluded.",
    "この試算は製品仕様ではありません。公開仕様と比較用部品の単価から、機能ごとの費用の割合を試算しました。実際の原価や販売価格の内訳は不明です。付属ソフトは除いています。")}${excluded ? " " + excluded : ""}
    ${d.phoneComparison ? `<strong>${esc(t(...d.phoneComparison))}</strong> ${link(
      "https://source.android.com/docs/core/interaction/accessories/headset/plug-headset-spec",
      t("Phone-side headset standard (CTIA)", "スマホ側のヘッドセット規格（CTIA）"))}&ensp;` : ""}
    ${d.guideOutput ? fact([d.facts.output[0],
      "The chart follows the user guide. The product specifications also list a balanced line mode for the headphone jack. Its availability is unconfirmed.",
      "グラフは操作ガイドで確認できる構成に限っています。製品仕様にあるヘッドホン端子のバランスライン出力モードは、利用できるか未確認です。"]) + "&ensp;" : ""}
    ${d.headphoneSignals ? t("The headphone output may be mono or stereo. The difference is $0.00 in both modes.",
      "ヘッドホン出力がモノラルかステレオかは未確認です。どちらの集計でも差額は $0.00 です。") : ""}
    ${d.internalSignals ? t("The internal effect return may be mono or stereo. In every design, the difference between mono and stereo is $0.00 in both modes.",
      "内蔵エフェクトの戻りがモノラルかステレオかは未確認です。どの設計でも、戻りの本数による差額は両方の集計で $0.00 です。") : ""}
    ${d.assumptions.dspCount ? t(`Both subtotals assume a dedicated DSP count of ${d.processor.qty}. See Processing & mixing for the difference.`,
      `どちらの小計も専用 DSP を${d.processor.qty}個と仮定しています。差額は「音声処理・ミキシング」で確認できます。`) : ""}
    ${designs.length ? `<a href="#circuits-heading">${t("Both modes use assumed circuit counts. Compare designs", "どちらの集計でも回路数に仮定があります。別案との差額を見る")} ↓</a> ` : ""}<strong class="scenario" hidden>${t("We use trial rates for components with unknown prices. Open a row to see the evidence and edit any adjustable rates.",
      "金額が不明な部品には仮単価を使っています。各項目を開くと根拠を確認でき、一部の仮単価を変更できます。")}</strong></p>
  <div class="layout">
    <div class="visual">
      <div class="ring">
        <svg viewBox="0 0 200 200" aria-hidden="true"><g transform="rotate(-90 100 100)">${slices}</g></svg>
        <div role="status"><span class="base">${t("Reference parts","比較用部品の小計")}</span><span class="scenario" hidden>${t("Trial subtotal","仮単価込みの小計")}</span>
        <strong id="total">${first.rows.length ? usd(first.total) : missing}</strong><span id="count">${first.rows.length} / ${keys.length} ${t("functions","項目を算入")}</span></div>
      </div>
      <div class="controls scenario" hidden>
        <div class="split"><span>${t("Reference parts","比較用部品")}</span><b>${usd(first.total)}</b></div>
        <div class="split"><span>${t("Added estimates","仮単価で加えた分")}</span><b id="extra"></b></div>
        ${enclosureCents == null ? "" : `<div class="split fixed"><span>${t("Of which, fixed enclosure estimate", "うち外装・機構の固定額")}</span><span>${usd(enclosureCents)}</span></div>`}
        ${assumedSheet ? `<div class="case-reference">
          <div class="split"><span>${t("Assumed sheet metal case", "筐体費（板金と仮定）")}</span><b>+${usd(sheetCents)}</b></div>
          <div class="split" role="status"><span>${t("Subtotal with enclosure", "筐体費込みの参考小計")}</span><b data-assumed-case-cents="${sheetCents}"></b></div>
        </div>` : ""}
        <button type="button" id="reset">${t("Reset trial rates","仮単価を初期値に戻す")}</button>
      </div>
      <p class="note">${t("Component prices are for reference only. They vary by date and quantity. The sources below describe the product. Actual parts and quantities may differ.",
      "部品の単価は参考値です。購入時期や数量によって変わります。実機の部品や個数は試算と異なる場合があります。")}</p>
      <a href="#sources">${t("Product specification sources","製品仕様の根拠資料")} ↓</a>
    </div>
    <div class="ledger" data-enclosure-cents="${enclosureCents ?? ""}" data-reference="${first.total}" data-missing="${missing}">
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
  ${circuitDetails()}<noscript>${t("Enable JavaScript to change assumptions.","仮単価での試算には JavaScript が必要です。")}</noscript>
  <div id="sources" class="sources">
    <h3>${t("Product specification sources","製品仕様の根拠資料")}</h3>
    <span>${t("Checked on","確認日")} ${esc(d.checked)}</span>
    <ol>${d.sources.map(([label,url,reprint],i)=>`<li id="ref-${i+1}">${link(url,label)}${reprint ? t(" (reprint of an earlier manual)", "（旧版説明書の転載）") : ""}</li>`).join("")}</ol>
  </div>
</section>`;
}
