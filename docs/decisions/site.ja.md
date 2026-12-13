# サイトの決定

> For the English version, see [site.md](site.md).

サイトとその文書について閉じた判断と、却下した案を持つ。サイトの今の動きは [AGENTS.md](../../AGENTS.md) にある。この文書は、その形にした理由を持つ。比較をブラウザで描き、比較クエリの検索流入を捨てる決定は、AGENTS.md の「SEO policy (making the comparison pages dynamic, 2026-07)」にある。

## og の共有カードは JPEG で書く

- **決定** (2026-11-04): 共有カードは背景のグラデーションを保ち、品質 90 の JPEG で書く ([#82](https://github.com/semnil/audio-interface-compare-site/pull/82))。
- **理由**: @napi-rs/canvas の更新の後、グラデーションにディザが掛かる。PNG はディザを縮められず、このライブラリの PNG のエンコーダーには圧縮の設定が無い。前後のカードの大きさは #82 にある。
- **却下した案**: 背景を単色にして PNG のままにする。WebP にする (カードを表示する各サービスの公式の文書で、対応を確かめられなかった)。@napi-rs/canvas を古い版に固定する。

## /ja/ のページは案内を出し、転送しない

- **決定** (2026-11-06): 言語の選択が保存されておらず、ブラウザの言語が日本語でないときに開いた `/ja/` のページは、英語のページへのリンクを持つ案内を出し、`/ja/` にとどまる ([#94](https://github.com/semnil/audio-interface-compare-site/pull/94))。CLAUDE.md にはこの動きをそのまま書き、規約の上書きの宣言は置かない。
- **理由**: Googlebot は `/ja/` を英語のブラウザ言語で描く。そこで転送すると、インデックスさせたいページから Googlebot を離してしまう (CLAUDE.md の「Multilingual (/ja/ + hreflang)」)。
- **却下した案**: `/ja/` のページに何も足さない。`/ja/` から英語のページへ自動で転送する。
- **経緯**: `/ja/` の側の英語へのフォールバックは、2026-10-17 に実装すると決めた項目の 1 つだった (下の節「CLAUDE.md はグローバルの規約に従う」)。これが「`/ja/` は転送しない」という規則と矛盾した。上の 3 つの形は、その矛盾を解くための選択肢だった。
- **受け入れた代償**: Safari・Firefox・実機のスマートフォンでは試していない。2026-11-06 の決定で、そのままにする。Chrome で試した内容は #94 にある。

## ダークモードはシステムの設定に従う

決定と記録は [#91](https://github.com/semnil/audio-interface-compare-site/pull/91) にある。意図して WCAG AA 未満のまま残した 1 種類の要素 (測定リンクのあいだの `/`。飾りの区切りとして残した) も、そこにある。

## CLAUDE.md はグローバルの規約に従う

- **決定** (2026-10-17): CLAUDE.md が操作者のグローバルの規約と矛盾する所は、規約を正とする。CLAUDE.md が上書きを宣言するのは、このリポジトリが意図して違える所だけにする ([#59](https://github.com/semnil/audio-interface-compare-site/pull/59))。
- **宣言した上書き**: 依存の exceljs と @napi-rs/canvas、Measurement Reports 列でレビューサイト内の測定データを出典にすること、公式単価を読めずその回の承認があるときに限り、ハードウェア費の比較単価に [Findchips のメーカー直販欄](../../AGENTS.md#hardware-reference-price-override)を使うこと。
- **却下した案**: 測定の出典について、collect-measurements スキルからその出典を外す (列に既にあるリンクの多くが当たる)。
- **決定** (2026-10-17): その時点で開いていた項目 (xlsx の見出し行の照合、THD+N と EIN の強調、ダークモード、`/ja/` の英語へのフォールバック、テストが使うヘルパーの export) は、コードを規約に合わせる形で実装する。2026-11-06 に終えた ([#89](https://github.com/semnil/audio-interface-compare-site/pull/89)・[#90](https://github.com/semnil/audio-interface-compare-site/pull/90)・[#91](https://github.com/semnil/audio-interface-compare-site/pull/91)・[#94](https://github.com/semnil/audio-interface-compare-site/pull/94))。
- **却下した案**: 項目ごとに上書きを宣言する。項目ごとに「サイトは提供しない」と CLAUDE.md に書く。

## 文書の基本の言語は英語

- **決定** (2026-10-20): 文書は英語で書き、日本語版を隣に置く。CLAUDE.md とスキルは英語だけにする ([#63](https://github.com/semnil/audio-interface-compare-site/pull/63)。規則そのものは、CLAUDE.md の「Project overview」の上書きの行)。その日より前にマージした pull request のタイトルと本文も英語に訳した。
- **決定** (2026-10-20): issue [#8](https://github.com/semnil/audio-interface-compare-site/issues/8) (GitHub アカウントの要らない窓口) は、1 つの issue に両方の言語で書いたままにする。
- **意図して残した日本語**: 一覧は [#65](https://github.com/semnil/audio-interface-compare-site/pull/65) (`/ja/` の製品の文字列と、テストが `/ja/` の出力と比べる・入力として渡す日本語) と [#66](https://github.com/semnil/audio-interface-compare-site/pull/66) (`validate-results.js` が既存の結果の notes から探す語と、引用した生産完了の表示) にある。

## ハードウェア費の試算を仕様から切り離す

- **決定** (2026-12-13、[#114](https://github.com/semnil/audio-interface-compare-site/pull/114)): 推測で情報を埋めない原則の例外は、製品詳細の独立した試算欄に限る。価格欄や仕様表、比較データは変えない。比較部品の価格の出典と仮定を開示する。機種名で処理を変えず、単価を置けない機能は未算入にする。根拠の収集は明示的な依頼があったときに行う。
- **理由**: 実際の原価は公表仕様から特定できない。計算に使った条件を読者が確かめられ、仕様と混同しない形で、費用の比率を比べられるようにする。
- **却下した案**: 試算を載せずに PR を閉じる案と、価格の出典を隠し仕様表を書き換える実装のまま例外を AGENTS.md にだけ記す案。
- **受け入れた代償**: 2026-12-13 に読んだ5部品の単価は検索ツールが保存した写しに基づき、当日の公式価格かどうかは未確認。追加5シートは見出しだけで、製品ページには試算が表示されない。マージ前に別のネットワークから5ページを開く案は採用せず、初回の記入前とその後の記入のたびに手順4cで analog.com の単価を直接確認し、読んだ日を確認日とする。

## ハードウェア費の比較単価を公式ページで確認できない場合

- **決定** (2026-12-13、[#115](https://github.com/semnil/audio-interface-compare-site/pull/115)): [手順4c](../../.claude/skills/discover-products/SKILL.md#4c-hardware-evidence-on-explicit-request)では、analog.com を読めず、操作者がその回の使用を承認した場合に限り、Findchips の「Analog Devices Inc Direct Manufacturer」欄にある数量1,000の米ドル単価を出典付きで使える。[小売・レビューサイトを出典にしない規約の例外](../../AGENTS.md#hardware-reference-price-override)は試算の比較単価だけに適用する。製品の仕様や搭載部品の根拠には使わない。
- **理由**: 2026-12-13 に curl と操作者の Chrome の両方で analog.com が「Access Denied」を返した。
- **却下した案**: 別のネットワークから analog.com で5部品の価格を確認し、それまで20機種の登録を見送る案。#114 のマージ時点では手順4cで公式ページの確認を求めていた。操作者は 2026-12-13 にこの案を退けた。
- **受け入れた代償**: Findchips の数量別単価は公式の公表価格とは異なる場合がある。掲載される型番が公式ページより少ない場合があり、ADAU1452 の最安の単価は確定できなかった。計算例では $9.08 を未確認の値として残し、製品ページの試算には使わない。
