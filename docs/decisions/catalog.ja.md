# カタログの範囲と照合

[English](catalog.md)

## 掲載対象

掲載する製品の範囲は [AGENTS.md](../../AGENTS.md) と discover-products の「Scope」にある。USB 音声を再生にしか使えない機種は掲載しない。端子数の数え方は verify-products の「Cell format conventions」に従う。

## ページの取得を拒否された場合

どちらの段階でも、その行について同じホストからの自動取得を打ち切り、未取得と記録する。拒否されたページの保存版は使わない。verify-products の「Pages a site refuses」に従う。認証や人間かどうかの確認を代行せず、表示できない行は未検証のままにする。拒否したホストは両方の照合スクリプトの一覧に載せ、以後の照合ではリクエストを送らない (どのホストを載せるかは tools/verify/README.ja.md の「取得ラダーと拒否の規則」)。同じ会社のほかのホストはいつも通り取得する。

ハードウェア費の試算で録音出力の分岐点を調べるときに限り、メーカーが配布を終え、現行資料に記載がない場合に[出所を確認した旧版説明書の転載](../hardware-columns.ja.md#旧版説明書の転載)を使える。現行の端子配置と電気仕様の一致、操作者の承認を必要とする。通常仕様の出典と取得拒否の扱いは変えない。

## 再確認の取得手順

第 2 段のプロンプト (`tools/verify/recheck-workflow.js`) は、自分のラダーを保つ。WebFetch、curl、仕様を JavaScript で描くページへの headless Chrome の `--dump-dom`、どの公式サイトも取れないときの同じ公式 URL の Wayback Machine の写し (ホストに拒否された URL の写しは使わない)、の順。第 1 段のスクリーンショットの段は入れない。両方の段が上の拒否の規則に従う。2 つの段の違いは、埋めるべき差として扱わない。

`tools/verify/workflow.js` と `tools/verify/recheck-workflow.js` の headless Chrome の段は、`/Applications/Google Chrome.app/…` を直接起動する書き方のまま保つ。操作者のマシンにあるブラウザーの helper は書かない。

## データ更新

データ全体の更新には update-data を使う。新製品と販売終了を調べ、全機種の測定レポートへのリンクを集める。照合するのは、新規の機種、そのサイクルで仕様を訂正した行、前のサイクルで照合が終わらなかった行で、カタログ全体は照合しない。掲載、削除、訂正、リンクの変更をまとめて一度確認してから反映する。レビューとマージは同じスキルの手順に従う。

変更が xlsx に書いた行は、書いた後、その PR をマージする前に、変更の worktree で照合する。サイトに拒否された行は操作者の Chrome で読む。マージでサイトが公開されるので、変更が書いた値は公開の前に照合し、公開した後に照合することもない。読めなかった行は、代わりに PR に書く。手順は verify-products の「Creating proposed corrections and applying them to the xlsx」にある。

## ブックへの書き込み

`data/audio_interfaces.xlsx` の第 1 シートを書く 4 つの道具 (`tools/verify/apply-corrections.js`・`tools/update-xlsx.js`・`tools/apply-product-changes.js`・`tools/add-rca-columns.js`) は、`tools/write-first-sheet.js` を通して書く。変わるのは第 1 シートの部品と、新しい文字列を書いたときや共有文字列表を使うセルの数が変わったときの共有文字列表だけで、ほかの部品はバイトを保つ。どのセルも使わなくなった文字列は、共有文字列表に残す。ファイル自身の表で表せない書き込みは、書かずに止まる。

ハードウェアの記録がある機種をカタログから外すときは、`tools/remove-hardware-rows.js` で追加 6 シートの行も消す。カタログに行の無いハードウェアの記録があると、ビルドが止まる。変わるのは、行が減るシートの部品だけである。
