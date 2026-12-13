# カタログと照合の決定

> For the English version, see [catalog.md](catalog.md).

カタログに何を載せるか、その行をどう照合するかについて閉じた判断を持つ。今の規則は [AGENTS.md](../../AGENTS.md) の「Product catalog / data updates」、`.claude/skills/` のスキル、[tools/verify/README.ja.md](../../tools/verify/README.ja.md) にある。この文書は、その裏にある決定を持ち、決定を記録した pull request を指す。

## カタログに載せるもの

範囲は、AGENTS.md の「Product catalog / data updates」と、discover-products スキルの「Scope」にある。個々の製品の種類・ブランド・機種についての決定は、カタログ監査の pull request に記録してある。

- [#7](https://github.com/semnil/audio-interface-compare-site/pull/7) (2026-07) — 「Catalog policy decisions」
- [#56](https://github.com/semnil/audio-interface-compare-site/pull/56) (2026-10) — 見送った製品と、載せなかった製品
- [#84](https://github.com/semnil/audio-interface-compare-site/pull/84) (2026-11) — 載せなかった製品
- [#107](https://github.com/semnil/audio-interface-compare-site/pull/107) (2026-12) — 見送った製品と、載せなかった製品

上の pull request の外で決めたもの: Radial SW8-USB と USB-Pro は、USB の音声を再生にだけ使うので載せない (2026-11-05)。

## 照合のどの段もサイトの拒否を回り込まない

- **決定** (2026-12-12、2026-12-13 に改定、[#116](https://github.com/semnil/audio-interface-compare-site/pull/116)): 公式のページが自動の取得を拒否したとき (HTTP 403 や 429、Cloudflare などの確認画面、CAPTCHA、security verification のページ)、両方の段のエージェントは、その行ではそのホストから何も取らず、拒否されたページの保存された写し (Wayback Machine など) も読まず、取得できなかったと記録する。拒否を回り込むためだけにあった段を、`tools/verify/workflow.js` と `tools/verify/recheck-workflow.js` から外した: ブラウザを装う User-Agent、JS の確認画面への対策としての headless Chrome、r.jina.ai のリーダープロキシ、`--dump-dom` が 403 になったときのスクリーンショット。通常の照合では、メインのセッションだけが Claude in Chrome 拡張を使い、操作者自身の Chrome で残った行を確かめる。ハードウェアだけを調べる場合は、調査のたびに操作者の許可を得たうえで、Codex のメインのセッションが Codex Chrome 拡張を使い、操作者がすでに開いている Chrome の 1 つのタブで確かめてもよい。Claude も Codex も、確認画面や CAPTCHA、サインイン画面で入力やクリックをしたり、通過を待ったりしない。Chrome でも表示できない行は未照合のまま残す。手順は verify-products スキルの「Pages a site refuses」にある。
- **経緯**: 2026-12-12 の全件の照合し直しで、第 1 段のエージェントが、当時のプロンプトの指示どおりに headless Chrome で Cloudflare の確認画面が通るのを待ち、r.jina.ai を通してページを読んだ。安全チェックがその作業に警告を出し、自動モードの判定がリーダープロキシを Unauthorized Access として止めた。操作者は、取得できなかったものは Chrome の拡張で操作者の環境から表示を試みて対応すると決めた。2026-12-13 に操作者は、ハードウェアの調査で自動取得を拒否されたページの確認に Codex Chrome 拡張を使うことを許可し、手順をスキルに記すよう求めた。

## 照合の第 2 段は自分の取得ラダーを保つ

- **決定** (2026-09-30、段は 2026-12-12 に改めた): 第 2 段のプロンプト (`tools/verify/recheck-workflow.js`) は、自分のラダーを保つ。WebFetch、curl、仕様を JavaScript で描くページへの headless Chrome の `--dump-dom`、どの公式サイトも取れないときの同じ公式 URL の Wayback Machine の写し (ホストに拒否された URL の写しは使わない)、の順。第 1 段のスクリーンショットの段は入れない。両方の段が上の拒否の規則に従う。2 つの段の違いは、埋めるべき差として扱わない。
- **経緯**: [#55](https://github.com/semnil/audio-interface-compare-site/pull/55) が第 1 段でのリーダープロキシの出力の扱いを決めたときに、あわせて決めた。リーダープロキシそのものは、2026-12-12 に第 1 段から外した (上の決定)。

## 照合のプロンプトは Chrome を直接起動する

- **決定** (2026-12-12): `tools/verify/workflow.js` と `tools/verify/recheck-workflow.js` の headless Chrome の段は、`/Applications/Google Chrome.app/…` を直接起動する書き方のまま保つ。操作者のマシンにあるブラウザの helper は書かない。
- **背景**: 操作者の Mac では、シェルからブラウザを直接起動するとフックが止める。2026-12-12 の走行では、エージェントが自分でローカルの helper (`~/.claude/scripts/browser-process.mjs`) に切り替えた (Lyra 1 と Titan の attempts)。操作者は、プロンプトを今のまま保つと決めた。

## データの更新は 1 回の問いで 1 サイクルを回す

- **決定** (2026-12-09): データ全体の更新の依頼では update-data スキルを回す。新製品と販売終了の製品を見つけ、足した機種だけを照合し、全機種の Measurement Reports のリンクを集め、そのサイクルで載せる・消す・直す・書き込むものを操作者に 1 回だけ聞く。答えの後に反映して pull request を作り、Codex のレビューが閉じたらマージする。操作者の依頼が、そのサイクルの pull request をマージする指示になる ([#106](https://github.com/semnil/audio-interface-compare-site/pull/106))。
- **退けた案**: 載せる・消す・直すをスキルに書いた基準で決めて何も聞かない案 (誰も見ていない行がマージされて公開される)。根拠の強い物は聞かずに反映し、迷う物だけを聞く案。

## 道具はブックの第 1 シートだけを書く

- **決定** (2026-12-13、[#118](https://github.com/semnil/audio-interface-compare-site/pull/118)): `data/audio_interfaces.xlsx` を書く 4 つの道具 (`tools/verify/apply-corrections.js`・`tools/update-xlsx.js`・`tools/apply-product-changes.js`・`tools/add-rca-columns.js`) は、`tools/write-first-sheet.js` を通して書く。変わるのは第 1 シートの部品と、新しい文字列を書いたときや共有文字列表を使うセルの数が変わったときの共有文字列表だけで、ほかの部品はバイトを保つ。どのセルも使わなくなった文字列は、共有文字列表に残す。ファイル自身の表で表せない書き込みは、書かずに止まる。
- **背景**: exceljs の `writeFile` は、ブックのすべての部品を書き直していた。[#117](https://github.com/semnil/audio-interface-compare-site/pull/117) のファイルでは、17 の部品のうち 12 を変え、5 つのハードウェアのシートの文字列を共有文字列表へ移す (2,060 → 4,355 項目)。#117 は、`--apply` で書いた第 1 シートを別のスクリプトで main のファイルへ入れて、差分を第 1 シートに留めた。そのあと操作者が 4 つの道具を直すと決めた。
- **退けた案**: exceljs にブック全体を書かせる案 (データを変えるたびに、ハードウェアのシート・書式の表・共有文字列表が書き直される)。exceljs が使う `jszip` をこのプロジェクトの依存に足す案 (AGENTS.md は依存を exceljs と @napi-rs/canvas に限っている)。どのセルも使わない文字列を共有文字列表から消す案 (後ろの文字列の番号が詰まり、第 2 シートまで書き直すことになる)。

## カタログ監査での行ごとの決定

数え方の規則は、verify-products スキルの「Cell format conventions」にある。個々の行についての決定と、その根拠の公式の資料は、行を変えた pull request にある。

- [#56](https://github.com/semnil/audio-interface-compare-site/pull/56)・[#57](https://github.com/semnil/audio-interface-compare-site/pull/57)・[#58](https://github.com/semnil/audio-interface-compare-site/pull/58) (2026-10)
- [#84](https://github.com/semnil/audio-interface-compare-site/pull/84)・[#85](https://github.com/semnil/audio-interface-compare-site/pull/85)・[#86](https://github.com/semnil/audio-interface-compare-site/pull/86)・[#87](https://github.com/semnil/audio-interface-compare-site/pull/87)・[#88](https://github.com/semnil/audio-interface-compare-site/pull/88) (2026-11)
- [#107](https://github.com/semnil/audio-interface-compare-site/pull/107), [#112](https://github.com/semnil/audio-interface-compare-site/pull/112), [#117](https://github.com/semnil/audio-interface-compare-site/pull/117) (2026-12)
