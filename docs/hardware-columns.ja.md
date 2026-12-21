# ハードウェア費の試算に使う xlsx の列設計

[English](hardware-columns.md) · [試算方法](hardware-cost.ja.md)

## 追加先と入力規則

ビルド時に `src/hardware-cost/evidence.js` が追加の6シートを読み込む。記録がないシートも見出しを残す。先頭シートの検証結果には追加6シートを含めない。試算方法に載せた4機種は検証用の例。

### 追加項目の収集と検査

`node tools/hardware.js targets` で現在の製品一覧と対象項目を取得する。[収集の手順](../.claude/skills/discover-products/SKILL.md#4c-hardware-evidence-on-explicit-request)と[検証の手順](../.claude/skills/verify-products/SKILL.md#hardware-only-verification)に沿って作業する。`node tools/hardware.js check work/hardware/batch.json` は機種の漏れ、値の型、資料の記録、値の食い違い、長さを使う場合や高さが不明な場合の寸法の組み合わせ、共用経路の参照を調べる。どちらも台帳を変更しない。機種の漏れ、値の食い違い、回路の数量の不足や不整合 (`unresolvedStages`) があれば終了コードは0以外になる。長さを使う場合に寸法の組み合わせが正しくないときや、長さを含む3辺または高さを除いた幅と奥行きを同じ出典の同じ箇所で確認できないときも、終了コードは0以外になる (`unresolvedDimensions`)。検査に通った場合でも、取得拒否や未確認の値を別に確認する。

`data/audio_interfaces.xlsx` の先頭の `Audio Interfaces` と2枚目の `Category Summary` はそのままにし、末尾に次の6シートを置く。既存の45列と末尾の `Measurement Reports` を維持する。製品比較、測定レポートの更新、仕様の自動照合で使う値と、試算のために集める詳しい根拠を分ける。

- 各シートの1行目に下表の英語の列名を順に置き、2行目から記入する。列名は重複不可。セルには値を保存する。単位は見出しに含める。
- `Brand` と `Model` の組で先頭シートの1機種を指定する。行番号は使わない。改名・削除時は関連行を照合する。機種内の ID は小文字英数字とハイフンで固定する。
- 空欄は未確認または値が適用されない場合。例として出力専用端子の入力数は空欄にする。資料が「なし」と示した数だけ0にする。資料を調べても不明だった場合は根拠欄に残す。空欄を0として合計しない。
- 型は `text` が文字、`integer` が整数、`decimal` が整数を含む数値、`enum` が選択肢のいずれか。寸法を含む数値と日付は Excel の数値と日付で記録する。資料の URL は http または https を使う。

## Hardware

本体の仕様

1機種1行。外装の表面積や基板の代わりに使う底面積は寸法から計算する。給電方法が複数ある場合は、電圧と電流を同じ条件でそろえ、その他の条件を根拠欄に書く。4i4 の専用入力で必要な 7.5 W と付属電源の 15 W は別の列に入る。

|列|英語の見出し|型|入力する内容|
|---|---|---|---|
|A|`Brand`|text|台帳のブランド表記|
|B|`Model`|text|世代を含む台帳のモデル名|
|C|`Width (mm)`|decimal > 0|資料に幅がある場合の筐体の幅|
|D|`Height (mm)`|decimal > 0|筐体の高さ|
|E|`Depth (mm)`|decimal > 0|資料に奥行きがある場合の筐体の奥行き|
|F|`Case Material`|text|本体の材質。パネルだけの材質と区別|
|G|`Case Finish`|text|表面処理。例は Anodised|
|H|`Case Process`|text|確認した加工法。材質だけから決めない|
|I|`Power Source`|enum|USB / USB or DC / DC / AC / Battery / Other|
|J|`Adapter Included`|enum|AC アダプターの同梱。Yes / No|
|K|`DC Input (V)`|decimal > 0|本体側の直流入力の定格電圧|
|L|`DC Input (A)`|decimal > 0|同じ給電条件の定格電流|
|M|`Device Power (W)`|decimal > 0|機器が必要とする電力。条件は資料欄へ|
|N|`Adapter Power (W)`|decimal > 0|同梱アダプターの定格出力|
|O|`Display Type`|enum|Light rings / Light rings and meter / Meters / Touchscreen / LCD / OLED / TFT / None / Other|
|P|`Screen Size (in)`|decimal > 0|画面の対角寸法。インチ単位|
|Q|`Encoders`|integer ≥ 0|回転エンコーダー数|
|R|`Knobs`|integer ≥ 0|エンコーダー以外のつまみ数|
|S|`Buttons`|integer ≥ 0|押しボタンの数|
|T|`Length (mm)`|decimal > 0|正面がどちらの辺か不明で、資料に長さとある場合の値|

3辺がそろう場合は D に高さを記入し、底面の2辺を記入する。幅と奥行きなら C と E を使い、T は空欄にする。高さが明記され、残る2辺が「長さと幅」または「長さと奥行き」なら、T と C または T と E を使う。使わない欄は空欄にする。資料にある呼び名を保ち、長さの二重記入や、最短の辺を高さとする推測はしない。

長さを使うときは同じ機種、同じ設置条件の仕様1か所で、3つの値と単位を確認する。その箇所を寸法の出典1件にまとめる。数値が食い違う場合、各辺の名前がない場合、箱の寸法や金具の有無が混じる場合は調査記録に残し、その値は登録しない。

高さだけが不明な場合は、同じ資料の同じ箇所で幅と奥行きの呼び名、単位、設置条件を確認し、C と E に記入する。D と T は空欄にする。底面積が分からない場合は C、D、E、T をすべて空欄にし、確認できた1辺や食い違う値は調査記録に残す。これ以外の不完全な組み合わせではビルドを止める。

どちらの場合も、確認した資料を `function:enclosure` / `*` で示し、不明な理由を日英で記す。`Case basis` を含む筐体費の仮定は入れない。本体のほかの項目は、値ごとに列名を指定して出典を示す。信号経路と回路数は別に確認する。寸法が不明でも経路とその根拠は必要。

## Hardware IO

端子と信号の共用

1行は同じ条件の端子群または録音媒体。`Brand`、`Model`、`Path ID` の組が一意になる。同じ端子で複数の機能を切り替える場合は代表の行だけに端子数を置く。共用相手は同じ機種に限り、自分自身、循環、存在しない経路への参照を認めない。 全経路に `Routing` が必要。`Headphones` に記入する出力チャンネル数は偶数にする。ヘッドホンの本数が未確認なら[端子1口の条件](#ヘッドホンの信号数が未確認の場合)を満たす場合に限り空欄にできる。端子のない内蔵エフェクトの戻りには[内部の信号数の条件](#内部の信号数が未確認の場合)を使う。

- `Independent` は独立、`Shared` は同じ信号を使用、`Parallel` は同じ信号を別端子に並列出力、`Switched` は同じ経路を切替、`Exclusive` は排他利用。後ろの4種類は `Shared With` を必須にする。1行にまとめた兼用端子の切替条件は根拠欄に記録する。
- [Hardware Stages](#hardware-stages) の行がない機種では、`Headphones` の出力2チャンネルごとにヘッドホンアンプを1組足す。`Exclusive` の行は足さない。同じアンプの端子2個は1行にまとめる。
- Solo のヘッドホンとラインは左右の信号を共用する。再生は合計2チャンネル。ヘッドホンアンプは別に1系統を数える。ISA C8X の出力1・2は XLR と標準端子で4個、信号は2本。マイク入力のゲイン幅は1・2と3〜8を分ける。
- URX44V の AUX は端子1個、信号2本。USB MAIN の録音・再生は18・18、USB SUB は2・2、microSD は16・2を別行にする。変換回路の本数は `Analog` の独立した信号から推定する。USB、記録媒体、デジタル音声の本数は加えない。

|列|英語の見出し|型|入力する内容|
|---|---|---|---|
|A|`Brand`|text|台帳と同じ表記|
|B|`Model`|text|台帳と同じ表記|
|C|`Path ID`|text|機種内で一意の経路名。例は hp1|
|D|`Interface`|text|端子・媒体の種類。USB MAIN と microSD は別行|
|E|`Domain`|enum|Analog / USB / Digital / Media / Video / Power / Clock|
|F|`Sockets`|integer ≥ 0|物理端子の数。兼用端子は1回だけ計上|
|G|`Input Channels`|integer ≥ 0|入力信号数。録音機能は最大録音トラック数|
|H|`Output Channels`|integer ≥ 0|出力信号数。再生機能は最大再生トラック数|
|I|`Routing`|enum|Independent / Shared / Parallel / Switched / Exclusive / Possible|
|J|`Shared With`|text|共用元または共用の可能性がある相手の Path ID。独立の場合は空欄|
|K|`Mic Gain (dB)`|decimal ≥ 0|同じ仕様の入力群のゲイン幅|
|L|`Socket Group`|text|同じ物理端子群を示す機種内の識別子|
|M|`Role`|enum|アナログ経路の役割。選択肢は Hardware Stages を参照|

## Hardware Parts

搭載部品と基板

同じ型番、役割、共用条件の部品を1行にする。`Brand`、`Model`、`Part ID` の組が一意になる。機能名は `input`、`conversion`、`output`、`mix`、`digital`、`control`、`panel`、`power`、`wiring`、`enclosure`、`record`、`video` のいずれか。兼用チップの費用は主な機能に1回だけ入れる。配分が決まらないときは機能を空欄にし、金額を計上しない。

ISA C8X の LL1538 は2個。比較用のマイクプリアンプや変換チップはこのシートに書かない。DSP エフェクトへの対応だけでは専用チップの存在も個数も決まらない。基板は種類別に1行とし、面積や層数が分かる場合だけ記入する。

|列|英語の見出し|型|入力する内容|
|---|---|---|---|
|A|`Brand`|text|台帳と同じ表記|
|B|`Model`|text|台帳と同じ表記|
|C|`Part ID`|text|機種内で一意の部品群または基板名|
|D|`Function`|enum|主な機能を表す計算用のキー|
|E|`Kind`|text|部品種別。例は Transformer / DSP / Codec / PCB|
|F|`Part Number`|text|実装が確認できた型番|
|G|`Quantity`|integer > 0|実装個数。基板は同じ仕様の枚数|
|H|`Shared Functions`|text|兼用する他の機能キーをカンマで区切る|
|I|`ADC Channels`|integer ≥ 0|部品1個が持つアナログ入力の変換能力|
|J|`DAC Channels`|integer ≥ 0|部品1個が持つアナログ出力の変換能力|
|K|`Board Area (cm²)`|decimal > 0|基板1枚の面積。実寸が確認できた場合だけ|
|L|`Layers`|integer > 0|基板の導体層数|

## Hardware Stages

追加シートの6枚目で、Hardware Assumptions の後に置く。独立したアナログ経路だけでは回路の数が決まらない機種に使う。単純な機種は追加2列を空欄にし、回路の行を作らない。追加欄のどれかを使うときは全6種類の数量が必要。デジタル専用の機種では両列と回路の行を空にできる。

|列|英語の見出し|型|入力する内容|
|---|---|---|---|
|A|`Brand`|text|台帳と同じ表記|
|B|`Model`|text|世代を含む機種名|
|C|`Stage ID`|text|機種内で一意の回路群名|
|D|`Kind`|enum|mic / inputStages / adc / dac / lineDrivers / headphoneAmps|
|E|`Quantity`|integer ≥ 0 / blank|チャンネル数。headphoneAmps はステレオの組数。幅を持たせる場合は下限。仮定する回路は空欄|
|F|`Path IDs`|text|正の数量には経路名を重複なくカンマ区切りで記入。非該当を確認した0なら空欄。仮定する回路はマイク増幅やライン駆動の追加が0本の案でも必須|
|G|`Maximum Quantity`|integer > Quantity|adc または dac の上限。数が確定していれば空欄|

公式資料で変換数の下限と上限に根拠があり、[計算式](hardware-cost.ja.md)で比較用チップの個数が変わらないときだけ、両方の値を正の整数で残す。変換回路を共用する可能性がある場合は、`Routing` を `Possible` とし、`Shared With` に相手の経路名を記入する。上限のある変換回路、または下記の別案で本数が変わる変換回路の行に両方の経路名を記入する。端子やアナログ回路は別に数える。

6種類をすべて記録する。非該当を確認できた種類だけ根拠付きで0を1行に記録する。下記の回路数の仮定を除き、不明な場合は調査中として残す。複数の経路が共用する回路は1回だけ数える。同じD/A変換回路から別の駆動回路につながるときは、駆動回路ごとに別の識別子を付ける。数量を確認した回路の根拠は `stage:<id>`、`Field` は `*` または `Quantity` とし、回路・数量・該当経路を確かめる。範囲を示すときは `*` で両端をまとめて裏付けるか、`Quantity` と `Maximum Quantity` にそれぞれ根拠を付ける。USBの録音数から変換数を推定しない。

Analog の全行だけに Role を記入する。無線受信部からA/Dへの信号など、機器内部のアナログ経路を確認できるときは Internal In または Internal Out を使う。この2種類と共用元専用の `Mixer Out` は端子数を0、Socket Group を空欄にする。それ以外のアナログ経路は Socket Group が必須。同じ端子群の代表行だけに物理端子数を置き、ほかは0にする。電話なら Line In と Phone Send の2行に分ける。信号の共用は端子の共用と分けて Routing と Shared With に記録する。

- 入力は Mic、Aux Mic、Line In、Instrument、Aux In、Return、Other In、Internal In。マイク増幅の `mic` の確定数には `Mic` を使う。`Aux Mic` は[補助マイクの増幅費を比較する場合](#補助マイク)に限る。入力の各役割は `inputStages` と `adc` に対応する。
- 出力は Line Out、Headphones、Phone Send、Click、Send、Other Out、Internal Out。各役割は `dac` に対応する。`headphoneAmps` は Headphones だけ。比較できる駆動回路がある場合だけ Line Out、Phone Send、Send に `lineDrivers` を使う。
- 2個のヘッドホン端子が同じミックスを1つの音量調節で鳴らす場合は、ステレオアンプ1組と数える。これは本サイトの数え方。この数え方と、資料にアンプの数の記載がないこと、または数が未確認であることを `function:output` に書く。資料にアンプの数がある場合は、その数に従う。別々のミックスを流せる系統は、それぞれ1組とする。同じミックスでも音量を別々に調節する端子には、この数え方を当てない。
- 外部への送りと戻りをまとめた経路は Insert とし、端子を入力側に計上する。切替出力は用途を分けて記録し、実際にある回路を1回ずつ数える。

## Hardware Evidence

根拠と確認条件

資料と対象の対応ごとに1行。`Record` の例は `device`、`io:hp1`、`part:mic-trafo`。同じ機種内に参照先が必要。複数の資料で確認した場合は行を分ける。`Field` が `*` の行は、その行の条件や欄全体を支える資料。特定の数値だけを支える資料は対象列名を指定する。`Brand`、`Model`、`Record`、`Field`、URL、確認日、資料内の位置の組で重複を検出する。出典が食い違うときは両方の条件を残し、確認するまで値を採用しない。

|列|英語の見出し|型|入力する内容|
|---|---|---|---|
|A|`Brand`|text|台帳と同じ表記|
|B|`Model`|text|台帳と同じ表記|
|C|`Record`|text|device / io:経路名 / part:部品群名 / stage:回路群名 / function:機能名|
|D|`Field`|text|対象の列名。行全体は *。下記の転載の例外には Reprint|
|E|`Source URL`|URL|公式資料か下記の旧版説明書の転載。完全な URL を保存|
|F|`Checked On`|date|資料を確認した日。年、月、日の順|
|G|`Section`|text|資料にある見出しを原文で記録。PDF はページ番号も記録。|
|H|`Note EN`|text|仕様の条件や共用の説明を英語で記録|
|I|`Note JA`|text|同じ内容を日本語で記録|

本体寸法3辺または高さを除く幅と奥行きの根拠は `Record` を `device`、`Field` を `*` にする。寸法がすべて空欄ならこの行は作らない。本体のほかの項目は `Field` に列名を指定する。`Section` には製品ページのリンク名と分けて、資料内の掲載位置を記録する。たとえば Mackie の寸法は `p. 8 — Physical Properties (Product)` に載っている。経路名や列名から見出しを作らない。重複判定に使う項目がすべて同じ行だけをまとめる。端子の仕様と信号経路が別の箇所にある場合は両方残す。

表面処理の資料は `Field` を `Case Finish` にする。`function:input` のように機能を指定した行は、製品ページで各項目を開いたときの説明に使う。`Field` は `*` とし、複数の資料を使う場合は同じ日英の説明を各行に入れる。資料番号は製品ごとに振る。

### 旧版説明書の転載

操作者が承認したメーカーの旧版説明書の転載は、試算で**録音出力の分岐点**を確認する場合に限り使える。メーカーがその版の配布を終え、現行の説明書に分岐点の記載がないことを確かめる。取得拒否や認証画面だけでは配布終了と判定しない。元の URL と取得結果は調査記録に残す。型番と版の表示を確かめ、図の端子名と配置、端子の種類、インピーダンス、最大出力を現行の公式写真・仕様と照合する。機種の取り違えを除けない場合、裏付けが足りない場合、資料が食い違う場合は保留する。同じ版の転載は何件あっても根拠1件と数える。

`function:output` に `Field=Reprint` を1行追加し、転載先の名称とリンク、印刷ページ、見出し、図番号（`p. 9 — CD/TAPE OUTPUT / Fig. 2.10`）を残す。同日に転載先とは別のホストで確認した異なる現行公式資料2件以上（`Field=*`）を併記する。旧版で分かったことと現行機で未確認のことを分け、同じ日英の説明を各行に記入する。ビルドは転載の区分、ページと図番号、URL の区別と日付を検査する。資料の出所と内容は検証者が照合する。製品の観測値、回路の数量、通常仕様、価格の根拠に転載を使わない。

## Hardware Assumptions

サイトが決めた仮定を機種ごとに記録する。同じ `Brand`、`Model`、`Assumption` の重複は不可。製品資料の事実とは別に管理する。

|列|見出し|型|意味|
|---|---|---|---|
|A|`Brand`|text|ブランド名|
|B|`Model`|text|世代を含む機種名|
|C|`Assumption`|text|Lifetime Units / Tooling (USD) / Rate (cents/cm²) / Separate DSP / Case basis / DSP count / Headphone signals / Internal signals / `Circuit:<design>:<id>`|
|D|`Value`|数値または選択肢|順に正の整数、0以上の米ドル、0以上の米セント、Yes / No、Sheet / Comparison、DSP 個数は正の整数、信号数の仮定2種はいずれも Mono or stereo、回路数は下記の条件に従う|
|E|`Reason EN`|text|理由を英語で記録。必須|
|F|`Reason JA`|text|理由を日本語で記録。必須|

### 筐体費と専用 DSP

- `Case Material` と `Case Process` は外装本体について資料が明記する範囲だけを記入し、`device` の該当列ごとに出典を示す。フレームやつまみだけの情報を転記しない。3辺と[面積条件](hardware-cost.ja.md)を確認する。`Case basis` の `Sheet` は金属（Metal、Steel、Metal alloy、Aluminum、Aluminium）かつ工法が板金（Sheet metal）または不明の場合。工法不明なら板金の仮定を理由に書く。`Comparison` は材質・工法が両方不明なときに限り、小計に入れない。条件外ならこの行を省く。
- Hardware Parts の `Function` は `mix`。`Kind` は SHARC DSP、Audio DSP、Blackfin DSP、HDX DSP のいずれか。共用回路と区別する。同種の専用チップは1行にまとめる。確認した型番だけを `Part Number` に、確認した実装数だけを `Quantity` に記録する。比較用の型番は書かない。`part:<id>` に種類、型番、個数の各出典を付ける。同じ資料で全項目を確認した場合は `*` も使える。
- チップを確認できても実数を確認できない場合、`Quantity` は空欄とし、確認した項目にだけ列名を指定して出典を付ける。承認された仮定の個数は `DSP count` に入れる。個数を仮定する理由を日英で示す。実数との併記、共用部品、複数の専用 DSP 行は受け付けない。個数も仮定もなければ未算入。
- 従来の面積式を使うテストでは `Lifetime Units`、`Tooling (USD)`、`Rate (cents/cm²)` の3行をそろえる。部分入力や `Case basis` との併用は不可。従来の `Separate DSP` は Yes で1個を加える。専用 DSP の部品行や `DSP count` と併用しない。

### ヘッドホンの信号数が未確認の場合

アナログ出力が独立したヘッドホン端子1口だけのときに使う。機種、モニターの音源と経路、端子の使い方を確認する。通常仕様でもヘッドホン出力が1口で、メイン、ライン、RCA の各出力がないことを確認する。未確認の信号数は、この出力がモノラルかステレオかに限る。ほかの構成も考えられる場合や、費目の金額が1つでも変わる場合は保留する。

1. Hardware IO に `Role=Headphones`、`Domain=Analog`、`Routing=Independent`、`Sockets=1` を記入する。入出力の信号数と共用元は空欄にする。ほかの経路との端子の共用や、この出力からの分岐は認めない。Role、Interface、Domain、Sockets、Socket Group、Routing の根拠を個別に記す。この経路の根拠に `*` と `Output Channels` は使わない。
2. Hardware Stages の `dac` と `headphoneAmps` を各1行とし、この経路だけに結び付ける。数量と上限はどちらの行も空欄にし、根拠は `Path IDs` だけに付ける。ライン駆動回路が0本であることと、ほかの回路の根拠は別に記す。
3. Hardware Assumptions に `Headphone signals` を1行追加する。`Value` は `Mono or stereo` とし、理由を日英で記す。`Circuit:` の行とは併用しない。ヘッドホンアンプ1個分で D/A が1本と2本の場合を計算し、全費目の明細が一致するときだけ掲載する。製品仕様に信号数を補わない。[計算例](hardware-cost.ja.md#信号数と回路数)も参照する。

### 内部の信号数が未確認の場合

経路が分かっている独立した内蔵エフェクトの戻り1経路に限り、モノラルかステレオかが未確認でも試算できる。処理部への送りと戻り先を現行の公式資料で確かめる。外部リターン、分岐や共用がある経路、複数の経路で本数が不明な場合、ほかの本数もあり得る場合は対象外とする。

1. Hardware IO の `Role=Internal Out`、`Interface=Effect return`、`Domain=Analog`、`Sockets=0`、`Routing=Independent` に個別の根拠を付ける。入出力の本数、端子グループ、共用元は空欄にする。行全体を指す `*` は使わない。
2. 専用の `dac` 1行にこの経路だけを結び付け、ほかの回路には結び付けない。数量と上限を空欄にし、根拠は `Path IDs` だけに付ける。`Internal signals` を1行設け、`Value=Mono or stereo` と日英の理由を記入する。`Headphone signals` やこの回路の数量の上書きとは併用しない。
3. ほかの回路の `Circuit:` による別案を含め、**設計ごとに**ほかの D/A の合計へ1本と2本を加えて比較する。計算した範囲は観測値に書き込まない。本数によってチップの個数や費用の明細が一つでも変われば保留する。設計間の差額とは別に、本数の範囲と差額 $0.00 を表示する。

### 回路数を仮定する場合

1. 公式資料で端子、信号経路、切替条件を確かめる。`adc`、`dac`、`inputStages`、`lineDrivers`、`headphoneAmps` の構成に複数の説明が成り立つ場合に、承認済みの設計条件を使う。`mic` は下記の補助マイクの追加分に限る。主入力のマイクプリアンプ数、信号源、端子、機種の違いは仮定しない。台帳の通常仕様、部品数、価格には移さない。
2. Hardware Stages には `Kind` と `Path IDs` を残し、両方の数量欄を空欄にする。Hardware Evidence は `stage:<id>` の `Path IDs` のみを裏付ける。`*` と数量の根拠は使えない。変換回路の共用が不明なら `Possible` と相手を記録し、両方の経路名を同じ変換回路に結びつける。
3. Hardware Assumptions に `Circuit:base:<id>` と `Circuit:<別案名>:<id>` を記録する。`<id>` は同じ機種の Stage ID。別案名は英小文字・数字・ハイフンで付ける。`Value` は下記のマイク増幅とライン駆動の追加分を除き正の整数。各回路に基準案と少なくとも1つの異なる本数が必要。例えば `Circuit:base:adc` に9、`Circuit:shared:adc` に8を入れる。
4. 別案には変える回路だけを書き、省いた回路は基準案を引き継ぐ。同じ案の行は日英それぞれ同じ理由にする。複数行の変更は同時に適用する。案ごとに全経路と変換数の幅を再検査する。仮単価は計算側で管理し、ここには金額も差額も記入しない。

### 補助マイク

- メーカー資料で主入力のマイクプリアンプ数と各補助マイクの信号を確かめる。主入力の `Mic` はすべて、本数を確定した `mic` の行に1回ずつ記録する。各行の本数は、その行に結び付けた入力のチャンネル数の合計とする。全行の合計は1以上とし、先頭シートの `Mic Preamps` と一致させる。主入力の本数や端子の用途が不明なら保留する。
- ヘッドセット、外付けの通話用マイク、切替式の別マイクなど、外部からのモノラル入力ごとに `Aux Mic` の経路と端子群を分ける。1群につき物理端子は1個とし、兼用はヘッドホン出力に限る。`io:<id>` の根拠には行全体を示す `*` を使うか、`Role`、`Interface`、`Sockets`、`Socket Group`、`Input Channels`、`Routing` と、記入した場合の `Shared With` を個別に示す。独立した信号は `Independent` とする。`Switched` または `Exclusive` では、切替相手の主入力 `Mic` か内蔵マイク `Internal In` を `Shared With` に指定する。入力段を共用する場合も `inputStages` の行に経路を残す。
- 専用の増幅回路があるか不明な場合は、`extra` などの別の `mic` 行に各補助経路を1回ずつ結び付ける。根拠は上記の経路名だけを記す。`Circuit:base:extra` は0とする。別案で加えられるのは、結び付けたモノラル経路1本につき SSM2019 1個分まで。共用の条件を日英で説明する。0は増幅費の追加がないという意味で、補助信号を残し、実機の回路の有無は断定しない。
- 入力段や A/D の本数は、信号の流れに合う場合だけ別の行で変える。[Razer Audio Mixer](https://dl.razerzone.com/master-guides/RazerSynapse3/RAZERMIXERT2-00001318-en.pdf#page=21) は Mic Setup で背面と前面の入力を切り替える。[Chat](https://dl.razerzone.com/master-guides/RazerSynapse3/RAZERMIXERT2-00001318-en.pdf#page=17) はパソコンの再生チャンネルで、物理入力には数えない。

### 出力回路を仮定する場合

- 切替位置ごとに各出力に届く信号を確認する。同じ音声を個別の音量で鳴らす場合は、ステレオの各端子を別経路とし、2つ目から1つ目を参照する。両方を同じ `headphoneAmps` 行に結び付ける。アンプは独立したミックスごとに最低1組、最大で出力のステレオ組数までとする。音量も共通の場合の規則と、メーカーが明記したアンプの個数を優先する。
- `lineDrivers` の上限は対象経路の出力チャンネル数。確認済みの駆動回路は別の固定行にする。専用の駆動回路を省けるのは `Shared With` に共用元を記録した分岐だけ。経路に応じて `Shared`、`Parallel`、`Switched` を使う。`Possible` は変換回路の共用が不明で、変換回路の規則を満たす場合だけに使う。以下のミキサー出力を除き、すべての案で共用元に入力段、ライン駆動回路、ヘッドホンアンプのいずれかが1つ以上必要。一部だけ共用するときは対象チャンネルも説明する。
- メーカー公式のブロック図で送り端子までの接続を確認できる場合に限り、アナログミキサーの出力を `Send` の共用元にできる。異なるミックスごとに `Mixer Out` を1行作り、`Domain=Analog`、`Routing=Independent`、出力は1本以上、入力なし、共用元は空欄とする。この内部経路は D/A 変換を含むどの回路数にも加えず、ミキサー自体の費用は未算入とする。送りの `Shared With` に共用元を記入し、物理端子を残して `lineDrivers` の1行に結び付ける。各送りの本数は共用元以下とし、経路は `Shared`、`Parallel`、`Switched` のいずれかとする。
- 接続ごとに Hardware Evidence に図の出典を2行記録する。`io:<共用元>` の `Field=Role` と `io:<送り>` の `Field=Shared With` に、同じ URL、確認日、ページと信号名を含む資料内の位置を記す。`*` では代用できない。図の配線は目視で確認し、2行の参照先の一致は自動で検査する。図から分かるのは信号の供給元。駆動回路数が不明なら Hardware Assumptions に仮定を置き、回路の行には `Path IDs` だけの根拠を付ける。
- 例えば iRig の Amp Out は、専用回路を置かない基準案でも端子と FX の経路を残す。共用元はヘッドホンの再生経路とし、`Circuit:base:amp-driver` に0、`Circuit:buffer:amp-driver` に1を入れる。仮定した0には経路の根拠が必要で、他の駆動回路と併記できる。非該当を確認した0は Hardware Stages に経路なしで1行だけ記録する。不明な値はどちらの0にも置き換えない。

## 試算への接続

1. 経路から求めたマイクプリアンプ数、ライン出力数、ステレオのヘッドホン出力数を先頭シートと照合する。ライン出力は先頭シートのメイン出力とライン出力の合計に当たる。追加シートの経路や端子の合計と差がある場合は、共用・排他・並列を確認する。数の意味が違う欄を足さない。
2. 資料から集めた値は5シートに記録し、このサイトで決めた仮定は Hardware Assumptions に分ける。比較部品の数、面積、費用、比率、表示順はビルド時に計算する。比較単価の出典と確認日は各明細と[試算方法](hardware-cost.ja.md)に示す。
3. 変更後は計算例の4機種と変更した全機種で両モードの明細・小計を確認する。別案があれば仮単価の変更・初期化の前後で差額を照合する。根拠のない個別機能は未算入とする。仮単価の変更はブラウザ内で完結し、台帳には戻さない。

追加6シートに登録のない製品では、通常の製品詳細を表示する。推定欄へのリンク、グラフ、費用の表、計算用ファイルは付けない。データがなくても6シートの見出しは残す。シートの欠落、参照先のない行、説明のない寸法の欠落、経路の循環、必要な資料の欠落などがあればビルドを止める。電圧などの任意項目は空欄でよい。端子数の空欄を0として集計しない。

記入済みの行は確認できた機能と部品に限る。資料のリンクは `Source URL` セルのリンク先を読む。Hardware IO、Hardware Stages、Hardware Assumptions の入力規則は2〜5000行目、ほかの入力規則は2〜500行目に設定する。範囲を超える前に規則も広げる。
