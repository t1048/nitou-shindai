/** 始めから終わりまで進むかを、早回しで確かめる: node tools/run-through.ts
 *  場所の移動だけは飛ばし、調べる・隠れる・握るは本物の入力の経路を通す */
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const errors = new Set<string>();
const run = async (all: boolean): Promise<string> => {
  const p = await b.newPage({ viewport: { width: 640, height: 360 } }); p.on('pageerror', (e) => errors.add(e.message));
  await p.goto('http://localhost:5184/'); await p.waitForFunction(() => !!(window as any).game, null, { timeout: 60000 });
  const r = await p.evaluate((all) => {
    const g = (window as any).game, d = g.d, V = g.pos.constructor, log: string[] = []; d.engine.stopRenderLoop(); g.s = { step: 0, keeps: [], fuse: false, aux: false, comp: false, caught: 0 }; g.begin();
    const f = (s: number, k: string[] = []): void => { for (let i = 0; i < s / 0.05; i++) { if (d.ui.modal) d.ui.close(); for (const q of k) g.keys.add(q); g.frame(0.05); } for (const q of k) g.keys.delete(q); };
    const tap = (): void => { g.keys.delete('KeyE'); g.frame(0.05); g.keys.add('KeyE'); g.frame(0.05); g.keys.delete('KeyE'); f(0.2); };
    /** 物の近くの立てる場所へ移り、そちらを向く */
    const at = (u: any): void => { for (const r of [0.8, 1.1, 1.4, 1.7]) for (let a = 0; a < 6.3; a += 0.3) for (const y of [-4.2, 0, 3.2, 6.4]) { const x = u.x + Math.cos(a) * r, z = u.z + Math.sin(a) * r, q = d.world.floor(x, z, y); if (!q || Math.abs(q.y + 1.3 - u.y) > 1.6 || d.world.hit(x, q.y, z, 0.24)) continue; const e = new V(x, q.y + 1.58, z); if (V.Distance(e, u) > 1.85 || d.kit.blocked([x, q.y + 1.5, z], [u.x + (x - u.x) * 0.5, u.y + 0.1, u.z + (z - u.z) * 0.5])) continue; g.pos.set(x, q.y, z); g.yaw = Math.atan2(u.x - x, u.z - z); g.pitch = Math.asin((e.y - u.y) / V.Distance(e, u)); g.frame(0.05); return; } throw new Error('立てない ' + u); };
    const use = (n: string): void => { at(d.ship.spot[n]); tap(); }; const mine = d.ship.hides.find((h: any) => h.mine); const bed = (): void => { g.pos.copyFrom(mine.exit); g.yaw = Math.atan2(mine.cam.x - mine.exit.x, mine.cam.z - mine.exit.z); g.pitch = 0.4; tap(); };
    const note = (t: string): void => { log.push(`${t}: 段階 ${g.s.step} 隠れ=${g.hide?.id ?? '-'} 乗客=${d.pax.mode} 静けさ=${g.hush.toFixed(2)} 捕まった=${g.s.caught}`); };
    f(5); tap(); note('寝台を出る'); use('vend'); note('お茶'); f(4); note('初めての姿'); f(9); bed(); note('寝台へ'); f(70); note('二度目の目覚め'); tap(); use('log'); f(0.3); note('書き置き'); f(3);
    if (all) for (const k of ['glove', 'ticket', 'photo', 'watch', 'whistle5']) use(k); use('fuse'); d.pax.off(); use('crewDoor'); f(1); d.pax.off(); at(d.ship.spot.aux); f(4, ['KeyE']); note('補機'); d.pax.off(); at(d.ship.spot.comp); f(4, ['KeyE']); note('圧縮機'); f(10); note('徘徊'); d.pax.off(); g.timers = []; use('whistle'); note('汽笛'); f(11.5); note('追跡'); f(6); bed(); note('立てこもり');
    for (let i = 0; i < 1200 && g.s.step === 7 && g.fin.active; i++) { const on = g.fin.pull > 0.02; if (all && g.fin.t > 22 && !on) { f(0.1, ['KeyR']); break; } f(0.05, on ? ['KeyE'] : []); } note('守りきる'); f(40); note('朝'); tap(); g.pos.set(3.5, 3.2, 24); f(14); note('終わり'); log.push('結末: ' + (document.querySelector('.cards')?.textContent ?? '').slice(0, 40).replace(/\n/g, ' ') + ` / 忘れもの ${g.s.keeps.length} / 捕まった回数 ${g.s.caught}`);
    return log.join('\n');
  }, all); await p.close(); return r;
};
/** 乗客の動き: 追う・見失う・捕まえる・隠れ場所を訪ねる */
const chase = async (): Promise<string> => {
  const p = await b.newPage({ viewport: { width: 640, height: 360 } }); p.on('pageerror', (e) => errors.add(e.message)); await p.goto('http://localhost:5184/'); await p.waitForFunction(() => !!(window as any).game, null, { timeout: 60000 });
  const r = await p.evaluate(() => {
    const g = (window as any).game, d = g.d, out: string[] = [], n = (q: string): any => d.ship.node(q); d.engine.stopRenderLoop(); const setup = (a: string, bb: string, mode: string): void => { g.s = { step: 4, keeps: [], fuse: false, aux: false, comp: false, caught: 0 }; g.begin(); g.timers = []; g.hide = null; g.busy = false; g.pos.copyFrom(n(a)); d.pax.place(n(bb), Math.atan2(n(a).x - n(bb).x, n(a).z - n(bb).z), mode); };
    const until = (s: number, c: () => boolean): string => { for (let t = 0; t < s; t += 0.05) { g.frame(0.05); if (c()) return t.toFixed(1) + '秒'; } return `${s}秒でならない (${d.pax.mode} ${d.pax.pos})`; };
    setup('m2', 'd2', 'wander'); out.push('食堂の奥から見つける: ' + until(20, () => d.pax.mode === 'chase')); out.push('棒立ちなら捕まる: ' + until(20, () => g.s.caught > 0));
    for (const [a, c] of [['c0', 'st1'], ['b4', 'm5'], ['e1', 'h1'], ['o6', 'm0'], ['p0', 'd2']]) { setup(a, c, 'chase'); d.pax.hunt = true; out.push(`${c} から ${a} まで追いつく: ` + until(60, () => g.s.caught > 0)); }
    // 隠れ場所: 正面に立って覗き込む動きの前に、見つからないこと。目の前にいる間に E を押しても、出てしまわないこと
    const T = (n: number): string => n.toFixed(1);
    for (const h of d.ship.hides.filter((q: any) => !q.mine)) for (const saw of [false, true]) for (const act of h.kind === 'closet' ? ['息を止める', '何もしない'] : ['何もしない', '覗き続ける']) {
      setup('m0', 'm2', 'look'); g.pos.copyFrom(h.exit); d.pax.place(d.ship.nodes.filter((q: any) => Math.abs(q.p.y - h.exit.y) < 1).sort((x: any, y: any) => x.p.subtract(h.exit).length() - y.p.subtract(h.exit).length())[saw ? 1 : 4].p, 0, saw ? 'chase' : 'look'); if (saw) d.pax.sight = 0; g.enter(h);
      const at: Record<string, number> = {}; let off = 0, t = 0, stay = true; for (; t < 60; t += 0.05) { const m = d.pax.mode === 'wait' ? d.pax.phase : d.pax.mode; at[m] ??= t; if (m === 'look') off = Math.max(off, Math.hypot(d.pax.pos.x - h.front.x, d.pax.pos.z - h.front.z)); if (act === '息を止める' && ['stop', 'look'].includes(m)) g.keys.add('Space'); else g.keys.delete('Space'); if (act === '覗き続ける') g.keys.add('KeyQ'); else if (['stop', 'look', 'done'].includes(m) && Math.round(t * 20) % 10 === 0) g.keys.add('KeyE'); else g.keys.delete('KeyE'); g.frame(0.05); if (!g.hide && !g.s.caught) stay = false; if (g.s.caught || d.pax.mode === 'leave') break; } g.keys.clear();
      const want = act !== '息を止める' && !(h.kind === 'curtain' && act === '何もしない'), ok = stay && !!g.s.caught === want && at.look - at.stop > 2 && off < 0.35 && (!want || (at.found - at.look > 2 && t - at.found > 1)); out.push(`${ok ? '合格' : '不合格'} ${h.id}${saw ? '（入るのを見られた）' : ''} ${act}: 正面に立つ ${T(at.stop ?? -1)} → 覗き込む ${T(at.look ?? -1)} → ${g.s.caught ? `見つかる ${T(at.found ?? -1)} → 捕まる` : '去る'} ${T(t)} 秒、正面からのずれ ${off.toFixed(2)} m`); }
    return out.join('\n');
  }); await p.close(); return r;
};
const res = await Promise.allSettled([run(false), run(true), chase()]); for (const r of res) console.log(r.status === 'fulfilled' ? r.value : `失敗: ${String(r.reason).slice(0, 600)}`, '\n'); console.log('エラー', [...errors]); await b.close();
