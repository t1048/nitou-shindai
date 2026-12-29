# 二等寝台

年の瀬の夜行フェリーを一人称で歩く、ブラウザのホラーゲーム（試作 0.1）。

**▶ [インストール不要・ブラウザで遊ぶ](https://t1048.github.io/nitou-shindai/)**

[![蛍光灯の並ぶ二等寝台の通路に、濡れた髪で顔の見えない、橙色の救命胴衣の人影が立っている](docs/images/corridor.webp)](https://t1048.github.io/nitou-shindai/)

午前二時十七分、目が覚める。床の下で、機関が低く鳴っている。
船の音がしているうちは、大丈夫。**音が消えたら、近くにいる。**

<table>
  <tr>
    <td width="50%"><img src="docs/images/lobby.webp" alt="明るく誰もいないロビーの奥、食堂の入口に人影が立っている"></td>
    <td width="50%"><img src="docs/images/closet.webp" alt="クローゼットの羽板の隙間から、部屋に立つ人影が見える"></td>
  </tr>
  <tr>
    <td align="center"><sub><b>明るいのに、誰もいない</b><br>食堂の入口に、立っている</sub></td>
    <td align="center"><sub><b>隠れて、息を止める</b><br>羽板の向こうから覗き込まれる</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/berth.webp" alt="カーテンを閉めた二段寝台の中。壁に船内案内図が貼ってある"></td>
    <td width="50%"><img src="docs/images/deck.webp" alt="夜の前部甲板。係船機とマストの向こうに船橋の灯りが見える"></td>
  </tr>
  <tr>
    <td align="center"><sub><b>カーテンの中が、いちばん安全</b><br>隙間から外を覗ける</sub></td>
    <td align="center"><sub><b>夜の甲板</b><br>汽笛を鳴らしに、船橋へ</sub></td>
  </tr>
</table>

## 遊び方

パソコンのブラウザで、キーボードとマウス、またはコントローラーで遊ぶ（スマートフォンの操作には対応していない）。ヘッドホン推奨。20〜30 分ほどを想定（実際の長さは未計測）。結末は 2 つ。捕まっても、その場面からやり直せる。

| 操作 | キーボード | コントローラー |
|---|---|---|
| 歩く／走る | WASD／Shift | 左スティック／RT・B・L3 |
| 見回す | マウス | 右スティック |
| 調べる・開け閉め・握る | E（左クリック） | A |
| カーテンの隙間を覗く（押している間） | Q（右クリック） | LB |
| 息を止める（クローゼット・物入れ） | Space | RB |
| 笛を吹く（条件つき） | R | Y |
| ライト | F | X |
| 案内図／一時停止 | M／Esc | 表示／メニュー |

進み具合は、使っているブラウザに自動で保存される。船酔いしやすい人は、設定で「船の揺れ」を 0 にできる。

## 支援

気に入っていただけたら、Ko-fi から制作を応援していただけるとうれしいです。

[![Support on Ko-fi](https://img.shields.io/badge/Support%20on%20Ko--fi-FF5E5B?style=for-the-badge&logo=kofi&logoColor=white)](https://ko-fi.com/t1048)

## ライセンス

[MIT](LICENSE)。同梱して公開している Babylon.js は Apache-2.0。

## 開発

Babylon.js（Apache-2.0）と TypeScript。素材の絵と音は、すべてプログラムで作っている。

```
npm install
npm run dev    # http://localhost:5184/
```

- `npm run build`: 型検査とビルド
- 公開: `main` に入ると GitHub Actions が GitHub Pages へ公開する（`.github/workflows/deploy-pages.yml`）
- `node tools/run-through.ts`: 始めから 2 つの結末まで進むか、乗客が追えるか（開発サーバーと Edge が要る。約 10 秒）
- `node tools/shots.ts [名前の一部]`: 各場所の撮影と、経路が歩けるかの確認（約 1 分）
- `node tools/holes.ts`: 階段の点検（船の裏側が見える穴、階段の外へ抜けないか）
- `node tools/holes-all.ts 画像の置き場所`: 船全体の穴の点検
- `node tools/routes.ts`: 動線の点検（行き止まり、全地点で追われて逃げ切れるか）
- `node tools/fps.ts`: 描画の速さ

構成: `src/world`（船・灯り・海）、`src/game`（進行・乗客・文章）、`src/audio.ts`（音の合成）、`src/ui.ts`（画面）、`tools`（確認）。

文書: [仕様書](docs/spec.md)／[設計](docs/design/ship-and-passenger.md)／[確認結果](docs/test-report.md)／[決定ログ](docs/pm/decisions.md)／[作業の手引き](AGENTS.md)

状態: 試作 0.1。公開先は https://t1048.github.io/nitou-shindai/ 。
