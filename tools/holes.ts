/** 階段の点検: node tools/holes.ts [穴の画像の置き場所]（約 1 分）
 *  1) 何もない所を桃色に塗り、上りながら四方を見る。桃色が見えたら、船の裏側が見える穴
 *  2) 階段をでたらめに歩き回り、階段の外へ抜けないか */
import { chromium } from 'playwright-core';
const out = process.argv[2]; const b = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 480, height: 270 } }); await p.goto('http://localhost:5184/'); await p.waitForFunction(() => !!(window as any).game, null, { timeout: 60000 }); await p.waitForTimeout(1500);
await p.evaluate(() => {
  const g = (window as any).game, d = g.d; d.sound.start = () => {}; g.s.step = 0; g.begin(); g.timers = []; g.hide = null; g.busy = false; g.crewOpen = true; d.world.doors.crew = null; d.ui.fade(0, 0); d.ui.hud(false); d.engine.stopRenderLoop(); d.scene.clearColor.set(1, 0, 1, 1); const up = d.sea.update.bind(d.sea); d.sea.update = (...a: any[]) => { a[5] = false; up(...a); };
  for (const m of d.scene.meshes) if (m.name.endsWith('|glass')) { m.material.needAlphaBlending = () => false; m.material.needAlphaTesting = () => false; } // 窓の外は穴に数えない
  const cv = document.createElement('canvas'); cv.width = 240; cv.height = 135; const cx = cv.getContext('2d', { willReadFrequently: true })!;
  (window as any).look = (x: number, y: number, z: number, yaw: number, pitch: number): number => { g.pos.set(x, y, z); g.yaw = yaw / 57.3; g.pitch = pitch; g.keys.clear(); d.engine.beginFrame(); d.scene.render(); d.engine.endFrame(); cx.drawImage(d.canvas, 0, 0, 240, 135); const q = cx.getImageData(0, 0, 240, 135).data; let n = 0; for (let i = 0; i < q.length; i += 4) if (q[i] > 110 && q[i + 2] > 110 && q[i + 1] < q[i] * 0.35) n++; return n; };
});
const look = (x: number, y: number, z: number, yaw: number, pitch: number): Promise<number> => p.evaluate((a) => (window as any).look(...a), [x, y, z, yaw, pitch]);
const self = await look(0, 3.2, 20, 0, -1.2); console.log('道具の自己確認（甲板で空を見る。0 なら測れていない）:', self); if (!self) process.exit(1);
let bad = 0, seen = 0;
for (const [name, x, z0, z1, y0] of [['三階-四階', -2.7, 8.4, 14.7, 0], ['機関室-三階', 0, -20.5, -11.5, -4.2]] as const) for (let i = 0; i <= 14; i++) for (const dx of [-0.6, 0, 0.6]) {
  const z = z0 + ((z1 - z0) * i) / 14, y = await p.evaluate(([x, z0, z, y]) => { const w = (window as any).game.d.world; let q = y; for (let k = 0; k <= 300; k++) { const f = w.floor(x, z0 + ((z - z0) * k) / 300, q); if (!f) return null; q = f.y; } return q; }, [x + dx, z0, z, y0]); if (y === null) { bad++; console.log(`${name} z=${z.toFixed(1)} 床なし`); continue; }
  for (let yaw = 0; yaw < 360; yaw += 45) for (const pitch of [-0.8, 0, 0.8]) { seen++; const n = await look(x + dx, y, z, yaw, pitch); if (n > (y > 2.5 ? 40 : 0)) { /* 上りきると、甲板への出入口が小さく見える */ bad++; console.log(`${name} 横${dx} 高さ${y.toFixed(1)} z=${z.toFixed(1)} 向き${yaw} 上下${pitch}: ${((n / 324)).toFixed(2)}%`); if (out) await p.screenshot({ path: `${out}/${name}-${i}-${dx}-${yaw}-${pitch}.png` }); } }
}
console.log(`見た向き ${seen}、穴 ${bad}`);
console.log(await p.evaluate(() => {
  const g = (window as any).game, w = g.d.world, r: string[] = []; const V = g.pos.constructor;
  for (const [n, x, z, y, x0, x1, za, zb, ya, yb] of [['三階-四階', -2.7, 11.5, 1.47, -3.55, -1.85, 9, 14.4, 0, 3.2], ['機関室-三階', 0, -15.7, -2.1, -0.95, 0.95, -19.1, -12, -4.2, 0], ['船橋の外階段', 8.8, 4.7, 4.77, 8.3, 9.3, 1.8, 7.7, 3.2, 6.4]] as const) { let out = 0, top = 0, bot = 0; const q = new V(x, y, z);
    for (let k = 0; k < 4000; k++) { const a = Math.random() * 6.283; for (let i = 0; i < 25; i++) { w.slide(q, Math.sin(a) * 0.19, Math.cos(a) * 0.19, 0.24); const mid = q.y > ya + 0.05 && q.y < yb - 0.05; if (!w.floor(q.x, q.z, q.y) || (mid && (q.x < x0 || q.x > x1 || q.z < za || q.z > zb))) { out++; q.set(x, y, z); break; } if (!mid) { if (q.y > ya + 1) top++; else bot++; q.set(x, y, z); break; } } } r.push(`${n}: 4000 回の歩き、上に着いた ${top}、下に着いた ${bot}、外へ抜けた ${out}`); }
  return r.join('\n'); }));
await b.close();
