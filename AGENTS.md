# 作業の手引き

読む順: `README.md` → `docs/spec.md` → `docs/design/ship-and-passenger.md`。

- 技術: Babylon.js 9（`@babylonjs/core` を深いパスで読み込む）、TypeScript 7、Vite 8。画面は素の DOM。外部の素材は使わない。
- コマンドは README の「開発」。開発サーバーは 5184 番。開発中だけ `window.game` で中を見られる。
- ブランチは `develop` から `t1048/<名>`。`main` へ直接コミットしない。公開リポジトリだが、`develop` への push は許可済み（2026-12-29）。`main` へは PR で入れ、マージはディレクターが行う。マージすると公開ページが更新される。
- 座標: +z が船首、+x が右舷。向き `yaw` は `(sin, 0, cos)`。高さは機関室 -4.2／寝台 0／ロビー 3.2／船橋 6.4。
- 床は `zone()`、壁は `solid: true` か `kit.block()`、乗客の道は `N()` と `L()`。**どれかを変えたら `node tools/shots.ts` で経路の問題が 0 か見る。** 階段や階のつなぎ目を変えたら `node tools/holes.ts` で穴が 0 か見る（画像 1 枚では見落とす）。
- 隠れ場所は `hide()`。`front`（乗客が立つ所）と `peek`（覗く目の位置）を必ず決める。見つかるのは `pax.searching` の間だけにする。
- 部屋や道を足すときは `docs/design/routes.md` の決まりに従い、`node tools/routes.ts` で逃げ切れない場面が 0 か見る。物入れは `locker()`、簡易寝台は `cot()`。
- 主人公の反応は `once()` で初回だけ言わせる。異変の場面を足したら、必ず反応も足す。
- 灯りは起動時に頂点へ焼き込む。動く物は `mover()`（焼き込まれず、置き場所の明るさを使う）。
- 音は 2 系統。`ship` は静けさで消える音、`near` は消えない音（乗客の足音、自分の動作）。新しい音は必ずどちらかを選ぶ。
- 進行の段階は `src/game/game.ts` の先頭の説明。段階を足したら `applyStep()` の目的の文も足す。
