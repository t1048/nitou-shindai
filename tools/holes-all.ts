/** 船全体の穴の点検: node tools/holes-all.ts 画像の置き場所（約 20 秒）
 *  歩ける道すべてで四方を見る。三階と機関室は外への口がないので 0 が合格。
 *  ロビー・食堂・船橋は出入口から空が見えるので、画像で見分ける */
import { chromium } from 'playwright-core';
const out = process.argv[2]; if (!out) throw new Error('画像の置き場所を指定する'); const b = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const K = 3; const res = await Promise.all([...Array(K).keys()].map(async (part) => {
  const p = await b.newPage({ viewport: { width: 480, height: 270 } }); await p.goto('http://localhost:5184/'); await p.waitForFunction(() => !!(window as any).game, null, { timeout: 60000 }); await p.waitForTimeout(1500);
  const pts: any[] = await p.evaluate(() => {
    const w = window as any, g = w.game, d = g.d; d.sound.start = () => {}; g.s.step = 0; g.begin(); g.timers = []; g.hide = null; g.busy = false; g.crewOpen = true; d.world.doors.crew = null; d.ui.fade(0, 0); d.ui.hud(false); d.engine.stopRenderLoop(); d.scene.clearColor.set(1, 0, 1, 1); const up = d.sea.update.bind(d.sea); d.sea.update = (...a: any[]) => { a[5] = false; up(...a); };
    for (const m of d.scene.meshes) if (m.name.endsWith('|glass')) { m.material.needAlphaBlending = () => false; m.material.needAlphaTesting = () => false; }
    const cv = document.createElement('canvas'); cv.width = 240; cv.height = 135; const cx = cv.getContext('2d', { willReadFrequently: true })!;
    w.look = (x: number, y: number, z: number, yaw: number, pitch: number) => { g.pos.set(x, y, z); g.yaw = yaw / 57.3; g.pitch = pitch; d.engine.beginFrame(); d.scene.render(); d.engine.endFrame(); cx.drawImage(d.canvas, 0, 0, 240, 135); const q = cx.getImageData(0, 0, 240, 135).data; let n = 0; for (let i = 0; i < q.length; i += 4) if (q[i] > 110 && q[i + 2] > 110 && q[i + 1] < q[i] * 0.35) n++; return n; };
    const ns = d.ship.nodes, r: any[] = []; ns.forEach((a: any, i: number) => a.to.forEach((j: number) => { if (j < i) return; const c = ns[j], L = Math.hypot(c.p.x - a.p.x, c.p.z - a.p.z), n = Math.max(1, Math.ceil(L / 1.6)); let y = a.p.y; for (let k = 0; k < n; k++) { const t = k / n, x = a.p.x + (c.p.x - a.p.x) * t, z = a.p.z + (c.p.z - a.p.z) * t; for (let q = 0; q <= 40; q++) { const f = d.world.floor(a.p.x + (c.p.x - a.p.x) * t * q / 40, a.p.z + (c.p.z - a.p.z) * t * q / 40, q ? y : a.p.y); if (f) y = f.y; } const f = d.world.floor(x, z, y); r.push([`${a.name}-${c.name}@${k}`, x, y, z, f?.zone.area ?? '床なし']); } })); return r;
  });
  // 描画の準備が終わるまで待つ。閉じた通路で桃色が 0 になってから測り始める
  let warm = 0; for (; warm < 40 && (await p.evaluate(() => (window as any).look(0, 0, -5, 0, 0))) > 0; warm++) await p.waitForTimeout(250); if (warm === 40) throw new Error('描画の準備が終わらない');
  const log: string[] = []; let seen = 0;
  for (let i = part; i < pts.length; i += K) { const [n, x, y, z, area] = pts[i]; const hit = await p.evaluate(([x, y, z]) => { const r: any[] = []; for (let yaw = 0; yaw < 360; yaw += 60) for (const pi of [-0.8, 0, 0.8]) { const n = (window as any).look(x, y, z, yaw, pi); if (n > 0) r.push([yaw, pi, n]); } return r; }, [x, y, z]); seen += 18;
    if (hit.length && area !== 'deck') { log.push(`${area} ${n} (${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(1)}) ${hit.map((h) => h.join('/')).join(' ')}`); const m = hit.sort((a, c) => c[2] - a[2])[0]; await p.evaluate((a) => (window as any).look(...a), [x, y, z, m[0], m[1]]); await p.screenshot({ path: `${out}/${area}-${n.replace('@', '_')}.png` }); }
    else if (area === 'deck' && /^(x0-b0|b0-b1|b1-b2)/.test(n)) for (const yaw of [0, 180]) { await p.evaluate((a) => (window as any).look(...a), [x, y, z, yaw, 0.2]); await p.screenshot({ path: `${out}/deck-${n.replace('@', '_')}-${yaw}.png` }); } }
  await p.close(); return { log, seen };
}));
console.log('見た向き', res.reduce((a, r) => a + r.seen, 0)); const all = res.flatMap((r) => r.log).sort(), bad = all.filter((l) => /^(cabin|engine|床なし)/.test(l) && !l.includes('st0-st1@3')); /* 階段の上端は、ロビーの出入口が見える */
console.log(all.join('\n')); console.log(`三階・機関室の穴 ${bad.length}\n${bad.join('\n')}`); await b.close();
