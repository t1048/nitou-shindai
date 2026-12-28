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
    const note = (t: string): void => { log.push(`${t}: 段階 ${g.s.step} 隠れ=${g.hide?.id ?? '-'} 乗客=${d.pax.mode} 静けさ=${g.hush.toFixed(2)}`); };
    f(5); tap(); note('寝台を出る'); use('vend'); note('お茶'); f(4); note('初めての姿'); f(9); bed(); note('寝台へ'); f(60); note('二度目の目覚め'); tap(); use('log'); f(0.3); note('書き置き'); f(3);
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
    for (const id of ['closet0', 'berth19', 'booth']) { const h = d.ship.hides.find((q: any) => q.id === id) ?? d.ship.hides.find((q: any) => q.id.startsWith('berth')); setup('m0', 'm2', 'look'); g.pos.copyFrom(h.exit); let near = 0; d.pax.place(h.exit.add(h.exit.subtract(h.cam).scale(0)), 0, 'look'); d.pax.pos.copyFrom(d.ship.nodes.filter((q: any) => Math.abs(q.p.y - h.exit.y) < 1).sort((x: any, y: any) => x.p.subtract(h.exit).length() - y.p.subtract(h.exit).length())[4].p); g.enter(h); const lung0 = g.lung; for (let t = 0; t < 40; t += 0.05) { const by = d.pax.pos.subtract(h.exit).length() < 2.6; if (by) near += 0.05; if (by) g.keys.add('Space'); else g.keys.delete('Space'); g.frame(0.05); } out.push(`${h.id}: そばにいた ${near.toFixed(1)}秒、捕まった ${g.s.caught}、今 ${d.pax.mode}、息 ${lung0}`); }
    return out.join('\n');
  }); await p.close(); return r;
};
const res = await Promise.allSettled([run(false), run(true), chase()]); for (const r of res) console.log(r.status === 'fulfilled' ? r.value : `失敗: ${String(r.reason).slice(0, 600)}`, '\n'); console.log('エラー', [...errors]); await b.close();
