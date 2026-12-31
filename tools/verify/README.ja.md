# tools/verify — 製品スペック自動照合パイプライン

> For the English version, see [README.md](README.md).

`data/audio_interfaces.xlsx` の各機種 (Measurement Reports 列を除く全列) を Product Page URL の公式ページと照合し、相違をレポートする。2026-07 の初回実施で得た教訓 (途中中断・一時ファイル消失によるデータ汚染・ボット保護による未照合) を反映した再設計版。

## 全体フロー

3 段構成: 第 1 段 = 全項目スキャン (安価なモデルで広く)、第 2 段 = 相違のみ精査 (別モデル + マニュアル原文必須で偽陽性を排除)、第 3 段 = 自動仕分けと操作者への質問解決。

```mermaid
flowchart TD
    A[export-products.js\nxlsx → work/products/*.json] --> B[第 1 段: Workflow で workflow.js\nargs: workDir + ids\n任意: concurrency/model/effort]
    B --> C[エージェント: 1 製品 = 1 体\n公式ページ取得 → 照合\n結果を work/results/product-NNN.json に書込]
    C --> D[validate-results.js\n結果ファイルを xlsx 実値と突合]
    D -->|invalid は results-invalid/ へ退避| D
    D --> E{missingIds が空?}
    E -->|いいえ: 未完了あり| B
    E -->|はい| L[メインのセッション: サイトに拒否された failed の行を\nClaude in Chrome で操作者の Chrome に開く\n結果を work/results/product-NNN.json に書込]
    L -->|読めない行は failed のまま残す| F[export-contested.js\nmismatch を work/contested/ に抽出\n既知 hold/単位差は除外、価格は隔離]
    F --> G[第 2 段: Workflow で recheck-workflow.js\n別モデル + マニュアル/PDF 原文必須\nverdict を work/rechecks/ に書込]
    G --> M[メインのセッション: サイトに拒否された項目を\nClaude in Chrome で操作者の Chrome に開く\nverdict を work/rechecks/ で書き直す]
    M --> H[partition-rechecks.js\nxlsx_correct → 自動 hold、known-holds.json へ追記\npage_correct/要判断 → 質問候補]
    H --> I[第 3 段: AskUserQuestion で操作者に確認\n原文引用 + 修正候補を提示]
    I --> J[決定をラウンドの\ncorrections JSON に書く]
    J --> K[apply-corrections.js dry-run → 同意 → --apply\nxlsx へ反映 → export で変更行のみ再照合\nPR のマージ前に]
    K --> A
```

初回のような大規模サイクル (相違が数百件) では、第 2 段の代わりに `propose-corrections.js` + `build-report.js` の一括レビュー (相違表 = 機種/列/修正候補/変更理由/変更前、進捗は work/review-state.json) も使える。どちらの経路でも、確定した判断は corrections-gen.py に記録し apply-corrections.js で反映する点は同じ。

## 中断耐性の設計 (リソース不足・利用制限対策)

- **チェックポイント = 結果ファイル**: 各エージェントが照合完了時に `work/results/product-NNN.json` を自分で書き込む。ワークフロー本体やセッションが死んでも完了分はファイルとして残る。ワークフローの戻り値は進捗の要約のみで、データの正本はファイル側。
- **消えない作業領域**: `work/` はリポジトリ内 (git 管理外)。/tmp のセッション別 scratchpad はセッション再起動で消えるため使わない (初回実施で 273 ファイル消失 → エージェントが勝手に xlsx から行を再構成 → 1 行ズレの汚染が発生した)。
- **復旧はキャッシュ非依存**: 再開時は `validate-results.js` が結果ファイルの有無と健全性から `nextIds` を算出し、その ids だけを `workflow.js` に渡して再実行する。Workflow ツールの `resumeFromRunId` キャッシュが使えない状況 (別セッション・スクリプト変更後) でも復旧できる。
- **既定は直列実行**: 中断しても失うのは実行中の 1 件のみ。`args.concurrency` で並列化できる (ワーカープール方式。中断で失うのは実行中の最大 concurrency 件で、いずれも validate → nextIds で復旧する)。同時実行の上限は Workflow 実行環境の枠 = min(16, CPU コア − 2)。
- **サーキットブレーカー**: エージェントが完了順で連続 `maxConsecFail` 回 (既定 5) 失敗したら未着手分を打ち切る。利用制限中に残り全件を無駄に失敗させない。制限解除後に、打ち切られた段が続きから進む (第 1 段は validate → nextIds、第 2 段は contested-index.json の id から rechecks/ にあるものを除いたもの)。打ち切りのログの行は最後の失敗 (`agent()` が投げたエラーのメッセージ、null の戻り値、入力ファイルが無いこと) で終わり、戻り値の `agentErrors` は投げられたエラーのメッセージを idx とともに並べる。再起動しても繰り返す原因を、利用制限と見分けるため。
- **モデル/エフォート指定**: `args.model` / `args.effort` でエージェント単位のモデル・エフォートを指定できる (省略時はセッション継承)。照合は機械的タスクのため下位モデルでもよい。汚染は validate が検出するが、相違の見落とし (false negative) は検出できない点に留意。

## 取得ラダーと拒否の規則

エージェントは次の順で取得を試み、試行ログを結果の `attempts` に残す:

1. WebFetch
2. `curl -s --compressed` (curl 自身の User-Agent のまま。ブラウザーを装う User-Agent やヘッダーは付けない)。`-L` は付けない: curl は状態と転送先を表示し、エージェントは転送先のホストが下の一覧に無いときだけ転送先を取得する
3. headless Chrome (`--headless=new --dump-dom --virtual-time-budget=15000`、`--user-agent` なし) — 拒否も転送もされずに応答したが、仕様を JavaScript で描くページに限る (Chrome は転送を自分でたどる)
4. headless Chrome のスクリーンショット (`--headless=new --screenshot=<path> --window-size=1280,2000 --virtual-time-budget=20000`、`--user-agent` なし) — 拒否されずに取得でき、記載値が画像の中にしかないページに限る。画像は Read ツールで読み、読み取れた値は照合に使い、読めない項目は未確認 (not_stated) として記録する
5. 404/転送時は同一公式ドメインの sitemap.xml・404 ページ内リンクから正ページを探索 (`wrong_page` として正 URL を記録)
6. 同一公式サイトの Specifications ページ・データシート/マニュアル PDF (`pdftotext -layout` で解析)。拒否していないホストからに限る。対応 OS は、製品ページの仕様の多少にかかわらず、取扱説明書と、公式サイトの OS や機器を挙げる対応表・サポート記事を開き、iPhone・iPad・Android・Chromebook を探す (製品ページはコンピューターしか挙げず、こちらにだけスマートフォンやタブレットが載っていることが多い)。操作用のアプリ (遠隔操作・編集) だけが対応する OS は数えない。ただし、アプリと USB オーディオを同じ USB 接続で同時に使えるとメーカーが書いているときは数える。この段の取得は、対応 OS の分も含めて、合わせて 4 回まで
7. 記載 URL のドメイン廃止時に限り、同一ブランド所有の公式ドメイン (例: focusritepro.com → focusrite.com)。小売・レビューサイトは禁止

第 2 段 (`recheck-workflow.js`) は 1 から 3 と、どの公式サイトも取れないときに限り同じ公式 URL の Wayback Machine の写しを使う。ホストに拒否された URL の写しは使わない。

どちらの段階でも、担当エージェントは許可を得て取得したPDFの原本と取得記録を `work/pdf-inbox/` に保存してから本文を抽出します。メインのセッションは[PDFの保存手順](../../.claude/skills/verify-products/pdf-archive.md)に従い、作業ツリーを削除する前に原本を保管し、索引を更新してリンクを確認します。PDFを保存しなかった回も、作業ツリーを削除する前に[調査記録を保存](../../.claude/skills/verify-products/research-records.md)します。ダウンロードフォルダーから削除できるのは、操作者が削除を指示した範囲で、保存したPDFと内容が一致したファイルだけです。

**拒否の規則**: どの段もサイトの拒否を回り込まない。拒否とは、自動の取得を締め出す応答のこと: HTTP 403 や 429、Cloudflare の「Just a moment」などの確認画面や中間ページ、CAPTCHA、「security verification」「access denied」やボットの確認のページ。あるホストに拒否されたら、エージェントはその行ではそのホストから何も取らない (別の手段、ブラウザーを装う User-Agent、headless Chrome、リーダーやキャッシュのプロキシ (r.jina.ai など)、ページの保存された写し (Wayback Machine など)、スクリーンショット、確認画面が通るまで待つこと、のどれも使わない)。その行は `failed` として記録する (第 2 段では、その項目を `judgement_required` にし、note に「refused by the site」と書く)。

**以前に拒否したホスト**: `workflow.js` と `recheck-workflow.js` の先頭の `REFUSED_DOMAINS` (サブドメインを含む) と `REFUSED_HOSTS` に、以前の照合で自動の取得を拒否したホストを並べる。どちらの段のプロンプトも、エージェントにそのホストへリクエストを送らせず (転送先としても送らない。curl は `-L` なしで走らせ、転送先は取得の前に確かめる)、そこにあるページを `not fetched (refused in an earlier run): <URL>` と記録させる。こうして、照合のたびに行ごとに同じホストへ問い合わせ直すことを防ぐ。照合の後、その照合で拒否したホストを、同じ変更で両方のスクリプトに足す (`tests/verify-known-refusals.test.js` は、2 本のスクリプトが同じホストを並べ替えて挙げることを確かめる)。エージェントが推測した URL への 403 は拒否に数えない (cdn-data.motu.com は存在しないファイル名に S3 の `AccessDenied` を返し、static.roland.com は推測した説明書のパスに 403 を返した)。転送の先で拒否されたときは、拒否したホストの分に数える (www.prismsound.com は prismsound.io へ転送する)。一覧は最初に 2026-12-19 までの記録から作った。その記録で 1 回の照合でだけ拒否し、その後の照合の自動のリクエストには全て応えた 2 つのホスト (rode.com・mackie.com) は載せていない。

その行は、エージェントではなくメインのセッションが、Claude in Chrome 拡張を通して操作者自身の Chrome で、1 つのタブで 1 行ずつ確かめる。結果のファイルはいつもの形で書き、`attempts` に `Chrome (operator's browser, Claude in Chrome): <URL> → <result>` の行を足す。そこでも Claude は確認画面や CAPTCHA を通さない: 操作者が通すか、その行は `failed` のまま残る。手順は verify-products スキルの「Pages a site refuses」にある。そこでも読めない行は `failed` のまま残り、レポートの「Could not be fetched / unverified」セクションに、データの誤りではないことを明示して挙げる。

## 汚染防止と健全性検証

- エージェント規則: **入力ファイルが読めない場合は照合せず `failed` で終了** (xlsx や他ソースからの行の再構成を禁止)。`brand` / `model` に入力ファイルの値を写す (由来の証明)。
- `validate-results.js` が全結果ファイルを xlsx 実値と突合:
  - brand/model の写しが該当行と一致するか (別行照合＝汚染の検出)
  - mismatch の `xlsx_value` 引用が該当行の実値と矛盾しないか
  - 入力欠損・再構成をうかがわせる文言 (警告)
- 不正ファイルは `work/results-invalid/` へ退避され自動的に未完了扱いとなり、次回実行で再照合される。

## 運用手順

```bash
# 1. xlsx から入力を生成 (再実行しても安全。xlsx 更新時は必ず再実行。
#    前回 export から照合対象の列 (Measurement Reports 以外の全列) が変わった行の旧結果は自動で results-retired/ へ退避され再照合対象になる。
#    行の追加・削除・並び替えがあったときは、結果と精査結果のファイルが先に Brand + Model で新しい idx へ移り、
#    削除された行の分は results-retired/ と rechecks-retired/ へ退避される)
node tools/verify/export-products.js

# 2. Claude Code で Workflow を起動 (ids は初回は全件、再開時は state.json の nextIds)
#    Workflow({ scriptPath: "<repo>/tools/verify/workflow.js",
#               args: { workDir: "<repo>/tools/verify/work", ids: [...],
#                       concurrency: 8, model: "sonnet", effort: "high" } })
#    concurrency / model / effort は任意 (省略時: 直列 / セッション継承 / セッション継承)

# 3. 健全性検証と未完了 ids の算出
node tools/verify/validate-results.js

# 4. nextIds (= missingIds) が空になるまで 2-3 を繰り返す。
#    failed (サイトの拒否等) は残ってよい: nextIds には入らない。操作者の Chrome で確かめ
#    (「取得ラダーと拒否の規則」)、その後も failed の行はレポートに未照合として挙げられる。
#    拒否でない failed / partial に再挑戦したいときだけ --retry-failed / --include-partial を付ける
#    (対象の旧結果は results-retired/ へ退避され nextIds に載る)。どちらも、サイトに拒否された結果 (notes に
#    「refused by the site」がある、または取得が HTTP 403 / 429・確認画面・CAPTCHA で終わった) と、操作者の Chrome での
#    確認が読んだ結果は、エージェントへ戻さない: その結果は今の結果のまま残り、validate が残したものとして挙げる

# 5. 第 2 段: 相違のみ精査して偽陽性を排除する (標準経路)。第 1 段がサイトの拒否で failed にした行を、先に操作者の
#    Chrome で確かめておく (上の 4)
node tools/verify/export-contested.js             # mismatch を work/contested/ に抽出。
#    既知 hold (work/known-holds.json) と単位差のみの相違は自動除外、
#    Reference Price の相違は work/price-diffs.json に隔離 (レポートの一括判断セクションへ)
#    → Workflow({ scriptPath: "<repo>/tools/verify/recheck-workflow.js",
#                 args: { workDir: "<repo>/tools/verify/work",
#                         ids: <work/contested-index.json の配列>,
#                         concurrency: 2, model: "<第 1 段と別モデル>", effort: "high" } })
#    第 2 段の並列度は 2 が上限 (スクリプト側で固定)。マニュアル PDF 解析 + headless Chrome の
#    メモリー負荷が高く、並列度を上げると Claude Code のプロセスごと落ちることがある
#    エージェントはマニュアル/データシート PDF の参照が必須で、争点列ごとに
#    verdict (xlsx_correct / page_correct / judgement_required) + 原文引用 + 修正候補を返す

# 6. 第 3 段: 仕分けと質問解決。先に、note に「refused by the site」とある judgement_required の項目を操作者の Chrome で
#    確かめ、verdict を work/rechecks/product-NNN.json で書き直す (「取得ラダーと拒否の規則」)
node tools/verify/partition-rechecks.js           # → work/corrections-recheck.json + 質問下書き
#    読むのは今回の精査だけ (contested-index.json にある ids で、それより後に書かれたファイル。前サイクルの残りは読み飛ばす)。
#    xlsx_correct は自動 hold (質問不要) で、セル値と一緒に work/known-holds.json へ追記される (次サイクルから、セルがその値のあいだ自動除外される。同じ機種・列の既存の自動 hold は新しい値に書き換わる)。
#    page_correct / judgement_required だけを機種単位で AskUserQuestion (原文引用 + 修正候補 + 修正適用/変更なし) にかけ、
#    操作者決定はそのラウンドの corrections JSON ([{ idx, column, current, proposed }]) に書く。操作者が決めた恒久的な
#    「変更不要」は known-holds.json へ { brand, model, column, note } で追記する。
#    corrections-gen.py を丸ごと再実行しない: known-holds.json を gen の KNOWN_HOLDS と今の corrections-recheck.json の
#    hold だけから書き直すため、それ以外の登録が消える (2026-10-10 の再実行で known-holds.json が 99 件から 44 件に減った)。
#    書き出す登録は value を持たないので、セルの値にかかわらずその列を除外する

# 7. xlsx への反映 (要・操作者の同意) と整合確認
node tools/verify/apply-corrections.js tools/verify/work/corrections-round<N>.json          # dry-run
node tools/verify/apply-corrections.js tools/verify/work/corrections-round<N>.json --apply  # 同意後
node tools/verify/export-products.js              # 変更行の旧照合結果が自動退避 → 該当行だけ再照合して整合を確認。
#    再照合は、変更の worktree で、その PR をマージする前に行う (verify-products「Creating proposed corrections and applying them to the xlsx」)
```

事前 lint (任意): `node tools/verify/lint-columns.js` で xlsx 列間の矛盾 (S/PDIF 光 > 光ポート数、ADAT ch が 8 の倍数でない等) をエージェントなしで検出できる。

### 大規模サイクル向けの一括レビュー経路 (初回など相違が数百件のとき)

```bash
# 5'. 修正候補の作成 (高確度の相違がある場合はレポート生成より先に行う)
node tools/verify/propose-corrections.js          # --all で low も含める
#    → work/corrections-proposal.json の proposed (ページ記載の生テキスト) を xlsx セル書式の
#      「修正後セル値」に編集し、work/corrections-edited.json として保存する:
#      [{ idx, brand, model, column, confidence?, current, proposed, note?, hold?, unreviewed?, missing? }]
#      - brand / model: idx の行と一致しないエントリーは apply-corrections.js が拒否する
#      - proposed: 修正後セル値。"" は空欄化 (非搭載・該当なし・未公表は 0 や No ではなく空欄の慣行)
#      - note: レポート表示用の補足 / hold: 反映を保留する理由 (apply でスキップされる)
#      - unreviewed: 操作者の確認待ち (apply でスキップ。review-state の境界更新で外れる)
#      - missing: 空欄追記由来の印 (レポートの「Candidates for filling blanks — unconfirmed」セクションに描画される)
#      - 相違由来でない一括修正 (書式統一・行統合の反映・空欄追記など) も同スキーマで追加できる
#        (confidence キーが一致しないためレポートの相違表には出ず、apply にのみ効く)
#    操作者レビューの進捗は work/review-state.json
#    ({ highReviewedUntilIdx, lowReviewedUntilIdx, missingReviewedUntilIdx })。
#    build-report.js は到達済み範囲の相違行を非表示にし、未確認分だけを表示する。
#    missing_in_xlsx (空欄追記) のうち機械変換できない項目は work/missing-pending.json に保留として
#    出力し、build-report.js は保留分のみを「Stated on the official page but blank in the xlsx — held」セクションに描画する

# 6'. レポート生成 (リポジトリ直下 product-page-verification-report.md。git 管理外で、
#    更新のたびに再生成・上書きし、照合サイクル完了後に削除する)
#    相違表の列構成 (変更後の値を左に置く) と表示規則は build-report.js の生成に従う
#    (運用の詳細は .claude/skills/verify-products/SKILL.md の「Report」節)。
#    既知 hold (known-holds.json) 一致分は自動で除外され、価格の相違は独立セクションに分離される
node tools/verify/build-report.js

# 7'. xlsx への反映は標準経路の手順 7 と同じ (corrections-edited.json を渡す)
```

利用制限で打ち切られた場合も手順は同じ: 制限解除後に、第 1 段は validate → nextIds で、第 2 段は contested-index.json の id から rechecks/ にあるものを除いて再起動する。

0 から (結果なしの状態から) 完全実行する場合は、既存の `work/results/` を `work/results-archive-<日付>/` に退避してから手順 1 に入る (validate が全件を missingIds として算出する)。

## 結果ファイルのスキーマ (work/results/product-NNN.json)

| キー | 内容 |
|---|---|
| brand / model | 入力ファイルの Brand / Model の写し (由来検証用) |
| fetch_status | ok / partial / wrong_page / failed |
| attempts | 取得試行ログ ("方法: URL → 結果" の配列) |
| sources | 実際に照合へ使ったページ URL |
| mismatches | { column, xlsx_value, page_value, confidence: high/low, evidence } |
| not_stated | ページから確認できなかった列名 |
| missing_in_xlsx | ページに公称値があるが xlsx が空欄の項目 (最大 6 件) |
| notes | 照合ソースと留意点 (3 文以内) |

## 精査結果のスキーマ (work/rechecks/product-NNN.json)

| キー | 内容 |
|---|---|
| brand / model | contested 入力の写し (由来検証用) |
| fetch_status | ok / partial / failed |
| attempts / sources / notes | 結果ファイルと同じ |
| verdicts | { column, verdict: xlsx_correct/page_correct/judgement_required, reason: page_omission/marketing_simplification/unit_difference/counting_convention/page_error/xlsx_error/ambiguous, quote (原文引用 + URL), proposed?, note? } |

## ディレクトリ構成

```
tools/verify/
├── README.md              ← 本書の英語版
├── README.ja.md           ← 本書
├── lib.js                 ← node スクリプト共通ヘルパー (STATUSES/plain/readHeaders/scanResults 等。Workflow スクリプト 2 本は import 不可のため対象外)
├── export-products.js     ← xlsx → work/products/*.json
├── workflow.js            ← 第 1 段: 全項目スキャン (Workflow ツール用。node では実行しない)
├── validate-results.js    ← 健全性検証・nextIds 算出 (work/state.json)
├── export-contested.js    ← 第 2 段入力: mismatch を work/contested/ に抽出 (既知 hold/単位差除外、価格隔離)
├── recheck-workflow.js    ← 第 2 段: 争点の精査 (Workflow ツール用。node では実行しない)
├── partition-rechecks.js  ← 第 3 段入力: verdict 仕分け → work/corrections-recheck.json + 質問下書き
├── lint-columns.js        ← 列間整合の事前 lint (エージェント不要)
├── build-report.js        ← レポート生成 (既知 hold を自動除外、価格は独立セクション、削除予定/削除済みは removals.json の保存名で照合し idx ずれの影響を受けない)
├── propose-corrections.js ← mismatch から xlsx 修正案を生成 (大規模サイクルの一括レビュー用)
├── apply-corrections.js   ← 同意済み修正リストを xlsx へ反映 (既定 dry-run)
└── work/                  ← git 管理外の作業領域
    ├── pdf-inbox/         ← 段階・機種ごとのPDF原本と取得記録
    ├── products/          ← 照合入力 (製品別 JSON)
    ├── results/           ← 照合結果 (チェックポイント正本)
    ├── results-invalid/   ← 検証で弾かれた結果の退避先
    ├── results-retired/   ← 再試行・xlsx 更新で置き換え対象になった旧結果の退避先
    ├── contested/         ← 第 2 段入力 (争点のある機種のみ。export-contested が毎回作り直す)
    ├── rechecks/          ← 第 2 段結果 (チェックポイント)
    ├── rechecks-retired/  ← xlsx から削除された行の第 2 段結果の退避先
    ├── contested-index.json      ← 第 2 段の対象 ids
    ├── price-diffs.json          ← 隔離された参考価格の相違 (レポートの一括判断セクション)
    ├── known-holds.json          ← 既知 hold の恒久 suppression (正本。自動 hold は partition-rechecks.js が対象のセル値と一緒に追記する)
    ├── corrections-recheck.json  ← 第 3 段の仕分け結果 (自動 hold + unreviewed 修正候補。中間生成物)
    ├── rows-full.json     ← xlsx 全行 (idx 0 = シート 2 行目)
    ├── state.json         ← validate の集計・nextIds
    ├── corrections-proposal.json ← propose-corrections.js の修正案 (ページ記載の生テキスト)
    ├── corrections-gen.py        ← 一括レビュー経路の修正候補と操作者判断 (FIX/HOLD/KNOWN_HOLDS/ラウンド等) の蓄積スクリプト。再実行すると known-holds.json を自身の KNOWN_HOLDS と今の corrections-recheck.json の hold から書き直す
    ├── corrections-edited.json   ← corrections-gen.py の生成物 (レポート差込 + apply 入力。直接編集しない)
    ├── corrections-round*.json   ← 各ラウンドの操作者決定 (gen の生成物。apply 入力)
    ├── review-state.json         ← 操作者レビューの到達 idx (到達済み範囲はレポートから省く)
    └── missing-pending.json      ← 空欄追記のうち機械変換できず操作者判断待ちの項目
```
