/** 進行・操作・演出。step の意味:
 *  0 目覚め → 1 お茶を買った → 2 寝台に戻った（演出） → 3 二度目の目覚め → 4 船の音を戻す → 5 汽笛を鳴らせる → 6 寝台へ逃げる → 7 朝まで守る → 8 朝 */
import type { Engine } from '@babylonjs/core/Engines/engine';
import type { Scene } from '@babylonjs/core/scene';
import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Vector4 } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Area, Group, Kit } from '../world/kit.ts';
import type { Hide, Ship } from '../world/ship.ts';
import type { Sea } from '../world/sea.ts';
import type { Sound } from '../audio.ts';
import type { Ui } from '../ui.ts';
import type { World } from './world.ts';
import type { Passenger } from './passenger.ts';
import { CHART, KEEPS, LOG, PA3, PA_END, PA_TRUE } from './text.ts';

export interface Deps { engine: Engine; scene: Scene; cam: FreeCamera; kit: Kit; ship: Ship; items: Record<string, Group>; world: World; ui: Ui; sea: Sea; sound: Sound; pax: Passenger; canvas: HTMLCanvasElement }
interface Use { p: Vector3; r?: number; label: () => string | null; act: () => void; hold?: number; from?: Vector3 }
interface Save { step: number; keeps: string[]; fuse: boolean; aux: boolean; comp: boolean; caught: number; good?: boolean }
const KEY = 'nitou-shindai-save';
const AREAS: Area[] = ['cabin', 'engine', 'lobby', 'dining', 'deck', 'bridge'];
/** 初めての姿: 振り向き始める時刻と、振り向くのにかける秒数 */
const LOOK = 3.4, TURN = 1.3, FOV = 1.12;
/** 乗客が姿を消している秒数（最短と、そこに足す幅）と、消えるのに要る距離 */
const AWAY = 40, AWAY_MORE = 20, AWAY_DIST = 6;
const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v));

export function buildItems(kit: Kit, ship: Ship): Record<string, Group> {
  const out: Record<string, Group> = {};
  const mk = (n: string, area: Area, at: string, fn: () => void): void => { const g = kit.use(`it-${n}`, area, true); fn(); g.node.position.copyFrom(ship.spot[at]); out[n] = g; };
  mk('glove', 'lobby', 'glove', () => { kit.ball('cloth', 0, 0.02, 0, 0.055, 0.022, 0.07, [0.75, 0.06, 0.06]); kit.ball('cloth', 0.055, 0.02, 0.0, 0.018, 0.018, 0.035, [0.75, 0.06, 0.06]); kit.cyl('cloth', 0, 0.02, -0.075, 0.04, 0.04, 0.05, 'z', { tint: [0.9, 0.85, 0.8] }); });
  mk('ticket', 'lobby', 'ticket', () => kit.box('sheet', 0, 0, 0, 0.13, 0.006, 0.07, { tint: [1, 0.85, 0.5], occ: false }));
  mk('photo', 'dining', 'photo', () => { kit.box('sheet', 0, 0.045, 0, 0.13, 0.09, 0.006, { occ: false }); kit.panel('photo', 0, 0.045, 0.005, 0.12, 0.085, 0); });
  mk('watch', 'engine', 'watch', () => { kit.cyl('steel', 0, 0.012, 0, 0.04, 0.04, 0.018, 'y', { tint: [1.6, 1.3, 0.7] }); kit.cyl('sheet', 0, 0.022, 0, 0.032, 0.032, 0.004); kit.rod('steel', [0.04, 0.01, 0], [0.14, 0.008, 0.03], 0.004, [1.6, 1.3, 0.7]); });
  mk('whistle', 'deck', 'whistle5', () => { kit.cyl('vinyl', 0, 0.02, 0, 0.02, 0.02, 0.03, 'x', { tint: [1, 0.35, 0.05] }); kit.box('vinyl', 0, 0.028, 0.035, 0.026, 0.02, 0.05, { tint: [1, 0.35, 0.05], occ: false }); kit.rod('vinyl', [0, 0.02, -0.02], [0.05, 0.008, -0.14], 0.005, [1, 0.35, 0.05]); });
  mk('tea', 'cabin', 'shelf', () => kit.cyl('vinyl', 0, 0.06, 0, 0.03, 0.03, 0.12, 'y', { tint: [0.1, 0.4, 0.15] }));
  // 個室の写真は、部屋の側を向ける
  out.photo.node.rotation.y = Math.PI / 2 - 0.3; out.ticket.node.rotation.y = 0.6;
  return out;
}

export class Game {
  d: Deps; pos = new Vector3(); yaw = 0; pitch = 0; time = 0; hush = 0; fear = 0; hide: Hide | null = null; playing = false; light = false; dawn = 0;
  s: Save = { step: 0, keeps: [], fuse: false, aux: false, comp: false, caught: 0 };
  level: Record<Area, number> = { cabin: 1, engine: 1, lobby: 1, dining: 1, deck: 1, bridge: 1 }; area: Area = 'cabin';
  private want: Record<Area, number> = { cabin: 1, engine: 1, lobby: 1, dining: 1, deck: 1, bridge: 1 };
  private keys = new Set<string>(); private uses: Use[] = []; private holdT = 0; private held = false; private stamina = 1; private tired = false; private gait = 0; private bob = 0; private peek = 0; private lung = 1; private notice = 0; private hushForce = 0; private busy = false; private timers: { t: number; f: () => void }[] = []; private near = new Map<Group, Color3>();
  private flick = 0; private red = 0; private fin = { t: 0, pull: 0, grip: 1, active: false, last: 0 }; private pad: boolean[] = []; private look = { x: 0, y: 0 }; private move = { x: 0, y: 0 }; private run = false; private lastMouse = 0; private navWas = { x: 0, y: 0 }; private doorT = 0; private crewT = 0; private crewOpen = false; private sight: { t: number; k: number; yaw: number; pitch: number } | null = null; private zoom = 0; private paused = false; private ended = false; private spinV = 0;

  constructor(d: Deps) {
    this.d = d; const { pax, sound, ship } = d;
    d.world.doors.crew = { x0: -0.5, x1: 0.5, y0: 0, y1: 2, z0: -12.2, z1: -12.1 };
    d.world.safeAt = (p) => this.humming && ((this.s.aux && p.z < -12.2 && p.y < 0.6 && p.y > -5) || (this.s.comp && p.y > 3 && p.y < 4 && Math.hypot(p.x + 6.6, p.z - 18.6) < 6.5));
    pax.onStep = (p) => sound.wet(p); pax.onCatch = () => this.caught(); pax.onSpot = () => { sound.sting(); this.fear = 0.8; this.once('spot', '……こっちを、見た。', '来る。隠れないと。'); }; pax.onArrive = () => sound.breath(pax.pos);
    pax.onSearch = (n) => { const h = pax.hideTarget; if (!h) return; if (h.kind === 'closet') sound.creak(h.door.node.getAbsolutePosition(), n ? 0.7 : 1, 'near'); else sound.cloth(h.front, n ? 0.6 : 1); if (n % 2) sound.breath(pax.pos); };
    this.bindUses(); this.bindInput();
    for (const g of d.kit.groups.values()) if (g.mover) this.near.set(g, d.kit.lightAt(g.node.getAbsolutePosition().add(new Vector3(0, 0.3, 0))));
    for (const h of ship.hides) if (h.kind === 'curtain') this.near.set(h.door, d.kit.lightAt(h.exit.add(new Vector3(0, 0.9, 0))));
    this.applyStep();
  }
  private after(t: number, f: () => void): void { this.timers.push({ t, f }); }
  private save(): void { try { localStorage.setItem(KEY, JSON.stringify(this.s)); } catch { /* 保存できない環境でも遊べる */ } }
  /** 補機と圧縮機が動いているか。汽笛の後は船じゅうの機械が止まり、安全な所がなくなる */
  private get humming(): boolean { return this.s.step < 6 || this.s.step === 8; }
  private get mine(): Hide { return this.d.ship.hides.find((h) => h.mine)!; }

  // ───────── 画面
  title(): void {
    const { ui } = this.d; this.playing = false; ui.hud(false); ui.fade(0, 1.5); let old: Save | null = null; try { old = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Save | null; } catch { old = null; }
    const m = ui.open('title', `<h1>二等寝台</h1><p class="lead">年の瀬の夜行船。帰省の途中。<br>船の音がしているうちは、大丈夫。</p><div class="row">${old && (old.step > 0 || old.keeps.length) ? '<button data-c data-first>続きから</button><button data-n>はじめから</button>' : '<button data-n data-first>乗船する</button>'}</div>${ui.settingsHtml()}<div class="keys"><kbd>WASD</kbd>歩く　<kbd>Shift</kbd>走る　<kbd>E</kbd>調べる・開け閉め　<kbd>F</kbd>ライト<br><kbd>Q</kbd>カーテンの隙間を覗く　<kbd>Space</kbd>息を止める　<kbd>M</kbd>案内図　<kbd>Esc</kbd>一時停止<br>ヘッドホン推奨。<br>コントローラー: 左スティック 歩く　RT 走る　A 調べる　X ライト　LB 覗く　RB 息を止める　十字キー 項目移動</div>`);
    ui.bindSettings(m); ui.button(m, '[data-n]', () => { this.s = { step: 0, keeps: [], fuse: false, aux: false, comp: false, caught: 0 }; this.begin(); }); ui.button(m, '[data-c]', () => { this.s = { ...this.s, ...old! }; this.begin(); });
  }
  begin(): void {
    const { ui, sound, ship } = this.d; ui.close(); ui.fade(1, 0); sound.start(); this.lock(); ui.hud(true); this.ended = false; this.timers = [];
    if (this.s.step === 1 || this.s.step === 2) this.s.step = this.s.step === 2 ? 3 : 1; if (this.s.step === 7) this.s.step = 6;
    this.addSources(); this.wake(); void ship;
  }
  private sourced = false; private src: Record<string, GainNode | null> = {};
  private addSources(): void { if (this.sourced) return; this.sourced = true; const { sound, ship } = this.d; this.src.vend = sound.source('vend', ship.spot.vendSound); sound.source('vend', ship.spot.diningSound); this.src.tv = sound.source('tv', ship.spot.tv); sound.source('game', ship.spot.arcade); }
  private lock(): void { try { const p = this.d.canvas.requestPointerLock() as unknown as Promise<void> | undefined; p?.catch?.(() => undefined); } catch { /* 画面が前面にないとき */ } }
  /** 今の段階の始まり。いつも寝台で目を覚ます（汽笛のあとだけ船橋から） */
  private wake(): void {
    const { ui, sound, pax } = this.d; this.applyStep(); this.playing = true; this.busy = false; this.fear = 0; this.hushForce = 0; this.fin.active = false; pax.off(); this.away = false; this.visiting = false; this.sight = null; this.climb = null; this.peek = 0; this.lung = 1; this.stamina = 1; this.keys.clear();
    if (this.s.step === 6) { this.hide = null; this.pos.set(3.2, 6.4, 13.6); this.yaw = Math.PI; this.pitch = 0; this.startHunt(); ui.fade(0, 1); return; }
    const h = this.mine; this.enter(h, true); h.open = h.want = 0; this.yaw = h.yaw - 0.2; this.pitch = 0.12; ui.fade(1, 0); this.after(0.8, () => ui.fade(0, 3.5));
    if (this.s.step === 8) { h.open = h.want = 0; if (this.s.good) pax.place(new Vector3(0, 3.2, 28.6), 0, 'stand'); }
    if (this.s.step === 0) { ui.clearSay(); this.after(3, () => ui.say('……二時十七分。', '床の下で、機関が低く鳴っている。', '目が冴えてしまった。喉も渇いた。')); }
    else if (this.s.step === 3) { this.after(3, () => { ui.say('……また、二時十七分。', '機関の音が、さっきより弱い。', '夢じゃ、なかったのか。'); }); this.after(9.5, () => { sound.chime(); sound.voice(11, 1.6); }); this.after(11, () => ui.say(...PA3)); }
    else if (this.s.step >= 4 && this.s.step < 6) this.after(20, () => { if (this.s.step >= 4 && this.s.step < 6 && pax.mode === 'off') this.roam(); });
  }
  /** 離れた、見えない所から歩き始める。姿を消している間は、誰が呼んでも現れない */
  private roam(): void {
    const { pax, ship, world } = this.d; if (this.away) return; const c = ship.nodes.filter((n) => !world.safe(n.p) && !pax.deadEnd(n) && Vector3.Distance(n.p, this.pos) > 24 && this.unseen(n.p));
    if (c.length) pax.place(c[Math.floor(Math.random() * c.length)].p, 0, 'wander'); else this.after(5, () => { if (this.fading && pax.mode === 'off') this.roam(); });
  }
  /** 乗客が姿を消せる場面。船の音を戻し始めてから、汽笛の前まで */
  private get fading(): boolean { return this.s.step === 4 || this.s.step === 5; }
  private away = false;
  /** その場所に乗客が立っていても、今の視点から見えないか。迷うときは「見える」とする */
  private unseen(p: Vector3): boolean {
    if (this.hide?.kind === 'curtain' && this.peek <= 0 && this.hide.open < 0.1) return true;
    const { cam, kit } = this.d, c = cam.position, dx = p.x - c.x, dz = p.z - c.z, l = Math.hypot(dx, dz); if (l > 1 && (dx * Math.sin(cam.rotation.y) + dz * Math.cos(cam.rotation.y)) / l < 0.34) return true;
    return [0.2, 0.9, 1.7].every((h) => [[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].every(([x, z]) => kit.blocked([c.x, c.y, c.z], [p.x + x, p.y + h, p.z + z])));
  }
  /** 行き止まりで、見られていない間に姿を消す。しばらくは船のどこにもいない */
  private vanish(): void {
    const { pax } = this.d, d = Vector3.Distance(pax.pos, this.pos); if (d < AWAY_DIST || !this.unseen(pax.pos)) return;
    const t = AWAY + Math.random() * AWAY_MORE; pax.off(); this.away = true; this.after(t, () => { this.away = false; if (this.fading && pax.mode === 'off') this.roam(); });
    if (this.hush > 0.3) this.after(2, () => { this.once('vanish', '……音が、戻った。', 'いなくなった……？'); });
  }
  /** 段階に合わせて船の状態をそろえる */
  private applyStep(): void {
    const { kit, items, ship, sound, ui } = this.d, s = this.s, st = s.step;
    const shut = st >= 3 && st < 8; kit.groups.get('open-cabin')!.node.setEnabled(!shut); kit.groups.get('shut-cabin')!.node.setEnabled(shut);
    sound.setEngine(st < 3 || st === 8 ? 1 : st >= 6 ? 0 : s.aux && s.comp ? 0.95 : s.aux || s.comp ? 0.7 : 0.42);
    const dim = st < 3 || st === 8 ? 1 : 0.82; for (const a of AREAS) this.want[a] = st === 6 || st === 7 ? 0.03 : a === 'cabin' ? dim * (st >= 3 && st < 8 ? 0.62 : 0.85) : dim; this.red = st === 6 || st === 7 ? 1 : 0;
    KEEPS.forEach((k, i) => { const g = items[k.id], got = s.keeps.includes(k.id); g.node.setEnabled(true); if (got) { const p = ship.spot.shelf; g.node.position.set(p.x - 0.42 + i * 0.17, p.y, p.z); g.node.rotation.y = k.id === 'photo' ? 0 : 0.4; } else g.node.position.copyFrom(ship.spot[k.spot]); this.near.set(g, kit.lightAt(g.node.position)); });
    items.tea.node.setEnabled(st >= 1); items.tea.node.position.set(ship.spot.shelf.x + 0.5, ship.spot.shelf.y, ship.spot.shelf.z);
    this.d.world.doors.crew = this.crewOpen && st >= 4 ? null : { x0: -0.5, x1: 0.5, y0: 0, y1: 2, z0: -12.2, z1: -12.1 }; if (st < 4) this.crewOpen = false;
    const aux = s.aux && this.humming, comp = s.comp && this.humming; if (aux && !this.src.aux) this.src.aux = sound.source('aux', ship.spot.auxSound); if (comp && !this.src.comp) this.src.comp = sound.source('comp', ship.spot.comp); if (!aux && this.src.aux) { this.src.aux.disconnect(); this.src.aux = null; } if (!comp && this.src.comp) { this.src.comp.disconnect(); this.src.comp = null; }
    this.dawn = st === 8 ? 1 : 0;
    ui.objective([
      '四階のロビーへ行き、自動販売機で飲み物を買う', '自分の寝台（三階・17番）に戻って、カーテンを閉める', '', '四階の案内所へ行き、書き置きを読む',
      `船の音を戻す　${s.aux ? '✓' : '○'}機関室の2号補機　${s.comp ? '✓' : '○'}前部甲板の空気圧縮機${s.fuse || s.comp ? '' : '（ヒューズは食堂の配膳台）'}`,
      '船橋へ上がり、汽笛を鳴らす（外階段は左右の甲板）', '自分の寝台（三階・17番）へ戻る。急いで', '朝まで、カーテンを守る', '前部甲板へ出て、港を見る'][st]);
  }
  private setStep(n: number): void { this.s.step = n; this.save(); this.applyStep(); }

  // ───────── 調べられる物
  private bindUses(): void {
    const { ship, ui, sound, items } = this.d, sp = ship.spot, s = (): Save => this.s;
    const add = (p: Vector3, label: () => string | null, act: () => void, r = 1.9, hold?: number, from?: Vector3): void => { this.uses.push({ p, label, act, r, hold, from }); };
    for (const h of ship.hides) add(h.kind === 'closet' ? h.exit.add(new Vector3(0, 1.2, 0)).add(h.cam.subtract(h.exit).scale(0.55).multiplyByFloats(1, 0, 1)) : new Vector3((h.cam.x + h.exit.x) / 2, h.cam.y - 0.05, (h.cam.z + h.exit.z) / 2), () => `${h.label}に${h.kind === 'closet' ? '隠れる' : '入る'}`, () => this.enter(h), 1.9, undefined, h.exit);
    add(sp.vend, () => (s().step === 0 ? 'お茶を買う（百円）' : 'お茶は、もう買ってある'), () => { if (s().step !== 0) return; sound.can(sp.vend); this.setStep(1); ui.toast('温かいお茶'); this.firstSight(); });
    add(sp.log, () => (s().step >= 3 ? '書き置きを読む' : '案内所の日誌'), () => { if (s().step < 3) { ui.say('航海日誌だ。勝手に読むものではない。'); return; } ui.read('事務長の書き置き', LOG, () => { this.lock(); if (this.s.step === 3) { this.setStep(4); ui.toast('機関室の鍵'); this.after(1, () => { sound.lampOff(sp.tv); this.flick = 1.2; }); this.after(2.6, () => ui.say('……さっきの、あれのことか。', '船の音を戻せば、来られない。……やるしかない。')); this.after(14, () => { if (this.s.step === 4 && this.d.pax.mode === 'off') this.roam(); }); } }); });
    add(sp.crewDoor, () => (this.crewOpen ? null : s().step >= 4 ? '鍵を開ける' : '乗務員室の扉'), () => { if (s().step < 4) { sound.knock(sp.crewDoor); ui.say('鍵が掛かっている。奥から、機関の音がする。'); return; } this.crewOpen = true; this.d.world.doors.crew = null; sound.door(sp.crewDoor, true); });
    add(sp.ladderLow, () => '非常はしごを上る（後部甲板へ）', () => this.startClimb(true), 1.8);
    add(sp.ladderUp, () => (s().step >= 4 && this.crewOpen ? '非常はしごを下りる（機関室へ）' : '機関室の非常口'), () => { if (s().step >= 4 && this.crewOpen) this.startClimb(false); else { sound.knock(sp.ladderUp); ui.say('内側から、留め金が掛かっている。'); } }, 2);
    add(sp.fuse, () => (s().fuse || s().comp || s().step < 4 ? null : '予備のヒューズを取る'), () => { s().fuse = true; this.save(); this.applyStep(); sound.click(); ui.toast('ヒューズ'); });
    add(sp.aux, () => (s().step < 4 || s().aux ? null : '2号補機を始動する（長押し）'), () => { s().aux = true; this.machine('2号補機が回りだした。ここには、もう来られない。'); }, 2, 3.2);
    add(sp.comp, () => (s().step < 4 || s().comp ? null : s().fuse ? 'ヒューズを替えて始動する（長押し）' : 'ヒューズが飛んでいる'), () => { if (!s().fuse) { ui.say('予備のヒューズが要る。食堂の配膳台だ。'); return; } s().comp = true; this.machine('圧縮機が動きだした。この周りは、もう静かにならない。'); }, 2, 3.2);
    add(sp.whistle, () => (s().step === 5 ? '汽笛を鳴らす' : s().step === 4 ? '汽笛のひも' : null), () => { if (s().step === 5) this.blow(); else ui.say('空気の圧力がない。先に補機と圧縮機を回さないと。'); }, 2.1);
    add(sp.chart, () => '海図を見る', () => ui.read('海図', CHART, () => this.lock()));
    add(sp.board, () => '船内案内図を見る', () => ui.map(ship, this.pos), 2.2);
    add(sp.tap, () => '蛇口', () => { sound.click(); ui.say('水は出る。鏡は曇っていて、自分の後ろがよく見えない。'); }, 1.6);
    add(sp.arcade, () => 'ゲーム機', () => { sound.click(); ui.say(s().step < 3 ? '誰も遊んでいないのに、曲だけが流れている。' : '残機が、さっきより一つ減っている。'); });
    add(sp.sofa.add(new Vector3(0, 0.6, 0)), () => null, () => undefined);
    for (const k of KEEPS) add(sp[k.spot], () => (s().keeps.includes(k.id) || s().step === 8 ? null : `${k.name}を拾う`), () => { s().keeps.push(k.id); this.save(); this.applyStep(); sound.click(); ui.read(k.name, `${k.text}<p>（寝台の棚に置いておく。　忘れもの ${s().keeps.length}／${KEEPS.length}）</p>`, () => this.lock()); });
    const up = this.mine.exit.add(new Vector3(0.3, 1.75, -0.9)); add(up, () => '上段・18番', () => ui.say(...(s().step === 8 ? (s().good ? ['毛布がきちんと畳んである。', 'その上に、赤い手袋の、もう片方。'] : ['カーテンの中は、海水でぐっしょり濡れていた。']) : s().step < 3 ? ['カーテンが閉まっている。乗ったときから、一度も開いていない。'] : ['カーテンの裾から、水が落ちている。']))); void items;
  }
  private machine(t: string): void { const { ui, pax, sound } = this.d; const both = this.s.aux && this.s.comp; this.fear = 0.2; sound.knock(null, 1.5); if (both) this.setStep(5); else { this.save(); this.applyStep(); } ui.say(t); if (pax.mode !== 'off') pax.leave(this.pos); else this.after(8, () => { if (pax.mode === 'off' && this.s.step < 6) this.roam(); }); }
  private blow(): void { const { sound, ui, ship } = this.d; this.setStep(6); this.want = { cabin: 1.1, engine: 1.1, lobby: 1.1, dining: 1.1, deck: 1.1, bridge: 1.1 }; this.red = 0; sound.whistle(); this.d.pax.off(); this.busy = true; ui.say('汽笛が、夜の海へ響く。'); void ship; this.after(6.6, () => { this.busy = false; sound.lampOff(null); this.applyStep(); this.startHunt(); }); }
  private startHunt(): void { const { pax, ship, ui, sound } = this.d; this.hushForce = 0.9; pax.place(ship.node('b4'), Math.atan2(this.pos.x + 1, this.pos.z - 11.8), 'stand'); ui.say('……機関が、止まった。'); this.after(1.4, () => sound.wet(pax.pos)); this.after(3.4, () => { if (this.s.step !== 6) return; this.hushForce = 0; pax.mode = 'chase'; pax.hunt = true; sound.sting(); }); }
  /** 初めて姿を見る場面。見落とさないよう、買った所で足を止め、音のした方へ視線を向けさせる。終わると操作が戻る */
  private firstSight(): void {
    const { sound, pax, ship, ui } = this.d; this.busy = true; this.sight = { t: 0, k: 0, yaw: 0, pitch: 0 };
    this.after(1.1, () => { sound.lampOff(ship.spot.tv); if (this.src.tv) this.src.tv.gain.value = 0; this.flick = 0.7; this.hushForce = 1; pax.place(ship.node('d1'), Math.PI, 'stand'); });
    this.after(1.7, () => ui.say('……音が、しない。')); for (const t of [2.5, 3.2]) this.after(t, () => sound.wet(pax.pos));
    this.after(LOOK + TURN, () => { ui.clearSay(); ui.say('……え？', '誰か、立って……'); });
    this.after(8, () => { this.flick = 0.9; sound.lampOff(null); }); this.after(8.35, () => { pax.off(); this.hushForce = 0; if (this.src.tv) this.src.tv.gain.value = 1; });
    this.after(9.2, () => { this.sight = null; this.busy = false; ui.clearSay(); ui.say('なんだ、今の……。', '人、だったよな。……消えた？', '疲れているんだ。寝台に、戻ろう。'); });
  }
  /** 視線を人影へ向ける。向けている間は少しだけ寄る */
  private runSight(dt: number): void {
    const q = this.sight!, p = this.d.pax.pos, c = this.camPos(); q.t += dt; if (q.t < LOOK) { q.yaw = this.yaw; q.pitch = this.pitch; return; }
    const k = clamp((q.t - LOOK) / TURN), e = k * k * (3 - 2 * k), dx = p.x - c.x, dz = p.z - c.z, dy = Math.atan2(dx, dz) - q.yaw; q.k = e;
    this.yaw = q.yaw + Math.atan2(Math.sin(dy), Math.cos(dy)) * e; this.pitch = q.pitch + (Math.atan2(c.y - p.y - 1.35, Math.hypot(dx, dz)) - q.pitch) * e;
  }
  /** 寝台に戻ったあとの場面。足音が来て、止まって、去る */
  private visit(): void {
    const { sound, pax, ship, ui } = this.d, h = this.mine; this.busy = true; this.visiting = true; this.setStep(2);
    this.after(1.5, () => ui.say('お茶を飲んで、横になる。', '床が低く震えている。この音がしているうちは、眠れそうだ。')); this.after(9.5, () => { this.hushForce = 1; });
    this.after(12, () => { pax.place(ship.node('h0'), Math.PI, 'script'); pax.speed = 1.15; pax.low = true; pax.face = h.cam; pax.path = [ship.node('c3').clone(), ship.node('r3').clone(), h.front.clone()]; });
    this.after(13.5, () => ui.say('……足音？')); this.after(17, () => ui.say('濡れた、足音だ。こんな時間に、誰が……。')); this.after(23.5, () => ui.say('……止まった。', 'カーテンの、すぐ外だ。'));
    this.after(24.5, () => { pax.leaning = true; sound.cloth(h.front, 0.8); sound.breath(pax.pos); }); this.after(29, () => sound.breath(pax.pos)); this.after(33, () => { pax.leaning = false; });
    this.after(34.5, () => { pax.path = [ship.node('r3').clone(), ship.node('c3').clone(), ship.node('e0').clone()]; }); this.after(45, () => { pax.off(); this.hushForce = 0; });
    this.after(46.5, () => ui.say('機関の音が、戻ってきた。', '……なんだ、今のは。', '人の息じゃ、なかった。', '夢だ。寝ぼけているんだ。そうに決まっている。')); this.after(58, () => ui.fade(1, 3)); this.after(62, () => { this.setStep(3); this.wake(); });
  }

  // ───────── 隠れる
  private enter(h: Hide, silent = false): void {
    const { sound, pax } = this.d, d = Vector3.Distance(pax.pos, this.pos); this.hide = h; h.want = 0; this.searched = false; this.yaw = h.yaw; this.pitch = 0; this.light = false; this.notice = 0; this.lung = 1; this.peek = 0; this.pos.copyFrom(h.exit);
    if (silent) return; if (h.kind === 'closet') sound.door(h.cam); else sound.cloth(h.cam); if (this.s.step === 1 && h.mine && !this.busy) { this.visit(); return; }
    if (this.s.step === 6 && h.mine) { this.finale(); return; } pax.hid(h, d);
  }
  private exit(): void { const h = this.hide; if (!h) return; const { sound } = this.d; h.want = 1; this.hide = null; this.pos.copyFrom(h.exit); if (h.kind === 'closet') { sound.door(h.cam); this.yaw = h.yaw; } else sound.cloth(h.cam); }
  private finale(): void { const { pax } = this.d; this.s.step = 7; this.applyStep(); this.fin = { t: 0, pull: 0, grip: 1, active: true, last: 0 }; pax.hunt = false; pax.off(); this.hushForce = 1; }
  private runFinale(dt: number, e: boolean): void {
    const f = this.fin, { ui, sound, pax, ship } = this.d, h = this.mine; f.t += dt; const P = [[9, 3], [16, 3.6], [23.5, 3.2], [29.5, 4.4], [37, 5.2]]; const c = ship.node('r3');
    if (f.t - dt < 2 && f.t >= 2) { pax.place(ship.node('c5'), Math.PI, 'script'); pax.speed = 1.6; pax.path = [ship.node('c3').clone(), new Vector3(c.x + 0.1, 0, c.z - 0.1)]; ui.say('カーテンを、内側から握る。'); } if (f.t > 8 && pax.mode === 'script') pax.yaw = Math.PI;
    const on = P.find(([a, l]) => f.t > a && f.t < a + l); if (on) { if (f.last !== on[0]) { f.last = on[0]; sound.cloth(h.cam, 2.4); sound.creak(h.cam, 1, 'near'); if (on[0] === 23.5) sound.breath(pax.pos); } f.pull += dt * (e && f.grip > 0 ? -0.8 : 0.62); this.fear = 0.35; } else f.pull -= dt * 0.7;
    f.pull = clamp(f.pull, 0, 1.01); f.grip = clamp(f.grip + dt * (e ? -0.17 : 0.32)); h.open = f.pull * 0.55 + (on ? Math.sin(this.time * 31) * 0.012 : 0); h.open = Math.max(0, h.open); h.want = h.open;
    const all = this.s.keeps.length === KEEPS.length && f.t > 20; ui.setBar(f.grip, '握る力'); ui.setPrompt(on ? '<kbd>E</kbd>引かれている。握り返す' : all ? '<kbd>R</kbd>笛を吹いて、答える' : '<kbd>E</kbd>握る（離すと力が戻る）');
    if (all && this.keys.has('KeyR')) { f.active = false; this.answer(); return; }
    if (f.pull >= 1) { f.active = false; this.caught(); return; }
    if (f.t > 44) { f.active = false; this.busy = true; ui.setBar(null); h.want = h.open = 0; ui.say('……手が、離れた。'); pax.path = [c.clone(), ship.node('c3').clone(), ship.node('c5').clone()]; this.after(6, () => pax.off()); this.after(8, () => this.morning(false)); }
  }
  private answer(): void { const { ui, sound, pax } = this.d; this.busy = true; ui.setBar(null); ui.setPrompt(''); this.fear = 0; sound.pea(null); this.mine.want = 0; this.after(2.5, () => ui.say('「聞こえています」', '「あなたの笛は、聞こえています」')); this.after(9, () => sound.pea(pax.pos, 0.7)); this.after(11, () => ui.say('カーテンの向こうで、長く息を吐く音がした。', '「……ああ。よかった」')); this.after(12, () => sound.breath(pax.pos)); this.after(19, () => { pax.off(); this.morning(true); }); }
  private morning(good: boolean): void {
    const { ui, sound, pax, ship } = this.d; ui.fade(1, 3); this.after(3.2, () => { this.hushForce = 0; this.s.good = good; this.setStep(8); sound.knock(null, 1.4); }); this.after(7, () => { const h = this.mine; h.open = h.want = 0; this.busy = false; this.hide = h; this.yaw = h.yaw; ui.fade(0, 4); sound.chime(); sound.voice(good ? 14 : 10, 1.6); sound.crowd(); ui.say(...(good ? PA_TRUE : PA_END)); if (good) { pax.place(new Vector3(0, 3.2, 28.6), 0, 'stand'); } });
    void ship;
  }
  private ending(): void {
    if (this.ended) return; this.ended = true; const { ui, sound } = this.d; const good = !!this.s.good; this.after(good ? 5 : 3, () => { ui.fade(1, 4); sound.whistle(); });
    if (good) ui.say('港の灯りのほうへ、手を振っている。', '岸壁で、誰かが手を振り返した。'); else ui.say('港が見える。'); this.after(good ? 9.5 : 7.5, () => {
      this.playing = false; document.exitPointerLock?.(); ui.hud(false); ui.card(`<div>${good ? '岸壁には、背の曲がった人がひとり、朝の六時から立っていたという。\n毎年、この日だけ。\n\n<b>二等寝台　　おかえり</b>' : `下船のとき、係の人が言った。\n「忘れもの、ありませんでしたか」\n寝台の棚には、${this.s.keeps.length ? `忘れものが${this.s.keeps.length}つ残っていた。` : '何もなかった。'}\n船の中には、まだ誰かの持ち物がある。\n\n<b>二等寝台　　定刻入港</b>`}<br><button>タイトルに戻る</button></div>`);
      const b = document.querySelector<HTMLButtonElement>('.cards button')!; b.onclick = () => { try { localStorage.removeItem(KEY); } catch { /* 何もしない */ } location.reload(); }; b.focus(); });
  }
  private caught(): void {
    if (this.busy) return; const { ui, sound, pax } = this.d; this.busy = true; this.s.caught++; this.fear = 1; ui.setBar(null); ui.setPrompt(''); this.yaw = Math.atan2(pax.pos.x - this.camPos().x, pax.pos.z - this.camPos().z); this.pitch = 0; this.pitch = clamp(-Math.atan2(pax.pos.y + (this.hide && pax.low ? 1.12 : 1.66) - this.camPos().y, Math.max(0.5, Math.hypot(pax.pos.x - this.camPos().x, pax.pos.z - this.camPos().z))), -0.5, 0.5); if (this.hide) { this.hide.open = 1; this.hide.want = 1; } pax.path = []; pax.mode = 'stand'; this.hushForce = 1; sound.sting();
    this.after(1.1, () => ui.fade(1, 0.05)); this.after(1.8, () => ui.say(this.s.caught === 1 ? '「……聞こえますか」' : '「……聞こえますか。……聞こえますか」')); this.after(5.5, () => { if (this.s.step === 7) this.s.step = 6; this.timers = []; ui.clearSay(); this.wake(); });
  }

  // ───────── 入力
  private bindInput(): void {
    const { canvas, ui } = this.d;
    window.addEventListener('pointerdown', () => this.d.sound.wake()); window.addEventListener('keydown', (e) => { if (e.repeat) return; ui.pad = false; this.d.sound.wake(); if (e.code === 'Space' || e.code === 'Tab') { if (this.playing && !ui.modal) e.preventDefault(); } if (ui.modal && this.playing) { if (e.code === 'KeyE' || e.code === 'KeyM' || e.code === 'Escape') { e.preventDefault(); this.closeModal(); } return; } if (!this.playing) return; this.keys.add(e.code); if (e.code === 'KeyF') this.torch(); if (e.code === 'KeyM') ui.map(this.d.ship, this.pos); if (e.code === 'Escape') this.pause(); });
    window.addEventListener('keyup', (e) => { this.keys.delete(e.code); }); window.addEventListener('blur', () => { this.keys.clear(); });
    canvas.addEventListener('mousedown', (e) => { if (!this.playing || ui.modal) return; if (document.pointerLockElement !== canvas) { this.lock(); return; } if (e.button === 0) this.keys.add('KeyE'); if (e.button === 2) this.keys.add('KeyQ'); });
    window.addEventListener('mouseup', (e) => { if (e.button === 0) this.keys.delete('KeyE'); if (e.button === 2) this.keys.delete('KeyQ'); }); canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('mousemove', (e) => { if (document.pointerLockElement !== canvas) return; if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return; this.look.x += e.movementX * 0.0021; this.look.y += e.movementY * 0.0021; });
    document.addEventListener('pointerlockchange', () => { const now = document.pointerLockElement === canvas ? 1 : 0; if (this.lastMouse && !now && this.playing && !ui.modal && !this.ended) this.pause(); this.lastMouse = now; });
  }
  private closeModal(): void { this.keys.clear(); this.d.ui.close(); this.lock(); }
  private torch(): void { if (this.hide) return; this.light = !this.light; this.d.sound.click(); }
  private pause(): void { const { ui } = this.d; if (ui.modal) return; this.keys.clear(); const m = ui.open('pause', `<h2>一時停止中</h2><div class="row"><button data-x>続ける</button><button data-t>タイトルに戻る</button></div>${ui.settingsHtml()}`); ui.bindSettings(m); ui.button(m, '[data-x]', () => this.closeModal()); ui.button(m, '[data-t]', () => location.reload()); }
  private readPad(dt: number): void {
    const p = navigator.getGamepads?.().find((g) => g?.connected && g.mapping === 'standard'); if (!p) return; const dz = (v: number): number => (Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84), b = p.buttons.map((x) => x.pressed), was = this.pad; this.pad = b; const hit = (i: number): boolean => b[i] && !was[i];
    const { ui, sound } = this.d; if (b.some(Boolean) || p.axes.some((v) => Math.abs(v) > 0.4)) ui.pad = true; if (b.some((v, i) => v && !was[i])) { sound.wake(); this.after(0.6, () => { if (sound.blocked) ui.toast('音が再生できません。画面をクリックするか、キーを押してください'); }); }
    if (!this.playing || ui.modal) { const st = (i: number): number => (Math.abs(p.axes[i]) > 0.6 ? Math.sign(p.axes[i]) : 0), sy = st(1), sx = st(0); const dy = (hit(13) ? 1 : 0) - (hit(12) ? 1 : 0) || (sy !== this.navWas.y ? sy : 0), dx = (hit(15) ? 1 : 0) - (hit(14) ? 1 : 0) || (sx !== this.navWas.x ? sx : 0); this.navWas = { x: sx, y: sy }; if (dy || dx) ui.nav(dy, dx); if (hit(0) && document.activeElement instanceof HTMLInputElement) { if (document.activeElement.type === 'checkbox') document.activeElement.click(); return; } if (hit(0) || (hit(1) && this.playing) || (hit(9) && this.playing)) { const f = document.activeElement; if (hit(0) && f instanceof HTMLButtonElement) f.click(); else if (this.playing) this.closeModal(); else document.querySelector<HTMLButtonElement>('.modal button,.cards button')?.click(); } return; }
    this.move.x += dz(p.axes[0]); this.move.y -= dz(p.axes[1]); this.look.x += dz(p.axes[2]) * Math.abs(dz(p.axes[2])) * 2.9 * dt; this.look.y += dz(p.axes[3]) * Math.abs(dz(p.axes[3])) * 2.1 * dt;
    for (const [i, k] of [[0, 'KeyE'], [3, 'KeyR'], [4, 'KeyQ'], [5, 'Space']] as const) { if (hit(i)) this.keys.add(k); else if (!b[i] && was[i]) this.keys.delete(k); } if (b[10] || b[7] || b[1]) this.run = true; if (hit(2)) this.torch(); if (hit(8)) ui.map(this.d.ship, this.pos); if (hit(9)) this.pause();
  }
  private camPos(): Vector3 { return this.hide ? (this.hide.peek ? Vector3.Lerp(this.hide.cam, this.hide.peek.cam, this.lean) : this.hide.cam) : this.pos.add(new Vector3(0, 1.58, 0)); }

  // ───────── 毎フレーム
  frame(dt: number): void {
    const { ui, sound, pax, world, ship } = this.d; this.time += dt; this.move.x = this.move.y = 0; this.run = false; this.readPad(dt); this.paused = !!ui.modal && this.playing;
    if (this.playing && !this.paused) {
      for (const t of [...this.timers]) { t.t -= dt; if (t.t <= 0) { const i = this.timers.indexOf(t); if (i >= 0) { this.timers.splice(i, 1); t.f(); } } }
      const inv = ui.settings.invert ? -1 : 1; const pk = !!this.hide?.peek && this.keys.has('KeyQ') && !this.fin.active && (!this.busy || this.visiting); if (pk && !this.peeking) this.pv = { y: 0, p: 0 }; this.peeking = pk; this.peek = clamp(this.peek + (pk ? dt : -dt) / 0.35); for (const h of ship.hides) h.slit = h === this.hide ? this.lean : 0;
      if (pk) { this.pv.y = clamp(this.pv.y + this.look.x * ui.settings.sens, -0.8, 0.8); this.pv.p = clamp(this.pv.p + this.look.y * ui.settings.sens * inv, -0.5, 0.5); } else if (!(this.busy && this.fear > 0.5)) { this.yaw += this.look.x * ui.settings.sens; this.pitch = clamp(this.pitch + this.look.y * ui.settings.sens * inv, -1.35, 1.35); }
      if (this.sight) this.runSight(dt);
      const k = this.keys; if (k.has('KeyW') || k.has('ArrowUp')) this.move.y++; if (k.has('KeyS') || k.has('ArrowDown')) this.move.y--; if (k.has('KeyD') || k.has('ArrowRight')) this.move.x++; if (k.has('KeyA') || k.has('ArrowLeft')) this.move.x--; if (k.has('ShiftLeft') || k.has('ShiftRight')) this.run = true;
      const l = Math.hypot(this.move.x, this.move.y), frozen = !!this.sight || this.busy && (this.s.step === 7 || this.fear > 0.5); let moving = false;
      const fl = world.floor(this.pos.x, this.pos.z, this.pos.y); if (fl) this.area = this.hide ? this.hideArea() : fl.zone.area;
      if (this.climb) this.runClimb(dt);
      if (!this.hide && !this.climb && l > 0.05 && !frozen) {
        const run = this.run && !this.tired && l > 0.5; const sp = (run ? 3.9 : 2.1) * Math.min(1, l), m = this.move, sn = Math.sin(this.yaw), cs = Math.cos(this.yaw), ox = this.pos.x, oz = this.pos.z; world.slide(this.pos, ((m.x * cs + m.y * sn) / l) * sp * dt, ((-m.x * sn + m.y * cs) / l) * sp * dt, 0.24);
        const mv = Math.hypot(this.pos.x - ox, this.pos.z - oz); moving = mv > 0.001; this.gait += mv; this.bob += mv; if (this.gait > (run ? 1.05 : 0.72)) { this.gait = 0; sound.step(fl?.zone.surf ?? 'lino', run); }
        this.stamina = clamp(this.stamina + (run ? -dt / (this.s.step === 6 ? 16 : 7) : dt / 9)); if (this.stamina <= 0) { this.tired = true; } if (this.tired && this.stamina > 0.35) this.tired = false; this.run = run;
      } else { this.stamina = clamp(this.stamina + dt / 5); this.run = false; if (this.stamina > 0.35) this.tired = false; }
      if (this.s.step === 6 && pax.mode === 'wander' && !this.hide && pax.blind < 0) { pax.mode = 'chase'; pax.hunt = true; }
      const cl = this.climb; pax.fades = this.fading; pax.update(dt, { pos: cl ? ship.spot[cl.up === cl.t > 1.7 ? 'climbUp' : 'climbLow'] : this.pos, hide: this.hide, running: this.run, moving, light: this.light, climbing: !!cl }); if (this.fading && !this.busy && pax.resting) this.vanish(); if (!this.fin.active) this.interact(dt);
      if (this.fin.active) this.runFinale(dt, k.has('KeyE'));
      if (this.s.step === 8 && !this.hide && this.pos.z > 21) this.ending();
      ui.update(dt);
    }
    this.look.x = this.look.y = 0;
    // 静けさ
    let hs = this.hushForce; if (pax.mode !== 'off' && pax.mode !== 'stand' && pax.mode !== 'script') { const v = pax.pos, dd = Math.hypot(v.x - this.pos.x, v.z - this.pos.z, (v.y - this.pos.y) * 2.1); const q = 1 - clamp((dd - 5) / 13); hs = Math.max(hs, q * q * (3 - 2 * q)); } this.hush += (hs - this.hush) * Math.min(1, dt * 2.2); if (!(this.busy && this.fear > 0.5)) this.fear = Math.max(0, this.fear - dt * 0.7);
    this.render(dt, ship);
  }
  private hideArea(): Area { return this.hide!.door.area; }
  private interact(dt: number): void {
    const { ui, pax, sound, world } = this.d, k = this.keys; const e = k.has('KeyE'), edge = e && !this.held; this.held = e;
    if (this.climb) { ui.setPrompt(''); ui.setBar(null); return; }
    if (this.busy) { ui.setPrompt(''); ui.setBar(null); if (this.visiting && this.peek > 0.8 && pax.leaning) this.once('face', '……顔が、見えない。'); return; }
    if (this.hide) {
      const h = this.hide, here = pax.mode === 'wait' && pax.hideTarget === h, dist = Vector3.Distance(pax.pos, h.front), near = here && dist < 7, look = here && pax.searching;
      if (here && pax.phase === 'found') { ui.setPrompt(''); ui.setBar(null); return; }
      if (near) this.once(h.kind, ...(h.kind === 'closet' ? ['……来る。', '覗かれたら、息を止めるんだ。'] : ['……来る。', '開けるな。じっとしていろ。'])); if (this.searched && pax.mode === 'leave') { this.searched = false; this.once('gone', '……行った、のか。', 'なんなんだ、あれは……。'); } if (here) this.searched = pax.phase !== 'come';
      // 目の前にいる間は出ない。出た瞬間に触れて捕まるため
      const front = (here || pax.mode === 'leave') && dist < 1.7; if (edge && !front) { this.exit(); ui.setBar(null); return; } if (edge && this.time - this.dared > 5) { this.dared = this.time; ui.clearSay(); ui.say('……駄目だ。すぐそこに、いる。'); }
      if (h.kind === 'closet') {
        const space = k.has('Space'); if (this.lung <= 0) this.gasp = true; else if (!space || this.lung > 0.35) this.gasp = false; const hold = space && !this.gasp; this.lung = clamp(this.lung + (hold ? -dt / 13 : dt / 5));
        ui.setPrompt(near ? `<kbd>Space</kbd>息を止める${look ? '（覗かれている）' : pax.phase === 'come' ? '（足音が近づいてくる）' : pax.phase === 'stop' ? '（目の前にいる）' : ''}` : '<kbd>E</kbd>出る'); ui.setBar(near || this.lung < 1 ? this.lung : null, hold ? '息を止めている' : this.gasp ? '息が続かない' : '息');
        this.notice = look && !hold ? this.notice + dt : Math.max(0, this.notice - dt * 0.5); if (this.notice > 1.5) this.discover(h);
      } else { ui.setPrompt(this.peekHint(!front)); ui.setBar(null); this.notice = look && this.peeking ? this.notice + dt : Math.max(0, this.notice - dt); if (this.notice > 1.6) this.discover(h); }
      return;
    }
    const c = this.camPos(), cp = Math.cos(this.pitch), f = new Vector3(Math.sin(this.yaw) * cp, -Math.sin(this.pitch), Math.cos(this.yaw) * cp); let best: Use | null = null, bs = 0, bl = '';
    for (const u of this.uses) { const v = u.p.subtract(c), dd = v.length(); if (dd > (u.r ?? 1.9) + 0.25) continue; const a = Vector3.Dot(v, f) / dd; if (a < 0.8) continue; if (u.from && world.wallBetween(this.pos, u.from)) continue; const lb = u.label(); if (!lb) continue; const sc = a - dd * 0.03; if (sc > bs) { bs = sc; best = u; bl = lb; } }
    ui.setPrompt(best ? `<kbd>E</kbd>${bl}` : '');
    if (best?.hold && !bl.includes('飛んで')) { if (e) { this.holdT += dt; if (Math.floor(this.holdT * 2.4) !== Math.floor((this.holdT - dt) * 2.4)) sound.knock(best.p, 0.8); if (this.holdT > best.hold) { this.holdT = 0; k.delete('KeyE'); best.act(); } } else this.holdT = 0; ui.setBar(this.holdT > 0 ? this.holdT / best.hold : null, '始動中'); return; }
    this.holdT = 0; ui.setBar(this.stamina < 0.98 && (this.run || this.tired) ? this.stamina : null, this.tired ? '息が切れた' : ''); if (best && edge) { k.delete('KeyE'); best.act(); }
  }
  private searched = false; private dared = -9;
  private peekHint(exit = false): string { return this.peeking ? '<kbd>Q</kbd>離すと顔を引っ込める' : `${exit ? '<kbd>E</kbd>カーテンを開けて出る　' : ''}<kbd>Q</kbd>押している間、隙間から覗く`; }
  /** 見つかった。乗客が開けるところを見せてから捕まる */
  private discover(h: Hide): void { const { sound, pax } = this.d; this.notice = 0; pax.find(); this.fear = 0.9; h.want = 0.55; if (h.kind === 'closet') sound.creak(h.cam, 1.4, 'near'); else sound.cloth(h.cam, 1.6); sound.breath(pax.pos); }
  private render(dt: number, ship: Ship): void {
    const { cam, kit, sea, sound, pax } = this.d, t = this.time, sw = this.d.ui.settings.sway; const st = this.s.step, eng = st === 6 || st === 7 ? 0 : (st >= 3 && st < 8 ? 0.55 : 1) * (1 - this.hush);
    const roll = (Math.sin(t * 0.52) * 0.02 + Math.sin(t * 0.31 + 1) * 0.012) * sw, pit = Math.sin(t * 0.41 + 2) * 0.01 * sw;
    // 視点: 船の傾き・歩き・機関の細かい振動
    if (!this.playing) { cam.position.set(2.85 + Math.sin(t * 0.1) * 0.05, 1.02, -0.52); cam.rotation.set(0.06, -Math.PI / 2 + 0.5 + Math.sin(t * 0.13) * 0.06, roll * 0.5); this.pos.set(2.2, 0, 0.5); this.mine.open = this.mine.want = 0.45; }
    else { const p = this.camPos(); const b = this.hide ? 0 : Math.sin((this.bob / 0.72) * Math.PI) * 0.018, vib = eng * (this.area === 'engine' ? 0.0022 : this.area === 'cabin' ? 0.0011 : 0.0005) * sw; cam.position.set(p.x + Math.sin(t * 91) * vib, p.y + Math.abs(b) + Math.sin(t * 117) * vib * 1.4, p.z + Math.cos(t * 103) * vib); const e = this.lean, q = this.hide?.peek; let vy = this.yaw, vp = this.pitch; if (q && e > 0) { const dy = q.yaw + this.pv.y - vy; vy += Math.atan2(Math.sin(dy), Math.cos(dy)) * e; vp += (this.pv.p - vp) * e; } cam.rotation.set(vp + pit * 0.35 + (this.fear > 0.5 ? Math.sin(t * 57) * 0.01 : 0), vy, roll * 0.4); }
    // 灯り
    this.zoom = this.sight ? this.sight.k : Math.max(0, this.zoom - dt / 0.8); cam.fov = FOV * (1 - 0.22 * this.zoom * this.zoom * (3 - 2 * this.zoom));
    this.flick -= dt; for (const a of AREAS) { let w = this.want[a]; if (this.flick > 0) w *= Math.sin(t * 47) + Math.sin(t * 31) > 0.2 ? 1 : 0.04; const j = this.hush > 0.5 && a !== 'deck' && Math.sin(t * 3.1) + Math.sin(t * 7.7) + Math.sin(t * 17) > 2.1 ? 0.45 : 1; this.level[a] += (w * j - this.level[a]) * Math.min(1, dt * (w < this.level[a] ? 24 : 9)); }
    const f = new Vector3(Math.sin(cam.rotation.y) * Math.cos(cam.rotation.x), -Math.sin(cam.rotation.x), Math.cos(cam.rotation.y) * Math.cos(cam.rotation.x)); const inside = !!this.hide, mineLamp = (!this.playing || this.hide === this.mine) ? 1 : 0.35; const lp = ship.spot.berthLamp; const lc = new Vector3(1.15, 0.8, 0.45).scale(2.4 * mineLamp * (st === 7 ? 0.35 : 1) * (this.flick > 0 ? 0.3 : 1)); const fp = cam.position.add(new Vector3(Math.cos(cam.rotation.y) * 0.16, -0.18, -Math.sin(cam.rotation.y) * 0.16));
    const out = this.area === 'deck' || this.area === 'bridge';
    for (const g of kit.groups.values()) { const lv = this.level[g.area]; let r = lv, gg = lv, b = lv; if (g.mover) { let c = this.near.get(g)!; if (g.name === 'pax' || g.name === 'paxHead') { if (g.name === 'pax') { const q = this.d.world.floor(pax.pos.x, pax.pos.z, pax.pos.y); this.paxArea = q?.zone.area ?? 'lobby'; c = kit.lightAt(pax.pos.add(new Vector3(0, 1.2, 0))); this.near.set(g, c); } else c = this.near.get(kit.groups.get('pax')!)!; const v = this.level[this.paxArea]; r = c.r * v; gg = c.g * v; b = c.b * v; } else { r *= c.r; gg *= c.g; b *= c.b; } }
      const ind = g.area !== 'deck'; const D = this.dawn, R = this.red * (0.75 + 0.25 * Math.sin(t * 2.2)); const ar = D * (ind ? 0.05 : 0.95) + R * (ind ? 0.2 : 0.02), ag = D * (ind ? 0.045 : 0.62) + R * (ind ? 0.022 : 0.012), ab = D * (ind ? 0.05 : 0.52) + R * (ind ? 0.018 : 0.014);
      for (const m of g.mats) { m.setColor3('uLight', new Color3(r, gg, b)); m.setVector3('uAmb', new Vector3(ar, ag, ab)); m.setVector3('uEye', cam.position); m.setVector3('uFlashP', fp); m.setVector3('uFlashD', f); m.setFloat('uFlash', this.light ? 3.4 : 0); m.setVector3('uLampP', lp); m.setVector3('uLampC', lc); m.setVector4('uFog', ind ? new Vector4(0.02, 0.022, 0.024, 0.0025) : new Vector4(D * 0.5 + 0.004, D * 0.36 + 0.006, D * 0.34 + 0.009, 0.007)); } }
    // 動く物
    for (const h of ship.hides) { if (!this.fin.active || h !== this.mine) h.open += (h.want - h.open) * Math.min(1, dt * 7); if (h.kind === 'curtain') { const gap = h.slit * 0.42, r = h.door.node.rotation.y; h.door.node.scaling.x = (0.13 + 0.87 * (1 - h.open)) * (1 - gap / h.width); h.door.node.position.copyFrom(h.base); if (h.peek?.hinge) { h.door.node.position.x += Math.cos(r) * gap; h.door.node.position.z -= Math.sin(r) * gap; } h.door.node.rotation.x = Math.sin(t * 0.52 + 0.4) * 0.016 * sw; } else h.door.node.rotation.y = h.yaw - h.open * 1.9; }
    this.crewT += ((this.crewOpen ? 1 : 0) - this.crewT) * Math.min(1, dt * 3); kit.groups.get('crewDoor')!.node.rotation.y = this.crewT * 1.45; const dn = Math.hypot(this.pos.x - 4.6, this.pos.z - 16) < 2.1 && this.pos.y > 3 && this.pos.y < 4 ? 1 : 0; if (dn !== this.doorWas) { this.doorWas = dn; if (this.playing && dn) sound.door(ship.spot.deckDoor, true); } this.doorT += (dn - this.doorT) * Math.min(1, dt * 4); kit.groups.get('deckDoor')!.node.rotation.y = -this.doorT * 1.75;
    this.spinV += eng * dt * 9; for (const g of ship.spin) g.node.rotation.z = g.name === 'fan' ? (this.s.comp && this.humming ? t * 22 : 0) : this.spinV; ship.rock.forEach((g, i) => { g.node.rotation.z = Math.sin(this.spinV * 1.0 + i * 0.785 * 3) * 0.17; }); for (const { g, k } of ship.sway) g.node.rotation.z = -roll * k * 1.6;
    { const c = this.climb, q = c ? (c.up ? c.t : 3.4 - c.t) : 0; this.hatch += ((q > 1.9 ? 1 : 0) - this.hatch) * Math.min(1, dt * 7); kit.groups.get('hatch')!.node.rotation.z = this.hatch * 1.9; } const low = (this.pos.y < 1.7 && !this.climb) || (this.hide !== null && this.area === 'cabin'); kit.groups.get('deck')!.node.setEnabled(!low); pax.draw(t); this.d.sea.update(cam.position, t, this.dawn, roll, pit, !low); void sea; void out;
    sound.volume = this.d.ui.settings.volume; sound.update(dt, cam.position, f, this.area, this.hush, roll, inside, this.paused);
  }
  /** 非常はしご。乗客は上ってこられない */
  private climb: { t: number; up: boolean; rung: number; from: Vector3 } | null = null; private hatch = 0;
  private startClimb(up: boolean): void { this.climb = { t: 0, up, rung: 0, from: this.pos.clone() }; this.light = false; if (!up) this.d.sound.door(this.d.ship.spot.ladderUp, true); }
  private runClimb(dt: number): void {
    const c = this.climb!, { ship, sound } = this.d, lo = ship.spot.climbLow, hi = ship.spot.climbUp, T = 3.4; const was = c.t; c.t += dt; const q = c.up ? c.t : T - c.t, k = clamp((q - 0.2) / 2.6);
    if (c.up && was < 2 && c.t >= 2) sound.door(ship.spot.ladderUp, true); this.pos.set(lo.x + (hi.x - lo.x) * clamp((q - 2.8) / 0.6), lo.y + (hi.y + 0.35 - lo.y) * k - 0.35 * clamp((q - 3) / 0.4), lo.z);
    if (c.t < 0.4) Vector3.LerpToRef(c.from, this.pos, c.t / 0.4, this.pos);
    c.rung += dt; if (c.rung > 0.36) { c.rung = 0; sound.step('steel', false); }
    if (c.t >= T) { this.pos.copyFrom(c.up ? hi : lo); this.climb = null; }
  }
  /** 初めて起きたときだけ、主人公が言う */
  private told = new Set<string>();
  private once(k: string, ...lines: string[]): void { if (this.told.has(k)) return; this.told.add(k); this.d.ui.say(...lines); }
  private visiting = false; private peeking = false; private pv = { y: 0, p: 0 }; private gasp = false;
  /** カーテンの隙間に顔を寄せる度合い */
  private get lean(): number { const p = this.peek; return this.hide?.peek ? p * p * (3 - 2 * p) : 0; }
  private paxArea: Area = 'lobby'; private doorWas = 0;
}
