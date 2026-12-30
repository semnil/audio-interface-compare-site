# PR の検査

[English](ci.md)

PR をマージする前にワークフローが何を確かめるかと、依存の更新がサイトに届く流れ。ワークフロー、action のファイル、`.github/dependabot.yml`、必須チェックを変える前に読む。サイトをビルドしてデプロイする条件は [AGENTS.md](../AGENTS.md) の “Build triggers (GitHub Actions)” にある。

## 必須チェック

main への PR には次の 3 つのチェックが要る。

| チェック | ワークフロー | すること |
|---|---|---|
| `workflow-tests-main` | `workflow-checks-main.yml` | PR のワークフローと action のファイルを調べる (「ワークフローと action のファイル」) |
| `test` | `ci.yml` | `npm ci`・`npm run build`・`npm test` を走らせる。ビルドに `BASE_PATH` などの変数は渡さず、デプロイもしない |
| `auto-merge` | `dependabot-auto-merge.yml` | Dependabot の PR を自動でマージするかを決める (「Dependabot の更新」)。ほかの PR では各ステップを飛ばし、成功を報告する |

- ブランチが main の最新に追いついている必要はない (`strict_required_status_checks_policy: false`)。main が先へ進んでいても、PR は自分の head のチェックでマージできる。`build-deploy.yml` は、マージ後のコミットでテストを走らせてからデプロイする。
- 必須チェックを迂回できる設定は無い。

## ワークフローと action のファイル

`workflow-checks-main.yml` は、全ての PR で `tests/workflow-*.test.js` を走らせる。`pull_request_target` で動き、GitHub はその定義をデフォルトブランチから読む。テストもデフォルトブランチの版を使う。そのため、PR は自分を判定するチェックを変えられない。PR のワークフローと action のファイルは head のコミットからデータとして取得し、PR のコードはチェックアウトも実行もしない。取得とやり直しの仕方、見つけたものの表示の仕方は、ワークフローの先頭のコメントにある。

公開リポジトリでは、明示的に許可するポリシーがあるときだけ GitHub が `pull_request_target` を動かす。そのため、このワークフローを許可する Actions のポリシーを設定してある (Settings → Actions → Policies)。

### チェックが失敗する条件

- GitHub API の呼び出しが 3 回失敗した、または GitHub が head のツリーの一覧を途中で切って返した。
- head のツリーのパスに、制御文字か `##[` がある。
- ワークフローか action のファイルが YAML のアンカーを使っている。
- ワークフローか action のファイルが通常のファイルでない (シンボリックリンクなど)。
- action のファイル名が小文字でない (`Action.yml` など)。大文字と小文字を区別しないファイルシステムでは `action.yml` として開かれる。
- このチェックのファイルのパス・モード・blob SHA がデフォルトブランチと違う。対象は `workflow-checks-main.yml` と `tests/workflow-*.test.js` (ワークフローの `PROTECTED_PATTERN`)。
- ワークフローのステップか composite Action のステップに `./` の参照がある。`./` はランナーのワークスペースを基準に解決される。このリポジトリの action は `$/` で参照する。ジョブが再利用可能ワークフローを指すときは `./` でも `$/` でもよい。どちらも呼び出し元と同じコミットから読まれる。
- ローカルの `./` か `$/` の参照のパスに、`A-Z a-z 0-9 . _ -` と `/` 以外の文字があるか、空・`.`・`..`・末尾が `.` の要素がある。
- ローカルの参照先までの途中の要素が、git のツリーでシンボリックリンク (`120000`) かサブモジュール (`160000`) に当たる。比べるときは ASCII の大文字と小文字を区別しない。リンクやサブモジュールのパスのうち ASCII 以外の文字を含む要素は、どの要素とも一致するとみなす。
- ほかのリポジトリを指す `uses:` が `@<sha> # vX.Y.Z` の形で固定されていない、または `build-deploy.yml` に schedule のトリガーがあるか、`push` か `workflow_dispatch` のトリガーが無い。これらを見るのがテスト本体。手元で走らせる方法は `tests/workflow-pins.test.js` の先頭のコメントにある。

### このチェックのファイルを変える

`workflow-checks-main.yml` か `tests/workflow-*.test.js` を変える PR では `workflow-tests-main` が失敗する。マージの間だけこのチェックを main の必須チェックから外し、マージしてから元に戻す。

## Dependabot の更新

- `dependabot-auto-merge.yml` は、semver の patch か minor の更新で、コミットが Dependabot 自身の 1 つだけの PR に、マージコミットでの自動マージを予約する。ほかの種類の更新や、ほかのコミットの並びでは、以前の予約を取り消す。正確な条件、やり直し、古い head の走行の扱いは、ワークフローの中のコメントにある。
- このマージは `GITHUB_TOKEN` が行うので、main への push では `build-deploy.yml` が動かない。依存の更新は、ビルドの対象のファイルを変える次の push か、手動の実行でサイトに届く。
- `workflow-checks-main.yml` が使う `actions/checkout` と `actions/setup-node` は、`.github/dependabot.yml` で更新の対象から外してある。この 2 つは手で更新し、SHA と版のコメントを置き換える。
