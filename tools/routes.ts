/** 動線の点検: node tools/routes.ts（約 1 分）
 *  1) 行き止まりに隠れ場所があるか  2) 全地点で 6 m 後ろから追わせ、反対側の隠れ場所まで走って逃げ切れるか */
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const K = 5; const res = await Promise.all([...Array(K).keys()].map(async (part) => {
  const p = await b.newPage({ viewport: { width: 320, height: 180 } }); p.on('pageerror', (e) => console.log(e.message)); await p.goto('http://localhost:5184/'); await p.waitForFunction(() => !!(window as any).game, null, { timeout: 60000 });
  const r = await p.evaluate(([part, K]) => {
    const g = (window as any).game, d = g.d, w = d.world, ns = d.ship.nodes, V = g.pos.constructor; d.engine.stopRenderLoop(); g.render = () => {}; g.crewOpen = true;
    const D = (a: any, c: any): number => Math.hypot(a.x - c.x, a.y - c.y, a.z - c.z); const n = ns.length, li = ns.findIndex((q: any) => q.name === 'ep'), up = ns.findIndex((q: any) => q.name === 'a6');
    // 隠れ場所と、いちばん近い見通しのある点
    const hs = d.ship.hides.map((h: any) => { let bi = -1, bd = 1e9; ns.forEach((q: any, i: number) => { if (Math.abs(q.p.y - h.exit.y) > 0.5 || w.wallBetween(q.p, h.exit)) return; const k = D(q.p, h.exit); if (k < bd) { bd = k; bi = i; } }); return { h, i: bi, d: bd }; });
    const dead = ns.filter((q: any, i: number) => q.to.length === 1 && !hs.some((h: any) => h.i === i)).map((q: any) => q.name);
    const low = d.ship.spot.climbLow, high = d.ship.spot.climbUp;
    /** s から、点 ban を通らずに行ける最も近い隠れ場所 */
    const plan = (s: number, ban: number): any => { const ds = ns.map(() => 1e9), pv = ns.map(() => -1), done = ns.map(() => false); ds[s] = 0; for (;;) { let u = -1; for (let i = 0; i < n; i++) if (!done[i] && ds[i] < 1e9 && (u < 0 || ds[i] < ds[u])) u = i; if (u < 0) break; done[u] = true; const nb: [number, number][] = ns[u].to.map((v: number) => [v, D(ns[u].p, ns[v].p)]); if (u === li) nb.push([up, D(ns[li].p, low) + 13 + D(high, ns[up].p)]); for (const [v, k] of nb) if (v !== ban && ds[u] + k < ds[v]) { ds[v] = ds[u] + k; pv[v] = u; } }
      return hs.filter((h: any) => h.i >= 0 && ds[h.i] < 1e9).map((h: any) => { const path: number[] = []; for (let i = h.i; i >= 0; i = pv[i]) path.unshift(i); return { len: ds[h.i] + h.d, h: h.h, path }; }).sort((x: any, y: any) => x.len - y.len); };
    const out: any[] = []; let id = 0;
    ns.forEach((a: any, i: number) => a.to.forEach((j: number) => { if (id++ % K !== part) return; const pls = plan(i, j).slice(0, 4); const name = `${a.name}（${ns[j].name} の側から来る）`; if (!pls.length) { out.push({ name, ok: false, len: 999, why: '逃げ道がない' }); return; }
      // 乗客は、来る側へ 6 m 戻った所から
      let q = a.p.clone(), left = 6, c = i, nx = j; for (let k = 0; k < 9 && left > 0; k++) { const L = D(ns[c].p, ns[nx].p); if (L >= left) { q = V.Lerp(ns[c].p, ns[nx].p, left / L); left = 0; } else { left -= L; q = ns[nx].p.clone(); const o = ns[nx].to.find((v: number) => v !== c); if (o === undefined) break; c = nx; nx = o; } }
      const fy = w.floor(q.x, q.z, q.y); if (fy) q.y = fy.y; if (D(q, a.p) < 3) return; // 6 m 戻る余地がない所
      let last: any = null; for (const pl of pls) { g.s = { step: 4, keeps: [], fuse: false, aux: false, comp: false, caught: 0 }; g.begin(); g.crewOpen = true; w.doors.crew = null; g.timers = []; g.hide = null; g.busy = false; g.pos.copyFrom(a.p); g.stamina = 1; d.pax.place(q, Math.atan2(a.p.x - q.x, a.p.z - q.z), 'chase'); d.pax.lastSeen = 0; d.pax.sight = 0; d.pax.lastPos.copyFrom(a.p);
      const way: any[] = []; pl.path.forEach((v: number, k: number) => { if (k && v === up && pl.path[k - 1] === li) way.push({ p: low, climb: true }, { p: high }); way.push({ p: ns[v].p }); }); way.push({ p: pl.h.exit }); let t = 0, st = ''; g.keys.clear();
      for (; t < 90 && way.length; t += 0.05) { const m = way[0], l = Math.hypot(m.p.x - g.pos.x, m.p.z - g.pos.z); if (g.climb) { g.frame(0.05); continue; } if (l < 0.3) { way.shift(); if (m.climb) g.startClimb(true); continue; } g.yaw = Math.atan2(m.p.x - g.pos.x, m.p.z - g.pos.z); g.keys.add('KeyW'); g.keys.add('ShiftLeft'); g.frame(0.05); if (g.s.caught) break; }
      g.keys.clear(); if (g.s.caught) st = '走る途中で捕まる'; else if (way.length) st = `着けない (${g.pos.x.toFixed(1)},${g.pos.y.toFixed(1)},${g.pos.z.toFixed(1)})`; else { g.enter(pl.h); for (let k = 0; k < 500 && !['leave', 'wander'].includes(d.pax.mode); k++) { if (d.pax.mode === 'wait' && ['stop', 'look'].includes(d.pax.phase)) g.keys.add('Space'); else g.keys.delete('Space'); g.frame(0.05); if (g.s.caught) { st = '隠れた後に捕まる'; break; } } }
      last = { name, ok: !st, len: pl.len, why: st || `${pl.h.id}` }; if (!st) break; } out.push(last); }));
    // 汽笛の後: 操舵室から自分の寝台まで走りきれるか
    let hunt = ''; if (part === 0) { const mine = d.ship.hides.find((h: any) => h.mine), pl = plan(ns.findIndex((q: any) => q.name === 'b3'), ns.findIndex((q: any) => q.name === 'b4')).find((q: any) => q.h === mine); g.s = { step: 6, keeps: [], fuse: false, aux: true, comp: true, caught: 0 }; g.begin(); const way = [...pl.path.map((v: number) => ns[v].p), mine.exit]; g.keys.clear(); let t = 0, close = 99; for (; t < 120 && way.length && !g.s.caught; t += 0.05) { const m = way[0], l = Math.hypot(m.x - g.pos.x, m.z - g.pos.z); if (l < 0.3) { way.shift(); continue; } g.yaw = Math.atan2(m.x - g.pos.x, m.z - g.pos.z); g.keys.add('KeyW'); g.keys.add('ShiftLeft'); g.frame(0.05); if (t > 4) close = Math.min(close, D(g.pos, d.pax.pos)); } hunt = `${g.s.caught ? '不合格 捕まる' : way.length ? '不合格 着けない' : '合格'} ${t.toFixed(0)} 秒、${pl.len.toFixed(0)} m、最も近づかれた距離 ${close.toFixed(1)} m`; } return { out, hunt, dead, hides: hs.length, lost: hs.filter((h: any) => h.i < 0).map((h: any) => h.h.id) };
  }, [part, K]); await p.close(); return r;
}));
const all = res.flatMap((r) => r.out).sort((a, c) => c.len - a.len), bad = all.filter((q) => !q.ok);
console.log(`隠れ場所 ${res[0].hides}（道から見えない: ${res[0].lost.join() || 'なし'}）\n隠れ場所のない行き止まり: ${res[0].dead.join() || 'なし'}\n追われる場面 ${all.length}、逃げ切れない ${bad.length}`); for (const q of bad) console.log(`  ${q.name} ${q.len.toFixed(0)} m ${q.why}`);
console.log('汽笛の後、操舵室から寝台まで: ' + res[0].hunt); console.log('隠れ場所まで遠い順: ' + all.slice(0, 8).map((q) => `${q.name} ${q.len.toFixed(0)} m→${q.why}`).join(' / ')); await b.close();
