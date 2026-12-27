# INCREMENTAL WORLD

GitHub Pages `/Stick_Battle/incremental/`。タイトルの次の「ワールドセレクト」の「04 INCREMENTAL WORLD」から開く独立ページ（STICK CASINO と同じ扱い）。ビルド不要の素のHTML/JS/CSSで、`index.html` の生成対象には入らない。

| ファイル | 役割 |
|---|---|
| `incremental/index.html` | ページ本体（ハブとゲーム表示の枠） |
| `incremental/iw.css` | 全ゲーム共通＋各ゲームのスタイル |
| `incremental/core.js` | `IW`：数字の表示（万・億・兆…）、端末内保存、ゲームの登録 |
| `incremental/hub.js` | ゲーム一覧。`#dojo` のようにURLの#でゲームを開く |
| `incremental/dojo.js` | 01 STICK DOJO |

保存はブラウザの localStorage（`iw.<ゲームID>.v1`）だけ。オンライン保存やランキングはまだない。

## ゲームの増やし方
1. `incremental/<id>.js` を作る。計算部分は画面に依存しないオブジェクトに分け（例：`DojoSim`）、テストから呼べるようにする。
2. 画面部分で `IW.register({id,no,title,kicker,color,art,desc,status:'play',summary(),mount(el,{onBack}),unmount()})` を呼ぶ。`mount` で `el` の中身を作り、`unmount` でタイマーを止めて保存する。
3. `index.html` に `hub.js` より前で `<script src="<id>.js?v=…">` を追加する。
4. `hub.js` の `SOON` に同じIDがあれば消す（登録済みなら自動で一覧から外れるので、消し忘れても二重には出ない）。
5. `tests/incremental-world.test.mjs` に計算のテストを足す。

## 01 STICK DOJO
- サンドバッグをタップして「気」を貯める。施設8種（弟子→木人→師範→滝行場→修行の山→天下一道場→時の修練場→神域）が毎秒の気を生む。値段は1つ買うごとに1.15倍。×1／×10／MAX でまとめ買い。
- 強化：拳（タップ2倍×6）、気の流れ（タップに毎秒の1%を加算×3）、各施設の強化Ⅰ〜Ⅴ（1/5/25/50/100軒で解放、生産2倍）。
- 気の玉：60〜120秒ごとに10秒だけ出現。半分の確率で「気合」（30秒すべて7倍）、半分で毎秒5分ぶんの気。
- 免許皆伝（転生）：段位 = ⌊∛(累計の気 ÷ 100万)⌋。段位1つにつき全生産+10%。気・施設・強化はリセット、累計と段位は残る。
- 留守中：閉じていた時間（最大8時間）の50%ぶんを、次に開いたときに受け取る（1分未満は対象外）。開いたまま別タブにしていた時間は100%進む。
- 5秒ごと・タブを隠したとき・ページを閉じるときに自動保存。
