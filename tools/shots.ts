/** 画面の確認。開発サーバーを動かしてから: node tools/shots.ts [名前の一部]
 *  各場所を撮り（docs/screenshots/）、経路が歩けるかも調べる */
import { chromium, type Page } from 'playwright-core';
const url = 'http://localhost:5184/', out = 'docs/screenshots/', only = process.argv[2] ?? '';
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const errors = new Set<string>();
async function open(): Promise<Page> {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  p.on('pageerror', (e) => errors.add(e.message)); p.on('console', (m) => { if (m.type() === 'error') errors.add(m.text().slice(0, 600)); });
  await p.goto(url); await p.waitForFunction(() => !!(window as any).game, null, { timeout: 60000 }); await p.waitForTimeout(1500); return p;
}
// 名前, 段階, x, y, z, 向き(度), 上下, 乗客 [x,y,z,向き] か null, 寝台などに入る ID
type V = [string, number, number, number, number, number, number, number[]?, string?];
const VIEWS: V[] = [
  ['02-berth', 0, 0, 0, 0, -75, 0.1, undefined, 'mine'], ['03-corridor', 0, 0, 0, -9, 0, 0.02], ['04-bay', 0, 0.3, 0, 0.5, 90, 0.1], ['05-stairhall', 0, 0.2, 0, 8.4, -25, -0.1], ['06-wash', 0, 2, 0, 11.2, 60, 0.15],
  ['07-lobby', 0, -0.4, 3.2, 14.6, 170, 0.08], ['08-vending', 0, 3.6, 3.2, 1.0, 40, 0.05], ['09-lobby-info', 0, 1, 3.2, 1, -70, 0.05], ['10-game', 0, -4.4, 3.2, 8.6, -30, 0.05], ['11-dining', 0, 3.9, 3.2, -3.6, 180, 0.08],
  ['12-cabin', 0, -1.9, 3.2, -13.8, 225, 0.12], ['13-cabincloset', 0, -5, 3.2, -10.6, 75, 0.05], ['14-closet-in', 4, 0, 0, 0, 999, 0, [-3.6, 3.2, -15.1, 90], 'closet0'], ['15-prom', 0, 8, 3.2, -16, 4, 0], ['16-foredeck', 0, 2.4, 3.2, 17, 0, 0.05],
  ['17-foredeck-back', 0, 1.6, 3.2, 33, 190, -0.05], ['18-winch', 0, 2.2, 3.2, 21.5, 40, 0.1], ['19-bridge', 0, -0.6, 6.4, 11, 25, 0.08], ['20-bridge-stairs', 0, 7.8, 3.2, 0, 15, -0.2], ['21-engine', 0, 0, -4.2, -19.8, 180, 0], ['22-engine2', 0, -4.8, -4.2, -34, 20, 0.05], ['23-aux', 4, -1.6, -4.2, -33, 180, 0.1],
  ['24-pax-lobby', 1, 4.7, 3.2, 4, 188, 0, [3.9, 3.2, -4, 180]], ['25-pax-near', 4, 0, 0, -4, 0, 0, [0, 0, -1.6, 180]], ['26-red', 6, -0.4, 3.2, 14.6, 170, 0.05, [2, 3.2, 8, 0]], ['27-red-corridor', 6, 0, 0, 7, 180, 0], ['28-dawn', 8, 0.8, 3.2, 27.5, 4, 0, [0, 3.2, 31.8, 0]], ['29-dawn-lobby', 8, 3.5, 3.2, 0, 60, 0],
];
async function views(list: V[]): Promise<void> {
  const p = await open();
  for (const [n, step, x, y, z, yaw, pitch, pax, hide] of list) {
    await p.evaluate(([step, x, y, z, yaw, pitch, pax, hide]) => { const g = (window as any).game; g.d.ui.close(); g.d.sound.start = () => {}; g.s.step = step; g.begin(); g.s.step = step; g.applyStep(); g.timers = []; g.d.ui.clearSay(); g.d.ui.hud(true); g.d.ui.fade(0, 0); g.busy = false; g.hushForce = 0; g.d.pax.off(); g.hide = null; g.pos.set(x, y, z); if (hide) { const h = g.d.ship.hides.find((q: any) => q.id === hide || (hide === 'mine' && q.mine)); g.hide = h; h.open = h.want = 0; if (yaw === 999) yaw = h.yaw * 57.3; } g.yaw = (yaw as number) / 57.3; g.pitch = pitch; if (pax) { const v = g.pos.clone(); v.set(pax[0], pax[1], pax[2]); g.d.pax.place(v, pax[3] / 57.3, 'stand'); } }, [step, x, y, z, yaw, pitch, pax ?? null, hide ?? null] as any);
    await p.waitForTimeout(700); await p.screenshot({ path: `${out}${n}.png` });
  }
  await p.close();
}
async function title(): Promise<void> { const p = await open(); await p.screenshot({ path: `${out}01-title.png` }); console.log(await p.evaluate(() => { const g = (window as any).game, e = g.d.engine; return `fps ${e.getFps().toFixed(0)} / ${e.getGlInfo().renderer} / 頂点 ${g.d.scene.getTotalVertices()}`; })); await p.close(); }
/** すべての経路の線を、人の太さで両方向に歩けるか */
async function nav(): Promise<void> {
  const p = await open();
  console.log(await p.evaluate(() => { const g = (window as any).game, w = g.d.world, ns = g.d.ship.nodes, bad: string[] = []; g.crewOpen = true; w.doors.crew = null; let n = 0;
    ns.forEach((a: any) => a.to.forEach((j: number) => { const b = ns[j]; n++; const q = a.p.clone(); if (!w.floor(q.x, q.z, q.y)) bad.push(`床なし ${a.name}`); for (let i = 0; i < 900; i++) { const dx = b.p.x - q.x, dz = b.p.z - q.z, l = Math.hypot(dx, dz); if (l < 0.15) break; w.slide(q, (dx / l) * 0.06, (dz / l) * 0.06, 0.24); } if (Math.hypot(b.p.x - q.x, b.p.z - q.z) > 0.3 || Math.abs(b.p.y - q.y) > 0.3) bad.push(`${a.name}→${b.name} で停止 (${q.x.toFixed(1)}, ${q.y.toFixed(1)}, ${q.z.toFixed(1)})`); }));
    for (const h of g.d.ship.hides) { const q = h.exit.clone(); if (!w.floor(q.x, q.z, q.y)) bad.push(`出口の床なし ${h.id}`); const x = q.x; w.slide(q, 0.1, 0, 0.24); w.slide(q, -0.1, 0, 0.24); if (Math.abs(q.x - x) > 0.05) bad.push(`出口が狭い ${h.id}`); }
    for (const u of g.uses) { let ok = false; for (let a = 0; a < 6.3 && !ok; a += 0.4) for (const r of [0.6, 1, 1.4, 1.7]) { const x = u.p.x + Math.cos(a) * r, z = u.p.z + Math.sin(a) * r; for (const y of [-4.2, 0, 3.2, 6.4]) { const f = w.floor(x, z, y); if (f && !w.hit(x, f.y, z, 0.24) && Math.hypot(x - u.p.x, z - u.p.z, f.y + 1.58 - u.p.y) < (u.r ?? 1.9)) ok = true; } } if (!ok) bad.push(`届かない ${u.p}`); }
    return `経路 ${n} 本、問題 ${bad.length}\n${bad.join('\n')}`; })); await p.close();
}
const list = VIEWS.filter((v) => v[0].includes(only)); const q = Math.ceil(list.length / 4);
await Promise.all([title(), nav(), ...[0, 1, 2, 3].map((i) => list.slice(i * q, (i + 1) * q)).filter((l) => l.length).map(views)]);
console.log('エラー', errors.size, [...errors].slice(0, 6)); await browser.close();
