# サイトの内部の作り

[English](site-internals.md)

`src/build.js` が日本語のページを作る仕組みと、キーボードと画面読み上げソフトで使うときのページの動き。ページのマークアップ・文言・リンク・転送を変える前に読む。

## 言語

### 言語ごとに URL を分ける

- `/` に英語のページ (`<html lang="en">`)、`/ja/` にその日本語版のページ (`<html lang="ja">`) を置く。
- 本文の言語は `navigator.language` ではなく `<html lang>` で決まる。Googlebot は英語のブラウザー言語でページを描画するので、ブラウザーの言語に合わせるページでは日本語が見えない。
- `navigator.language` を読むのは 2 か所だけで、英語のページの初回の転送と、`/ja/` のページの案内。どちらも「転送と案内」にある。
- hreflang のリンク (`en`・`ja` と、英語の URL を指す `x-default`) は `htmlHead()` が静的な HTML に書く。対になる 2 つのページは同じ組を持つ。
- `404.html` は英語だけ。GitHub Pages が配信する `404.html` はルートの 1 つだけなので、`/ja/` 版は配信できない。

### 日本語のページの作り方

`localizeToJa()` が、出来上がった英語のページの HTML を次のように書き換える。

- `lang` 属性
- ページへのリンク (ホーム、`products/`、`brands/`、`categories/`、比較のフラグメント)。`/ja/` を前に付ける
- canonical と `og:url`。`/ja/` のページ自身を指すようになる
- トップページのインラインスクリプトの `PAGE_BASE`
- 言語の切り替えリンク。マークアップを作るのは `langToggle()` だけで、テンプレートとこの書き換えの両方が使う

ページに必ずあるはずのパターンは `mustReplace()` を通す。`mustReplace()` は一致した数を数え、足りなければビルドを止める。テンプレートの変更でパターンが合わなくなると、サイトに出る前にビルドが失敗する。

両方の言語で共有するファイルは、名前がページのパスと違うので、パターンに当たらず元のまま残る。`style.css`・`i18n.js`・`compare.js`・`products.json`・`og/` と、試算のある製品の `hardware-cost.css`・`hardware-cost.js`。どれもルートから配信する。

ハードウェア費の試算がある製品では、書き換えの前に `productPage()` をもう一度呼び、日本語の試算をビルド時に描く。本文の残りは `i18n.js` がブラウザーで訳す。`lang="ja"` のページでは常に動くので、Googlebot にも日本語が見える。

### 訳す文言

`i18n.js` は `<html lang>` に従って動き、`window.__i18n.apply(root)` を公開する。`compare.js` は、挿入したマークアップに対してこれを呼ぶ。

画面読み上げソフトだけが読む文言も訳す。

| 文言 | 日本語の出どころ |
|---|---|
| `aria-label` | `data-i18n-aria-label`。ページの辞書のキー |
| `.sr-only` の文 | `data-i18n` (同じ辞書のキー) か `data-i18n-label` (日本語の文そのもの) |
| トップページのスクリプトが作るラベル | そのスクリプトの `isJa` |
| `<title>` | `data-i18n-label`。`htmlHead()` の引数 `titleJa` から入る |
| 比較を開いている間のタブの題名 | `compare.js` が `window.__i18n.isJa` で決める |

`og:title` は英語のまま。

`tests/ja-page-texts.test.js` は、`/ja/` の全ページと描画した比較について、画面読み上げソフト向けの文、見出し、タブの題名を確かめる。わざと英語で書いている言語の案内は対象にしない。

### 言語の切り替えリンク

`404.html` を除く全ページのヘッダーの右上に、もう一方の言語へのリンクを置く。英語のページでは「日本語」、日本語のページでは「English」。クリックすると、選んだ言語を localStorage の `aicmp-lang` に保存する。同じアカウントのプロジェクトは `<アカウント名>.github.io` という 1 つのオリジンを共有するので、キーに接頭辞を付けている。リンクは今のクエリとフラグメントに追従し、切り替えても比較が開いたままになる。

### 転送と案内

| ページ | 保存した選択 | ブラウザーの言語 | 動作 |
|---|---|---|---|
| 英語 | 日本語 | どれでも | `/ja/` の同じページへ転送する |
| 英語 | なし | 日本語 | `/ja/` の同じページへ転送する |
| 英語 | なし | ほかの言語 | とどまる |
| 英語 | 英語 | どれでも | とどまる |
| `/ja/` | なし | 日本語以外 | とどまり、言語の案内を出す |
| `/ja/` | 上の行以外 | | とどまる |

- **転送**: head のスクリプトが `location.replace` を呼び、クエリとフラグメントを保つ。`404.html` には入れない。ソフト 404 とループを避けるため。
- **`/ja/` のページが転送しない理由**: Googlebot は英語のブラウザー言語で描画する。転送すると Googlebot を `/` へ送ってしまい、`/ja/` のインデックスが壊れる。英語のページでは Googlebot に条件が当たらないので、転送はどちらの言語のインデックスにも影響しない。
- **案内**: `i18n.js` がヘッダーの上に英語の案内を挿入する。リンク `View in English` は英語のページを開いて `en` を保存する。ボタン `Keep Japanese` は `ja` を保存して案内を消し、それ以後は英語のページが `/ja/` へ転送する。
- 案内は静的な HTML には入っていない。Googlebot が `/ja/` のページを描画したときには現れるので、`data-nosnippet` を付ける。

## アクセシビリティ

### 製品の検索欄

検索欄は WAI-ARIA 1.2 の Combobox (Editable with List Autocomplete) のパターンに従う。`tests/combobox-aria-contract.test.js` が確かめる。

- 入力欄は `role="combobox"` と、`aria-controls`・`aria-autocomplete`・`aria-expanded`・`aria-activedescendant` を持つ。
- 一覧は `role="listbox"` と `tabindex="-1"` を持つ。`tabindex="-1"` は、Chromium がスクロールする要素にフォーカスを当てるのを止める。
- 選択肢は `<button role="option">`。選べない選択肢には `disabled` 属性だけを付ける。`aria-disabled` は同じことの繰り返しになるので付けない。
- 各項目は `.product-item-wrap` で囲む。右端に置く「Specs ↗」のリンクは `tabindex="-1"` を持ち、項目を選んでしまわないように `stopPropagation` を呼ぶ。
- キー操作 (ArrowUp・ArrowDown・Home・End・Enter・Escape) は全て入力欄で受ける。IME の変換中 (`e.isComposing`) は無視する。
- キーで移った先の選択肢に `active` クラスを付ける。フォーカスは入力欄に残り、フォーカスの枠はこのクラスが描く。検索で一覧が変わった後は、スラッグで同じ選択肢を探して戻す。

### ページの構造と印

- 全ページに、`<main id="main">` へ飛ぶスキップリンクがある。
- 仕様の表は `<caption class="sr-only">` を持ち、見出しのセルに `scope="col"` か `scope="row"` を付ける。
- 比較で強調したセルは ✓ を表示し、`<span class="sr-only">Better value</span>` を持つ。
- `prefers-reduced-motion` に従い、画面の切り替え効果とアニメーションを減らす。
