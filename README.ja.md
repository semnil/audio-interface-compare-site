# Audio Interface Compare Site

> For the English version, see [README.md](README.md).

**Audio Interface Comparator** (<https://ai-compare.semnil.com/>、日本語版は <https://ai-compare.semnil.com/ja/>) のソース。オーディオインターフェース・USB/配信ミキサー・配信機のスペック (マイクプリアンプ、入出力、オーディオ性能 (DR / THD+N / EIN)、接続、価格) を横に並べて比べるサイト。

ビルド時に 1 つのスプレッドシートから製品ページと、ブランド別・カテゴリー別の一覧ページを生成する。ブラウザーは URL の `#` 以降 (`/#a={slug}&b={slug}`) から 2 製品の識別子を読み取り、比較表を作る。GitHub Pages から静的ファイルを配信するだけで、比較用のサーバーは必要ない。

## 仕組み

- **ハードウェア費の推定内訳**は試算用の記録がある機種だけ、仕様表の下に独立して表示する。比較用部品の型番・単価・出典・確認日と、このサイトの仮定を各項目で確認できる。回路数を仮定した機種では、どちらの集計でも基準案と別案の小計、差額を同じ単価で示す。価格欄と仕様表は変わらない。[試算方法](docs/hardware-cost.ja.md)と[列設計](docs/hardware-columns.ja.md)を参照。
- **データ**: `data/audio_interfaces.xlsx` (「Audio Interfaces」シート、1 行 = 1 製品)。最終列の Measurement Reports には、各製品の客観測定を公開するページへのリンクが入る
- **ビルド**: `src/build.js` がスプレッドシートを読み、サイト全体を `dist/` に書き出す — 製品ページ、ハブページ、`products.json`、`compare.js` (ブラウザー側の比較レンダラー)、`sitemap.xml`、og:image 共有カード、`/ja/` 配下の日本語版ミラー
- **依存**: exceljs (スプレッドシートの読み込み) と @napi-rs/canvas (共有カードの描画) のみ。フレームワークは使わない

## ファイルの配置

```mermaid
flowchart LR
  root["audio-interface-compare-site/"]
  root --> wfBuild[".github/workflows/build-deploy.yml<br>GitHub Actions (push と手動実行でビルドとテストを走らせ、GitHub Pages へデプロイする)"]
  root --> wfMain[".github/workflows/workflow-checks-main.yml<br>全ての PR の必須チェック workflow-tests-main (action の固定の検査。pull_request_target でデフォルトブランチの定義を使う)"]
  root --> wfTest[".github/workflows/workflow-checks-test.yml<br>検査の取得ステップのフィクスチャテストと、自動マージのワークフローのテストを走らせる"]
  root --> wfCi[".github/workflows/ci.yml<br>全ての PR で npm ci・npm run build・npm test (デプロイはしない)。main の必須チェック test"]
  root --> wfIssue[".github/workflows/issue-auto-assign.yml<br>新しい issue に semnil を割り当てる。PR では割り当てのテストを走らせる"]
  root --> testIssue[".github/tests/issue-auto-assign.test.cjs<br>割り当てのシェルを偽の gh で動かす (除外と API のエラーを含む)"]
  root --> wfAuto[".github/workflows/dependabot-auto-merge.yml<br>semver の patch か minor の更新で、head にある検証済みの Dependabot のコミット 1 つだけの PR に自動マージを予約する。main の必須チェック auto-merge"]
  root --> testSh[".github/tests/workflow-checks-test.sh<br>フィクスチャテスト本体 (bash + yq)"]
  root --> testAm[".github/tests/dependabot-auto-merge-test.sh<br>偽の gh に対する自動マージの判定のテスト (bash + yq + jq)"]
  root --> readme["README.md / README.ja.md<br>サイトの概要、ビルド、テスト、データの保守 (英語 / 日本語)"]
  root --> decisions["docs/decisions/<br>今の仕様 (site.md: サイトと文書、catalog.md: カタログと照合。英語 / 日本語)"]
  root --> internals["docs/site-internals.md / docs/ci.md<br>日本語のページとアクセシビリティ / PR の検査 (英語 / 日本語)"]
  root --> gitignore[".gitignore<br>node_modules/, dist/, .claude/* (skills/ は追跡し、skills/*-workspace/ は除く), tools/{verify,discover,measurements}/work/, work/, product-page-verification-report.md"]
  root --> pkg["package.json<br>Node 20 || >=22, 依存: exceljs、@napi-rs/canvas (og:image の生成)"]
  root --> xlsx["data/audio_interfaces.xlsx<br>カタログ (最終列は Measurement Reports) と、別に 6 つのハードウェアのシート"]
  root --> buildJs["src/build.js<br>ビルドスクリプト (xlsx から JSON・静的な HTML・compare.js・og 画像を作る)"]
  buildJs --> cost["src/hardware-cost/<br>ブックの検証、試算、描画、計算機"]
  root --> costDocs["docs/hardware-*.md<br>ブックの列と試算方法 (英語 / 日本語)"]
  root --> skills[".claude/skills/<br>運用のスキル (update-data: マージまでのデータ更新の一巡、verify-products: 仕様の照合、discover-products: 新製品の検出と調べたブランドの一覧 (brand-inventory.json)、collect-measurements: Measurement Reports の収集。*-workspace/ は git の管理外)"]
  root --> tools["tools/<br>xlsx を書き換えるスクリプト (apply-product-changes.js: 行の追加と削除、update-xlsx.js: Measurement Reports の書き込み、add-rca-columns.js: RCA の列の追加、write-first-sheet.js: これらの第 1 シートを xlsx に書き戻す、remove-hardware-rows.js: 削除した機種のハードウェアの行を消す)"]
  tools --> research["hardware.js<br>ハードウェア調査の対象の書き出しと、集めた記録の検査"]
  tools --> verify["verify/<br>製品の仕様の自動照合パイプライン (README.md / README.ja.md を参照。work/ は git の管理外)"]
  tools --> discover["discover/work/<br>新製品の検出 (カタログ監査) の作業場所 (git の管理外。手順は .claude/skills/discover-products)"]
  tools --> measurements["measurements/work/<br>測定レポートの収集の作業場所 (git の管理外。手順は .claude/skills/collect-measurements)"]
  root --> tests["tests/<br>node:test によるテスト"]
  root --> dist["dist/<br>生成物 (gitignore の対象)"]
  dist --> distIndex["index.html<br>トップページ (製品の選択 + 検索 + 動的な比較 + 一覧への経路)"]
  dist --> distAssets["style.css / i18n.js / compare.js<br>共有の CSS、多言語 (lang で動く)、ブラウザー側の比較レンダラー"]
  dist --> costAssets["hardware-cost.css / hardware-cost.js<br>試算のある製品ページだけが使う"]
  dist --> distJson["products.json<br>全製品のデータの JSON (動的な比較のデータ元)"]
  dist --> distSitemap["sitemap.xml<br>(index + 製品 + ハブ) × (en + ja)"]
  dist --> distRobots["robots.txt / 404.html<br>全てのパスを許可しサイトマップを示す / カスタムの 404 (自動の転送なし、noindex)"]
  dist --> distOg["og/<br>og:image の共有カード (JPEG。site.jpg、products/、brands/、categories/)"]
  dist --> distProducts["products/{slug}/<br>製品ページ (1 製品に 1 つ)"]
  dist --> distHubs["brands/{slug}/ , categories/{slug}/<br>ブランド別とカテゴリー別のハブページ"]
  dist --> distJa["ja/<br>日本語版のミラー (index、products/、brands/、categories/)"]
```

## ビルド

Node.js 20、または 22 以降が必要 (CI は Node 22)。

```bash
npm ci
npm run build      # サイトを dist/ に書き出す
npm run preview    # dist/ を http://localhost:3000 で配信する
```

| 環境変数 | 効果 |
|---|---|
| `BASE_PATH` | 全リンクのプレフィックス。サブディレクトリから配信するとき (例: `/repo-name/`) に使う。既定は `/` |
| `DIST_DIR` | 出力先のディレクトリ。既定は `dist/` |
| `SITE_URL` | OGP・canonical・sitemap に使うサイトの絶対 URL |
| `CUSTOM_DOMAIN` | カスタムドメインで配信するための `dist/CNAME` を書き出す |

## テスト

```bash
npm test
```

テストは `node:test` で書いている。ワークフローの検査は [yq](https://github.com/mikefarah/yq) で YAML を解析し、yq が入っていないローカル環境ではスキップされる (環境変数 `YQ` に yq の実行ファイルを指定すると走る)。ビルドしたサイトのテストは `dist/` が無いとスキップされるので、先に `npm run build` を走らせる。CI はビルドしてからテストする。

### テストが確かめること

- `tests/hardware-stages.test.js` は回路数、変換回路の共用、切替・双方向端子、外部機器への送りと戻り、内部信号、クリック出力、出典、回路の入力漏れ、変換数の幅が両モードの比較用チップ数に影響しないことを確認する。 回路数の仮定と資料の区別、複数の回路を一緒に変える別案も検査する。アナログミキサーからの送りは、収集時と台帳の読み込み時に、図の出典の一致、共用元の条件、駆動回路数の上限を検査する。補助マイクの試算では、主入力のマイクプリアンプ数が通常仕様と一致すること、端子と切替先の根拠、増幅と変換を分けた場合の差額を検査する。内蔵エフェクトの戻りは、設計ごとにモノラルとステレオの費用が一致することを確認し、別案だけで比較用チップの個数が変わる場合も除外する。
- `tests/hardware-research.test.js` は収集結果の検査で対象機種の漏れ、欠損、根拠の重複と食い違い、長さを使う場合や高さが不明な場合の寸法の組み合わせと出典の一致、経路の参照を確認する。
- `tests/hardware-cost.test.js` は追加6シートの入力、役割と回路種別の選択肢、入力規則が記入済みのセルをカバーしていること、外装費の3条件の入力漏れ、単価・出典・確認日と日英の文書の一致、製品ページの試算で未確認の単価を使っていないこと、付属アダプターの扱い、ファンタム電源と記録媒体の表示、寸法の出典、長さの任意列、水平2辺の表記と試算額、高さや底面積が不明な場合の費用の除外と根拠、資料内の見出しと PDF のページ番号、根拠と仮定の表示、端子の共用、端子や単価がない機種、誤った参照・型・個数、比率順と丸め、仮単価の変更と初期化を調べる。日英4機種で推定欄と専用ファイルの参照を除いたページ、製品 JSON と比較用スクリプトが、試算用の記録の有無で変わらないことを確認する。旧版説明書の転載に現行の裏付け資料があり、転載の表示が日英の両方にあることも確認する。操作ガイドの構成に限った試算では、ガイドと仕様表の組、経路と回路ごとのガイドの引用、同じ端子に駆動回路を加えた場合の差額を両方の集計で確認する。スマホに音を送る4極端子（TRRS）の2構成では、端子の重複、未確認の経路の根拠、別案の漏れ、単価変更時の差額を検査する。`tests/color-tokens.test.js` は円グラフの全12色と背景のコントラストが明暗両方で 3:1 以上か調べる。
- `tests/entrypoint-guard.test.js` は、`src/build.js` が直接実行されたときだけビルドを始めることを確かめる。子プロセスから読み込むとエクスポートが得られ、ビルドの表示も出力ファイルも現れないことを見る
- `tests/spec-summary.test.js` は、製品ページの要約文が入力と出力の DR を、まず A 特性の列から、無ければ特性の書かれていない列から採り、どちらの側にも値が無いときだけ DR (条件不明) を挙げることを確かめる
- 多くのテストは監査から来ている: a11y の契約、JSON-LD のエスケープ、canonical URL の契約、スクリプトの読み込み順 (PAGE_JA → i18n.js → compare.js)、スラッグの衝突、sanitize URL の探査など
- `.github/tests/workflow-checks-test.sh` (bash + yq) は、`workflow-checks-main.yml` の取得ステップを、偽の `gh` が返すフィクスチャの git ツリーに対して走らせ、通るべき参照 (通常の `$/` 参照、ジョブレベルの `./` / `$/` の再利用可能ワークフロー、関係のないシンボリックリンクとサブモジュールがある状態) と、落ちるべき参照 (ステップの `./`、ワークスペースにチェックアウトした別リポジトリへの `./`、サブモジュール、シンボリックリンク、大文字小文字を変えた参照、`..`、許可した文字以外の文字) について、判定と失敗の理由を確かめる。ワークフローのステップと composite Action のステップの両方が対象。また、3 つの `gh api` 呼び出しのそれぞれを 1 回・2 回・毎回失敗させ、偽の `sleep` で待ちを記録する: 失敗した呼び出しはやり直され、3 回目の失敗でステップが失敗し、失敗した試行が出力したものは取得したファイルに入らない。そのほかのケース: 制御文字を含むパスと、YAML アンカーを含むファイルはステップを失敗させ、名前が `-` で始まるディレクトリの下の action ファイルはパスとして取得される。キーに付いたアンカーも値に付いたものと同じくステップを失敗させ、`yq` が引用符で囲む名前のファイルはその名前のまま取得され、フィクスチャが書いたパスは、ステップの出力の中でワークフローコマンドにならない。`npm test` には含まれない。`.github/workflows/workflow-checks-test.yml` が、これらのファイルを変更する PR と main への push で走らせる。ピン留めの検査は `tests/workflow-pins.test.js` にあるので、このワークフローは `WORKFLOW_CHECK_STEP=absent` を宣言して、ピン留めされていない参照のケース (ワークフローのステップ、composite Action のステップ) を飛ばす (宣言の無い走行では、検査のステップが見つからなければテストは失敗する)
- `.github/tests/dependabot-auto-merge-test.sh` (bash + yq + jq) は、`dependabot-auto-merge.yml` がすべての PR で結果を報告することを確かめる (`pull_request` だけで、フィルターなし。ジョブに条件なし。2 つのステップは `dependabot[bot]` に限る。メタデータのステップが失敗しても、ジョブは判定のステップへ進む。1 つの PR の走行は同じ concurrency グループに入り、そのグループは待っている走行を待ち行列に残す (`queue: max`)。ワークフローそのものにはグループが無い)。続いて、PR のコミット一覧・head・予約をフィクスチャから答える偽の `gh` に対して判定のステップを走らせ、メタデータの結果ごとに確かめる: auto-merge が予約されるのは、fetch-metadata が patch か minor と分類し、head にある検証済みの 1 コミットで、`dependabot[bot]` が書き GitHub がコミットした場合だけ。それ以外の場合はすべて、以前の予約を取り消す。ただし、head がもう PR の head でない走行は何も変えない。コミット・head・予約を読めないとステップは失敗する。失敗した `gh` 呼び出しは 10 秒待ってからやり直され (偽の `sleep` が、待つ代わりに記録する)、3 回目の試行が失敗した呼び出しでステップは失敗する。待った後で予約を取り消す試行は、head と予約を読み直してから行う。`.github/workflows/workflow-checks-test.yml` が、それらのファイルを変更する PR と main への push で走らせる
- `tests/deploy-gate.test.js` (yq) は、`build-deploy.yml` の build ジョブが `npm ci` と `npm run build` の後、アップロードの前に、条件も `continue-on-error` も無しで `npm test` を走らせること、deploy ジョブが build ジョブを needs に持ち自身の条件を持たないこと、`ci.yml` が `npm run build` の後に `npm test` を走らせることを確かめる (それぞれ、壊すとこのテストが落ちることを変異で測った)
- `tests/export-products-retire.test.js` は、`tools/verify/export-products.js` のコピーを、無視対象の `work/` の下のフィクスチャのスプレッドシートに対して走らせ、次を確かめる: Measurement Reports だけの変更は照合結果を残す。照合する列の変更は結果を退役させる。`products/*.json` は Measurement Reports を含まない (列の一覧は `tools/verify/lib.js` の `UNVERIFIED_COLUMNS`)。行を追加・削除したとき、結果と再確認のファイルは Brand + Model に付いていく (同じファイルの `followRowKeys`。名前は validate-results.js が使う形で突き合わせる)。中断した走行の後の走行でも同じ
- `tests/partition-rechecks.test.js` は、`tools/verify/partition-rechecks.js` が今回の調査だけを読み (`contested-index.json` にある id、それより後に書かれたファイル)、`xlsx_correct` の判定を `known-holds.json` へセルの値とともに 1 回だけ追記し、セルが変わった以前の自動の保留には新しい値を与えることを確かめる。`tests/known-holds.test.js` は、そうした保留が、セルが変わると `export-contested.js` と `build-report.js` で食い違いを覆わなくなることを確かめる。`tests/apply-corrections-row.test.js` は、`tools/verify/apply-corrections.js` が、brand / model がその idx の行と合わない項目を拒み、純粋な数値を数値として書き、Brand / Model / Category と、読みが変わる値 (`-127.0`) は文字列のまま保つことを確かめる。`tests/update-xlsx-order.test.js` は、`tools/update-xlsx.js` が独立した測定の出典を `Manufacturer` のリンクより前に書くことと、Belles Ondes と Frieve のリンクにホスト名でなく測定元の名前を付けることを確かめる。`tests/validate-results-retry.test.js` は、`tools/verify/validate-results.js` の `--retry-failed` / `--include-partial` が、時間切れや 404 の結果は退避し、サイトに拒否された結果 (notes に「refused by the site」がある、または取得が HTTP 403 / 429・確認画面・CAPTCHA で終わった) と、操作者の Chrome での確認が読んだ結果は、今の結果として残すことを確かめる。これらは `work/` の下のフィクスチャに対してスクリプトのコピーを走らせる。`tests/verify-workflow-errors.test.js` は、`tools/verify/workflow.js` と `tools/verify/recheck-workflow.js` を、Workflow ツールのフックの代役とともに node で走らせ、`agent()` が投げたエラーのメッセージを `agentErrors` に残すことと、サーキットブレーカーのログの行が最後の失敗 (投げられたエラー・null の戻り値・入力ファイルが無いこと) を名指すことを確かめる。両方の指示が、段階と機種ごとに異なる PDF の保存先を `workDir/pdf-inbox/` の下に指定することも確かめる。`tests/verify-known-refusals.test.js` は、同じ 2 本のスクリプトを代役のエージェントとともに走らせ、両方のプロンプトが同じ拒否したホストをエージェントに伝えることと、それが並べ替えたホスト名で、一覧のドメインの下にあるドメインやホストを含まないことと、どちらのプロンプトも curl を `-L` や `--location` 付きで走らせないこと (付けると、エージェントがホストを確かめる前に転送先へリクエストを送る) を確かめる
- `tests/write-first-sheet.test.js` は、`work/` の下に写した `data/audio_interfaces.xlsx` に `tools/write-first-sheet.js` で書き込む。書き込みで変わるのは第 1 シートの部品だけで、新しい文字列を書いたとき (末尾に足すので、それまでの項目の番号は変わらない) と、共有文字列表を使うセルを足したり空にしたりしたときは共有文字列表も変わること、書き込みのたびに共有文字列表の `count` がすべてのシートの共有文字列のセルの数と同じになること、ほかの部品は圧縮済みのバイトと並び順を保つこと、書式の表に別の番号で入っている書式は表の番号で書くこと、表に無い書式や第 1 シートのハイパーリンクは書き込みを止めてファイルを元のまま残すことを確かめる。あわせて、`tools/` の下でこのファイルのほかに exceljs の `writeFile` や `writeBuffer` で xlsx を書くファイルが無いことを確かめる
- `tests/remove-hardware-rows.test.js` は、Hardware シートの最初と最後の機種、名前に `&` を含む機種、`|` を含む機種をカタログから外した `data/audio_interfaces.xlsx` に対して、メモリーの中で `tools/remove-hardware-rows.js` を走らせる。その機種のハードウェアの行だけが消えること、下の行がセルの番地とハイパーリンクとともに上へ詰まること、残った関係 (relationship) がどれもハイパーリンクに対応すること、ほかの部品がバイトを保つことを確かめる。カタログに行が残っている機種、ハードウェアの行が無い機種、結合したセル、条件付き書式、ほかの行で終わるフィルター、道具が読めない形のセルとハイパーリンクのそれぞれで止まることも確かめる。ブックのコピーに対してコマンドも走らせ、`--apply` を付けたときだけ書くことを確かめる
- 動的な比較・ハブ・多言語・og 画像: `compare-js.test.js` (ブラウザー側の比較レンダラーの構文・埋め込み・配線、比較を開いている間と閉じた後のタブの題名、各ページが共有する価格の書式)、`hub-pages.test.js` (ハブの内部リンク、ItemList)、`i18n-hreflang.test.js` (/ja/ の生成、hreflang の相互注釈、言語の切り替え)、`lang-notice.test.js` (i18n.js を代役の DOM に対して走らせる: /ja/ のページの案内が出る条件、そのリンクとボタン、言語切替でクエリとフラグメントを保つ動作)、`ja-page-texts.test.js` (/ja/ の全ページ・製品の一覧・描画した比較で、`aria-label` と `.sr-only` の文、見出し、タブの題名が日本語であること)、`og-images.test.js` (og 画像の生成、meta タグの配線)

## データの保守

ハードウェア情報は明示的な依頼があるときだけ収集する。通常の更新では、改名や削除に合わせて追加6シートの製品名を照合する (削除した機種の行は `tools/remove-hardware-rows.js` で消す)。

- `tools/verify/` — 全製品のスペックを公式製品ページと照合する ([tools/verify/README.ja.md](tools/verify/README.ja.md))
- `tools/*.js` — スプレッドシートの行の追加・削除、列の追加、Measurement Reports 列の書き込みを行うスクリプト
- `.claude/skills/` — データの更新をマージまで一通り回す (`update-data`)・未収録製品の発見 (`discover-products`)・照合の実行 (`verify-products`)・測定レポートの収集 (`collect-measurements`) を行う Claude Code のスキル

## デプロイ

`.github/workflows/build-deploy.yml` が、スプレッドシート・`src/`・パッケージのファイル・ワークフロー自身を変更する `main` への push と、手動実行のときに、ビルドしたサイトにテストを走らせてから GitHub Pages へデプロイする。Dependabot の自動マージでは動かない。その更新は、これらのファイルを変える次の push か、手動実行でサイトに届く。PR が通る必要のあるチェックは [docs/ci.ja.md](docs/ci.ja.md) にある。

## フィードバック

不具合やスペックの誤りは [Issues](https://github.com/semnil/audio-interface-compare-site/issues) で報告してほしい。GitHub アカウントが無い場合は、[#8](https://github.com/semnil/audio-interface-compare-site/issues/8) にあるフォームを使える。
